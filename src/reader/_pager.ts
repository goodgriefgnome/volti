// Where the reader is: the item read, its frames and the first one on the screen, going to an
// item and a screen, turning, offering the library's next score past a score's end, a setlist's
// entries changed, where to go after an edit, and remembering where it was read.

import { ends } from '../scores/excerpts';
import { titleOf } from '../originals/path-utils';
import type { SourceFile } from '../originals/types';
import { layStrip, landingIndex, screenStarts, type Strip } from '../render/strip';
import { frameOf, pack, placeholder, type Frame } from '../scores/frames';
import { knownAspects } from '../originals/read/original';
import { loadSavedScore } from '../scores/store';
import type { Aspects, Score } from '../scores/model';
import { advance, smallestScale } from '../settings/turning';
import { loadScore } from '../scores/store';
import { dpr } from '../ui/dom';
import { failed, failedOnce } from '../ui/failure';
import { afterEdit, relistTarget } from './_landing';
import { locate, runOf, stripIndex, type Run } from './_run';
import type { LastRead } from './_last-read';
import { openPages, type Item, type OpenScore, type OpenScores } from './_open-scores';
import { setlistItems, type Reading } from './_reading';
import type { Screen } from './_screen';
import { saveLastRead } from './_store';
import type { ToolDesk } from './_tool-desk';
import { offerScore, turnFrom, type Offer } from './_turning';

/** How long the next score is offered after turning past a score's end: as long as the toast saying so shows. */
const OFFER_MS = 3500;

export interface PagerHost {
  reading: Reading;
  scores: OpenScores;
  stage: HTMLElement;
  /** The library's scores; in a score's own reader, in the library's order, to turn to. */
  library: readonly SourceFile[];
  /** Put away the cut editor's menus and dialogs. */
  dismissEditor(): void;
  /** The cut editor shows its decoration on the screen again. */
  decorate(): void;
  info(text: string): void;
  say(text: string): void;
  hideToast(): void;
  /** What the toolbar shows may have changed. */
  changed(): void;
  /** Back to the library. */
  leave(): void;
  /** Reading a setlist whose setlist is continuous: every entry's frames on one strip. */
  continuous(): boolean;
}

export class Pager {
  private index = 0;
  private first = 0;
  private list: Frame[] = [];
  private goSeq = 0;
  private opening = false;
  /** A continuous setlist: where each item's frames lie on the strip, and each item's frames; else none. */
  private run: Run | null = null;
  private perItem: Frame[][] = [];
  /** Saved scores and aspects of items not open, to lay their frames out; null when there are none. */
  private workAt: { k: number; first: number } | null = null;
  private known = new Map<string, { score: Score; aspects: Aspects } | null>();
  /** The score offered by turning past this one's end: turning that way again while it is offered opens it. */
  private offered: Offer | null = null;

  constructor(private host: PagerHost, private screen: Screen, private desk: ToolDesk) {}

  get items(): Item[] { return this.host.reading.items; }

  /** The item being read: by score, the item; continuous, the item of the screen's first frame (the current entry). */
  get k(): number { return this.run ? locate(this.run, this.first).k : this.index; }

  /** The strip's frames: the current item's, or, continuous, every item's end to end. */
  get frames(): Frame[] { return this.list; }

  /** The first frame on the screen, among the current item's. */
  get frame(): number { return this.first; }
  set frame(f: number) { this.first = f; }

  /** An item is opening: nothing is shown until it has, and turning does nothing. */
  get loading(): boolean { return this.opening; }

  /**
   * The item writing and cutting work on, a frame's own score: by score the item read; continuous
   * the current entry, until a pointer goes down on a frame of another entry (`setWork`), and
   * only while the screen stays where it is.
   */
  get work(): number { return this.run && this.workAt && this.workAt.first === this.first ? this.workAt.k : this.k; }

  setWork(k: number) {
    if (this.run) this.workAt = { k, first: this.first };
  }

  /** The working item's score, once open. */
  get working(): OpenScore | undefined { return this.host.scores.get(this.items[this.work].scoreId); }

  /** The current item's score, once open; undefined while it opens or when it can't be. */
  get current(): OpenScore | undefined { return this.host.scores.get(this.items[this.k].scoreId); }

  /** The strip of the item's frames (or of `frames`) on the stage as it is now. */
  strip(frames: Frame[] = this.list): Strip {
    return layStrip(frames.map((f) => f.aspect), this.host.stage.clientWidth, this.host.stage.clientHeight, dpr(), smallestScale());
  }

