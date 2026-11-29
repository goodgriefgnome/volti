// Where the reader is: the document read and the first frame on the screen, going to a document
// and a screen, turning (on into the next or previous document past an end), where to go after an
// edit, keeping the scores near the screen open, and giving the screen its plan.

import { landingIndex, layStrip, screenStarts, stripScreen, type StripLayout } from '../render/strip';
import type { Frame } from '../scores/frames';
import { advance, smallestScale } from '../settings/turning';
import { dpr } from '../ui/dom';
import { isScoreAlone, type ReaderDocument } from './_document';
import { afterEdit } from './_landing';
import type { LastRead } from './_last-read';
import type { OpenScores } from './_open-scores';
import type { Screen, ScreenPlan } from './_screen';
import type { ToolDesk } from './_tool-desk';
import { turnFrom } from './_turning';

export interface PagerHost {
  scores: OpenScores;
  stage: HTMLElement;
  /** Put away the cut editor's menus and dialogs. */
  dismissEditor(): void;
  /** The cut editor shows its decoration on the screen again. */
  decorate(): void;
  info(text: string): void;
  say(text: string): void;
  /** What the toolbar shows may have changed. */
  changed(): void;
}

/** What the frames hold, to see whether laying them out again changed them. */
const signature = (frames: readonly Frame[]) => frames.map((f) => `${f.aspect}:${f.items.length}`).join(',');

export class Pager {
  private firstFrame = 0;
  private goSeq = 0;
  private opening = false;

  constructor(private host: PagerHost, private screen: Screen, private desk: ToolDesk, private current: ReaderDocument) {}

  /** The document read. */
  get doc(): ReaderDocument { return this.current; }

  /** The first frame on the screen, among the document's. */
  get first(): number { return this.firstFrame; }
  set first(f: number) { this.firstFrame = f; }

  /** A document is opening: nothing is shown until it has, and turning does nothing. */
  get loading(): boolean { return this.opening; }

  /** The strip of the document's frames on the stage as it is now. */
  strip(frames: readonly Frame[] = this.current.frames()): StripLayout {
    return layStrip(frames.map((f) => f.aspect), this.host.stage.clientWidth, this.host.stage.clientHeight, dpr(), smallestScale());
  }

  /** The first frame of each screen of the document, for the Advance now. */
  starts(frames?: readonly Frame[]): number[] {
    return screenStarts(this.strip(frames), advance());
  }

  /** `f`, brought within the frames and made the start of a screen: the one starting there, else the last before it. */
  private landed(doc: ReaderDocument, f: number): number {
    const starts = this.starts(doc.frames());
    return starts[landingIndex(starts, Math.max(0, Math.min(f, doc.frames().length - 1)))];
  }

  /** The score ids of the frames on the screen starting at `first` of `doc`. */
  private idsOn(doc: ReaderDocument, first: number): string[] {
    const sc = stripScreen(this.strip(doc.frames()), first);
    return [...new Set([...sc.whole, ...(sc.part === undefined ? [] : [sc.part])].map((i) => doc.scoreAt(i)))];
  }

  /** What the screen is asked to show: the screen of `doc` starting at `first`. */
  private plan(doc: ReaderDocument, first: number): ScreenPlan {
    const { scores } = this.host, frames = doc.frames(), layout = this.strip(frames);
    const starts = screenStarts(layout, advance()), at = landingIndex(starts, first);
    return {
      frames,
      layout,
      first,
      scoreAt: (i) => {
        const id = doc.scoreAt(i), s = scores.get(id);
        if (s?.draw) return { score: s };
        const status = scores.status(id);
        return { why: status === 'needsAccess' ? 'access' : status === 'missing' ? 'missing' : null };
      },
      idAt: (i) => doc.scoreAt(i),
      titleAt: (i) => doc.title(i).title,
      editedFrom: (i) => doc.editedFrames(i).from,
      around: [starts[at - 1], starts[at + 1]].filter((s): s is number => s !== undefined),
      afterText: doc.afterText(),
      pageInfo: (a, b) => doc.pageInfo(a, b),
      spot: doc.spot(first),
    };
  }

  /** Show the screen the reader is at, as it is now. */
  show(options: { turned?: boolean; place?: 'keep' | 'fresh'; slide?: 1 | -1 } = {}): Promise<void> {
    if (this.opening) return Promise.resolve();
    this.firstFrame = this.landed(this.current, this.firstFrame);
    return this.screen.show(this.plan(this.current, this.firstFrame), options);
  }

  /** The frame `at` names in `doc`: the one holding a spot, the last screen's, or a frame's index; the first when none. */
  private frameFor(doc: ReaderDocument, at: LastRead | 'last' | number | undefined): number {
    if (at === 'last') return this.starts(doc.frames()).slice(-1)[0] ?? 0;
    if (typeof at === 'number') return at;
    return (at && doc.find(at)) || 0;
  }