  /** The first frame of each screen in the item's list (or of `frames`'s), for the Advance now. */
  starts(frames?: Frame[]): number[] {
    return screenStarts(this.strip(frames), advance());
  }

  /** The first frame on the screen is made the start of a screen in the list: the one starting there, else the last before it. */
  land() {
    const starts = this.starts();
    this.first = starts[landingIndex(starts, this.first)];
  }

  /** The first frames of the screens before and after this one in the list, those there are. */
  neighbours(): number[] {
    const starts = this.starts(), i = landingIndex(starts, this.first);
    return [starts[i - 1], starts[i + 1]].filter((s): s is number => s !== undefined);
  }

  framesFor(k: number): Frame[] {
    const cur = this.host.scores.get(this.items[k].scoreId);
    return cur ? pack(this.host.reading.playedCuts(k, cur.state.score.cuts), cur.aspects) : [];
  }

  /** Item k's own frames: by score the strip's, continuous the ones of its part of the strip. */
  itemFrames(k: number): Frame[] { return this.run ? this.perItem[k] ?? [] : this.list; }

  /** Frame `i` of the strip: its item and its frame within the item. */
  locate(i: number): { k: number; f: number } { return this.run ? locate(this.run, i) : { k: this.index, f: i }; }

  /** Item k's frames: from its open score; else from its saved record and known aspects; else one placeholder frame. */
  private knownFrames(k: number): Frame[] {
    const it = this.items[k];
    if (it.missing || it.needsAccess) return [placeholder()];
    const open = this.host.scores.get(it.scoreId);
    const saved = open ?? this.known.get(it.scoreId);
    const score = open ? open.state.score : saved && 'score' in saved ? saved.score : undefined;
    const aspects = open ? open.aspects : saved && 'aspects' in saved ? saved.aspects : undefined;
    if (!score || !aspects) return [placeholder()];
    const frames = pack(this.host.reading.playedCuts(k, score.cuts), aspects);
    return frames.length ? frames : [placeholder()];
  }

  /** Continuous: load what lets the items not open be laid out (saved scores and aspects), once each. */
  private async loadKnown() {
    const { host } = this;
    await Promise.all(this.items.map(async (it) => {
      if (it.missing || it.needsAccess || host.scores.get(it.scoreId) || this.known.has(it.scoreId)) return;
      const [score, aspects] = await Promise.all([loadSavedScore(it.scoreId).catch(() => undefined), knownAspects(it.scoreId).catch(() => undefined)]);
      this.known.set(it.scoreId, score && aspects ? { score, aspects } : null);
    }));
  }

  /** Continuous: the strip again, every item's frames end to end. */
  private lay() {
    this.perItem = this.items.map((_, k) => this.knownFrames(k));
    this.run = runOf(this.perItem.map((f) => f.length));
    this.list = this.perItem.flat();
  }

  /** What the strip holds, to see whether laying it again changed it. */
  private signature(): string {
    return this.list.map((f) => `${f.aspect}:${f.items.length}`).join(',');
  }

  /** A score opened ahead: continuous, lay the strip again, and when it changed, show it where it was. */
  scoreOpened() {
    if (!this.run || this.opening) return;
    const before = this.signature(), at = locate(this.run, this.first);
    this.lay();
    if (this.signature() === before) return;
    this.first = stripIndex(this.run, at.k, Math.min(at.f, this.perItem[at.k].length - 1));
    this.host.changed();
    void this.screen.show({ place: 'keep' });
  }

  /** Go to item k: its first or last screen, or the screen holding a cut; `turned` as Screen.show says. */
  async goTo(k: number, at?: string | 'first' | 'last', turned = false) {
    const { host } = this;
    const seq = ++this.goSeq;
    this.opening = true;
    this.desk.deselect();
    if (k !== this.k) { host.dismissEditor(); host.info('Opening…'); }
    await host.scores.ensure(k, true);
    if (host.continuous()) await this.loadKnown();
    if (seq !== this.goSeq || host.scores.closed) return;
    this.opening = false;
    if (host.continuous()) {
      this.lay();
      const own = this.perItem[k];
      const f = at === 'last' ? own.length - 1 : at && at !== 'first' ? frameOf(own, at) : 0;
      this.first = stripIndex(this.run!, k, Math.max(0, f));
    } else {
      this.run = null;
      this.perItem = [];
      this.index = k;
      this.list = this.framesFor(k);
      const f = at === 'last' ? this.starts(this.list).slice(-1)[0] : at && at !== 'first' ? frameOf(this.list, at) : 0;
      this.first = Math.max(0, f);
    }
    host.changed();
    await this.screen.show({ turned });
    this.keepNear();
  }

  /** Keep the scores near the screen open, and open the ones next to it ahead: continuous, those with a frame on this screen or the ones before and after it, and the entries either side. */
  private keepNear() {
    const { host } = this, k = this.k;
    if (!this.run) { host.scores.keepNear([k - 1, k, k + 1], [k + 1]); return; }
    const run = this.run, starts = this.starts();
    const at = landingIndex(starts, this.first);
    // From the screen before's first frame to the last frame of the screen after (and its part).
    const from = starts[Math.max(0, at - 1)];
    const last = Math.min(this.list.length - 1, at + 2 < starts.length ? starts[at + 2] : this.list.length - 1);
    const near = new Set<number>([k - 1, k, k + 1]);
    for (let i = from; i <= last; i++) near.add(locate(run, i).k);
    const ks = [...near].filter((i) => i >= 0 && i < this.items.length);
    host.scores.keepNear(ks, ks);
  }

  /**
   * The setlist's entries changed: list them again, and read entry `entryId` where it is now, or,
   * when it's gone, the entry now at `at` (or the last); with none left, back to the library.
   * Done when the entry is on its way to the screen.
   */
  relisted(entryId?: string, at = this.k): Promise<void> {
    const { host } = this;
    const s = host.reading.setlist;
    if (!s?.entries.length) { host.leave(); return Promise.resolve(); }
    const titles = Object.fromEntries(this.items.map((it) => [it.scoreId, it.title]));
    const was = this.items[this.k]?.entryId;
    const own = this.run ? locate(this.run, this.first).f : 0;
    host.reading.relist(setlistItems(s, new Map(host.library.map((o) => [o.id, o])), titles));
    const { k, same } = relistTarget(this.items, entryId, was, at);
    if (same && this.run) {
      // Still reading the same entry, only somewhere else in the setlist: the strip again, at its frame.
      return this.loadKnown().then(() => {
        this.lay();
        this.first = stripIndex(this.run!, k, Math.min(own, this.perItem[k].length - 1));
        host.changed();
        void this.screen.show({ place: 'keep' });
        this.keepNear();
      });
    }
    if (same) {
      // Still reading the same entry, only somewhere else in the setlist.
      this.index = k;
      host.changed();
      void this.screen.show({ place: 'keep' });
      this.keepNear();
      return Promise.resolve();
    }
    return this.goTo(k, 'first');
  }

  /** The current item's frames again, from its state now, with nothing redrawn: the eraser's sweep ended. */
  refreshFrames() {
    if (this.run) this.lay();
    else this.list = this.framesFor(this.index);
  }

  /** What the current item plays changed: show it from its start. */
  replay() {
    if (this.run) {
      const k = this.k;
      this.lay();
      this.first = stripIndex(this.run!, k, 0);
    } else {
      this.list = this.framesFor(this.index);
      this.first = 0;
    }
    void this.screen.show();
  }

  /** The current score's state changed (already set): reflow, and show the frame holding `focus`. */
  relayout(focus?: string) {
    if (this.run) { this.relayoutRun(focus); return; }
    const before = this.list.flatMap((f) => f.items.map((p) => p.cut));
    this.list = this.framesFor(this.index);
    const after = afterEdit(before, this.list, this.first, this.screen.last, focus);
    if (after.kind === 'redraw') {
      this.screen.reframe(() => this.list);
      this.host.decorate();
      this.desk.refreshSelection();
      return;
    }
    this.first = after.frame;
    void this.screen.show({ place: after.place });
  }