  /**
   * Read `doc`, landing on the frame holding `at` (a place read), on its last screen (`'last'`), on
   * a frame by its index, or else at its start; `turned` as Screen.show says. The scores on the
   * first screen open first, asking for a password when need be.
   */
  async go(doc: ReaderDocument, at?: LastRead | 'last' | number, turned = false) {
    const { host } = this;
    const seq = ++this.goSeq;
    this.opening = true;
    this.desk.deselect();
    if (doc !== this.current) { host.dismissEditor(); host.info('Opening…'); }
    let first = this.frameFor(doc, at);
    // Opening scores may change how the document lays out: land again, once.
    for (let tries = 0; tries < 2; tries++) {
      await Promise.all(this.idsOn(doc, this.landed(doc, first)).map((id) => host.scores.ensure(id, true, turned)));
      if (seq !== this.goSeq || host.scores.closed) return;
      const before = signature(doc.frames());
      doc.relay();
      if (signature(doc.frames()) === before) break;
      first = this.frameFor(doc, at);
    }
    this.opening = false;
    this.current = doc;
    this.firstFrame = this.landed(doc, first);
    host.changed();
    await this.show({ turned });
    void this.near();
  }

  /** A score opened ahead: when it changed the frames (an entry whose layout wasn't known), lay them out again and show them where they were. */
  scoreOpened() {
    if (this.opening) return;
    const doc = this.current, before = signature(doc.frames()), spot = doc.spot(this.firstFrame);
    doc.relay();
    if (signature(doc.frames()) === before) return;
    this.firstFrame = (spot && doc.find(spot)) ?? this.firstFrame;
    this.host.changed();
    void this.show({ place: 'keep' });
  }

  /** The document's entries or excerpt changed: lay it out again and show it where it was, from its start when that place is gone; a document with nothing left goes to the one that replaces it. */
  async shown() {
    const doc = this.current, spot = doc.spot(this.firstFrame);
    doc.relay();
    if (!doc.frames().length) {
      await this.go(await doc.replacement(undefined, doc.continuous === 'on'));
      return;
    }
    this.firstFrame = (spot && doc.find(spot)) ?? 0;
    this.host.changed();
    void this.show({ place: 'keep' });
    void this.near();
  }

  /** The frames again, from the scores now, with nothing redrawn: the eraser's sweep ended. */
  refreshFrames() {
    this.current.relay();
  }

  /**
   * An edit was made on frame `i`'s score (its state is set already): lay the document out again,
   * and show the frame holding `focus`, or only draw the ink again when nothing moved.
   */
  relayout(i: number, focus?: string) {
    const doc = this.current, { from, frames } = doc.editedFrames(i), was = frames.length;
    const before = frames.flatMap((f) => f.items.map((p) => p.cut));
    const first = this.firstFrame, last = this.screen.last;
    doc.relay();
    const own = doc.editedFrames(from).frames;
    // The screen's ends among the edited frames: those before them are the first, those after the last.
    const into = (at: number) => (at < from ? 0 : at >= from + was ? own.length - 1 : Math.min(at - from, own.length - 1));
    const after = afterEdit(before, own, into(first), into(last), focus);
    if (after.kind === 'redraw') {
      this.screen.reframe(doc.frames());
      this.host.decorate();
      this.desk.refreshSelection();
      return;
    }
    this.firstFrame = from + after.frame;
    void this.show({ place: after.place });
    void this.near();
  }

  /** Turn a screen; past the document's end, on into the next one, or back into the one before. */
  turn(dir: 1 | -1) {
    if (this.opening) return;
    const starts = this.starts(), t = turnFrom(landingIndex(starts, this.firstFrame), starts.length, dir);
    if (t.to === 'screen') {
      this.desk.deselect();
      this.firstFrame = starts[t.screen];
      this.host.changed();
      void this.show({ turned: true, slide: dir }).then(() => this.near());
      return;
    }
    void this.turnPast(dir);
  }

  /** Past the document's end (or before its start): on into the next document, or the one before. */
  private async turnPast(dir: 1 | -1) {
    const doc = this.current;
    this.opening = true;
    let to: ReaderDocument | null = null;
    try {
      to = await (dir > 0 ? doc.next() : doc.previous());
    } finally {
      if (!to) this.opening = false;
    }
    if (!to) {
      // A score read on its own has the library's scores to go on to.
      if (isScoreAlone(doc, this.firstFrame)) this.host.say(dir > 0 ? 'This is the last score.' : 'This is the first score.');
      return;
    }
    this.desk.deselect();
    await this.go(to, dir > 0 ? undefined : 'last', true);
  }

  /**
   * Keep the scores near the screen open, and open the ones next to it ahead: those with a frame on
   * the screen before, this one or the one after; on the document's last screen, those of the next
   * document's first screen, which is drawn ahead too.
   */
  private async near() {
    const { host } = this, doc = this.current, first = this.firstFrame;
    const starts = this.starts(), at = landingIndex(starts, first), n = doc.frames().length;
    const from = starts[Math.max(0, at - 1)], last = Math.min(n - 1, at + 2 < starts.length ? starts[at + 2] : n - 1);
    const ids = new Set<string>();
    for (let i = from; i <= last; i++) ids.add(doc.scoreAt(i));
    const next = at >= starts.length - 1 ? await doc.next().catch(() => null) : null;
    if (doc !== this.current || first !== this.firstFrame) return;
    const nextIds = next ? this.idsOn(next, 0) : [];
    const keep = [...ids, ...nextIds];
    host.scores.keepNear(keep, keep);
    if (!next) return;
    await Promise.all(nextIds.map((id) => host.scores.ensure(id)));
    if (doc !== this.current || first !== this.firstFrame) return;
    void this.screen.predraw(this.plan(next, 0));
  }

  /** The reader is closing: a document that finishes opening now isn't shown. */
  stop() {
    this.host.scores.closed = true;
    this.screen.stop();
  }
}