  /** `relayout`, continuous: the edit is in the current entry's score, so `afterEdit` works on its frames, the screen's first and last converted into them. */
  private relayoutRun(focus?: string) {
    const w = this.work, old = this.run!;
    const before = this.perItem[w].flatMap((f) => f.items.map((p) => p.cut));
    const first = locate(old, this.first), last = locate(old, this.screen.last);
    const into = (at: { k: number; f: number }, n: number) => (at.k < w ? 0 : at.k > w ? n - 1 : Math.min(at.f, n - 1));
    this.lay();
    const own = this.perItem[w];
    const after = afterEdit(before, own, into(first, own.length), into(last, own.length), focus);
    if (after.kind === 'redraw') {
      this.screen.reframe((k) => this.perItem[k]);
      this.host.decorate();
      this.desk.refreshSelection();
      return;
    }
    this.first = stripIndex(this.run!, w, after.frame);
    void this.screen.show({ place: after.place });
  }

  /**
   * Remember what is read and its first cut on the screen, to come back to (reader/_last-read.ts):
   * a score as an excerpt with no ends, an excerpt by the ends it plays now, a setlist by its entry.
   */
  saveSpot(cut: string | undefined) {
    if (!cut) return;
    const what = this.host.reading.what, item = this.items[this.k];
    const save = (last: LastRead) => void saveLastRead(last).catch((e) => failedOnce('save where this was read', e));
    if (what.kind === 'setlist') {
      if (item.entryId) save({ kind: 'setlist', id: what.id, entry: item.entryId, cut });
    } else save({ kind: 'excerpt', id: item.scoreId, ...(what.kind === 'excerpt' ? ends(what.excerpt) : {}), cut });
  }

  /** Turn a screen; in a setlist, past a score's end into the next one, or back into the one before. */
  turn(dir: 1 | -1) {
    if (this.opening) return;
    const starts = this.starts();
    const screen = landingIndex(starts, this.first), screens = starts.length;
    // A continuous setlist is one item to turn through: nothing past its ends.
    const place = this.run ? { k: 0, items: 1, screen, screens } : { k: this.index, items: this.items.length, screen, screens };
    const t = turnFrom(place, dir, this.host.reading.what.kind);
    if (t.to !== 'score') {
      this.offered = null;
      this.desk.deselect();
    }
    if (t.to === 'screen') {
      this.first = starts[t.screen];
      this.host.changed();
      // Continuous, a turn may bring other entries near: keep their scores open, and open them ahead.
      void this.screen.show({ turned: true, slide: dir }).then(() => { if (this.run) this.keepNear(); });
    } else if (t.to === 'item') {
      this.host.changed();
      void this.goTo(t.k, t.at, true);
    } else if (t.to === 'score') {
      this.offerScore(t.dir);
    }
  }

  /**
   * Past a score's end (or before its start), in its own reader: offer the library's next score (or
   * the one before), and open it when turned that way again while the offer shows.
   */
  private offerScore(dir: 1 | -1) {
    const { host } = this;
    const here = host.library.findIndex((o) => o.id === this.items[0].scoreId);
    const o = here < 0 ? undefined : host.library[here + dir];
    const { open, offered } = offerScore(this.offered, dir, o?.id, Date.now(), OFFER_MS);
    this.offered = offered;
    if (!o) host.say(dir > 0 ? 'This is the last score.' : 'This is the first score.');
    else if (!open) host.say(`Tap again for “${titleOf(o.path)}”`);
    else {
      host.hideToast();
      void this.turnToScore(o, dir);
    }
  }

  /** Read score `o` instead: from its start going forward, from its last screen going back. */
  private async turnToScore(o: SourceFile, dir: 1 | -1) {
    const { host } = this;
    this.opening = true;
    host.dismissEditor();
    host.info('Opening…');
    let open: OpenScore;
    try {
      const { draw, drawProgressive, aspects, readable, close } = await openPages(o.id, o, true, true);
      if (host.scores.closed) { close?.(); return; }
      try {
        const { state } = await loadScore(o.id, aspects);
        open = { id: o.id, original: o, aspects, state, draw, drawProgressive, readable, close };
      } catch (e) {
        close?.();
        throw e;
      }
    } catch (e) {
      // Not opened (its password not given, say): stay where you were.
      this.opening = false;
      host.changed();
      void this.screen.show({ place: 'keep' });
      host.say(failed('open', e, titleOf(o.path)));
      return;
    }
    host.scores.adopt(open);
    host.reading.turnTo({ scoreId: o.id, title: titleOf(o.path), original: o });
    this.opening = false;
    await this.goTo(0, dir > 0 ? 'first' : 'last');
  }

  /** The reader is closing: an item that finishes opening now isn't shown. */
  stop() {
    this.host.scores.closed = true;
    this.screen.stop();
  }
}
