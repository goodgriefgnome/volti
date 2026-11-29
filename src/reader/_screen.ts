// What is on the reader's screen: the frames shown as slots, drawn from their pages (stand-ins
// first, then sharp), the screen of a score that can't be shown, drawing frames and their ink, the
// frozen layout while a cut is dragged, and drawing the next screens ahead. Which screen to show is
// the Pager's.

import type { Marking } from '../markings/model';
import { NoAccess } from '../originals/types';
import { NotSaved, type Drawn } from '../page-cache/types';
import type { Hatches } from '../render/draw';
import { pageWidths } from '../render/screen';
import { layStrip, stripDistance, stripScreen } from '../render/strip';
import type { Frame } from '../scores/frames';
import { A4, type State } from '../scores/model';
import { slideMs, smallestScale } from '../settings/turning';
import { dpr, el } from '../ui/dom';
import { failed } from '../ui/failure';
import type { Toast } from '../ui/toast';
import type { DrawPage, Item, OpenScore } from './_open-scores';
import { blankBox, type Unread } from './_setlist';
import { drawSlot, drawSlotInk, placeBoxes, placeSlots, type FrameSlot } from './_slots';
import type { StageZoom } from './_stage-zoom';
import type { StripLayout, StripScreen } from '../render/strip';

export interface ScreenHost {
  stage: HTMLElement;
  screen: HTMLElement;
  toast: Toast;
  /** Item k, or, without `k`, the item read. */
  item(k?: number): Item;
  /** Reading a continuous setlist: every entry's frames on one strip. */
  continuous(): boolean;
  /** Frame `i` of the strip: its item, and its frame among the item's. */
  locate(i: number): { k: number; f: number };
  /** How many frames item k has. */
  count(k: number): number;
  /** Open item k's score, asking for a password when it needs one. */
  ensure(k: number): Promise<unknown>;
  /** What is on the strip changed (an item could not be opened): lay it out again and show it. */
  reflow(): void;
  /** Its score, once open. */
  current(): OpenScore | undefined;
  /** Item k's score, once open. */
  scoreOf(k: number): OpenScore | undefined;
  /** The item read: the current entry. */
  k(): number;
  /** Its frames. */
  frames(): Frame[];
  /** The first frame on the screen. */
  frame(): number;
  /** The first frame on the screen, brought within the item's frames. */
  setFrame(f: number): void;
  /** The strip of the item's frames (or of `frames`) on the stage. */
  strip(frames?: Frame[]): StripLayout;
  /** The first frames of the screens before and after this one in the item's list, those there are. */
  neighbours(): number[];
  /** An item is opening: nothing is shown until it has. */
  loading(): boolean;
  /** Reading a setlist: each score starts on a screen of its own, and the next one's first screen is drawn ahead. */
  inSetlist(): boolean;
  /** The next item's title; undefined after the last. */
  nextTitle(): string | undefined;
  /** In a setlist, the next item's score opened, with its frames; null when there is none or it can't be opened. */
  next(): Promise<{ draw: DrawPage; frames: Frame[] } | null>;
  /** The page info under the title. */
  info(text: string): void;
  /** The title, before a screen is drawn. */
  title(): void;
  /** A screen of the score's frames shows, its first cut `first`: the cut editor, the tools' chrome, the selection, the page info `info`, the score card and the place read follow. */
  showed(first: string | undefined, info: string): void;
  /** A score that can't be shown shows, with the page info `info`: the score card follows. */
  showedUnread(info: string): void;
  /** Ask for access to the scores folder, from a tap. */
  allowAccess(): Promise<boolean>;
}

export class Screen {
  private slotList: FrameSlot[] = [];
  /** The last frame on the screen, whole or part, and the last whole one. */
  private lastShown = 0;
  private lastWhole = 0;
  private seq = 0;
  /** Aborted when the screen changes: the pages drawn ahead for it are no longer wanted. */
  private ahead = new AbortController();
  /** Page canvases drawn at the frame's width, by score and 0-based page, for the frames on screen. */
  private pages = new Map<string, Map<number, HTMLCanvasElement>>();
  /** The toast asking for access to the scores folder shows, until a page is drawn. */
  private askingAccess = false;
  /** What the screen holds now: its boxes (slots and the blank), and the first frame it shows. */
  private boxes: HTMLElement[] = [];
  private firstFrame = 0;
  /** A slide that is running: its animations, and the boxes it is taking away. */
  private sliding: { animations: Animation[]; old: HTMLElement[] } | null = null;

  constructor(private host: ScreenHost, private zoom: StageZoom) {}

  /** The frames on the screen. */
  get slots(): FrameSlot[] { return this.slotList; }

  /** The last frame on the screen, whole or part. */
  get last(): number { return this.lastShown; }

  /** A slide that is moving ends at once: the boxes it takes away go. */
  private finishSlide() {
    if (!this.sliding) return;
    for (const a of this.sliding.animations) a.cancel();
    for (const box of this.sliding.old) box.remove();
    this.sliding = null;
  }

  /**
   * Put `boxes` on the screen. With `slide` (a turn, 1 forward or -1 back, within the item), the old
   * boxes stay under them and the strip slides by `distance` (CSS pixels along, signed) over
   * the slide time (settings/turning.ts); otherwise the old are replaced at once.
   */
  private put(boxes: HTMLElement[], slide: 1 | -1 | undefined, along: 'x' | 'y', distance: number) {
    const { screen } = this.host, old = this.boxes;
    this.finishSlide();
    this.boxes = boxes;
    if (!slide || !old.length || !distance || !slideMs() || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      screen.replaceChildren(...boxes);
      return;
    }
    const move = (d: number) => `translate${along === 'x' ? 'X' : 'Y'}(${d}px)`;
    const options = { duration: slideMs(), easing: 'ease-out' };
    screen.append(...boxes);
    const animations = [
      ...old.map((box) => box.animate([{ transform: move(0) }, { transform: move(-distance) }], options)),
      ...boxes.map((box) => box.animate([{ transform: move(distance) }, { transform: move(0) }], options)),
    ];
    this.sliding = { animations, old };
    void Promise.all(animations.map((a) => a.finished)).then(() => { if (this.sliding?.animations === animations) this.finishSlide(); }, () => {});
  }

  /** The frames on the screen at `sc` (whole ones, then the part): each with its item, its own frame number and its box. */
  private onScreen(frames: Frame[], sc: StripScreen) {
    const idx = [...sc.whole, ...(sc.part === undefined ? [] : [sc.part])];
    return idx.map((i, n) => ({ i, frame: frames[i], ...this.host.locate(i), box: sc.boxes[n], part: n >= sc.whole.length }));
  }

  /** The widths each page of the frames at `sc` of `frames` is drawn at: its widest box. */
  private widthsOf(frames: Frame[], sc: StripScreen) {
    const on = [...sc.whole, ...(sc.part === undefined ? [] : [sc.part])].map((i) => frames[i]);
    return pageWidths(on, sc.boxes.map((b) => b.w));
  }

  /** In a setlist, what fills the rest of a score's last screen. */
  private blank(): HTMLElement {
    return blankBox(this.host.nextTitle());
  }

  /**
   * Show the screen. `turned`, from a tap that turned to it: a screen that can't be shown at all
   * without access to the scores folder asks for it then. Otherwise only the toolbar asks.
   * `place`: a new screen is placed fresh (see placeFresh); 'keep' leaves the screen where it is.
   * Continuous, the frames on the screen may be of several scores: each is drawn from its own, and
   * one that can't be shown is a box saying why, in its place.
   */
  async show({ turned = false, place = 'fresh', slide }: { turned?: boolean; place?: 'keep' | 'fresh'; slide?: 1 | -1 } = {}) {
    const { host } = this;
    this.finishSlide();
    const seq = ++this.seq; // a newer show() (turn, resize, edit) supersedes this one
    this.ahead.abort();
    this.ahead = new AbortController();
    const W = host.stage.clientWidth;
    const H = host.stage.clientHeight;
    if (!W || !H || host.loading()) return;
    host.title();
    const continuous = host.continuous();
    const it = host.item();
    if (!continuous && !host.current()?.draw) {
      // A score that can't be opened: say so, and carry on with the next one.
      this.showUnread(it.title, it.needsAccess ? 'access' : 'missing', W, H, turned, place);
      return;
    }
    const frames = host.frames();
    host.setFrame(Math.max(0, Math.min(host.frame(), frames.length - 1)));
    const frame = host.frame();
    const scale = dpr();
    const strip = host.strip();
    const sc = stripScreen(strip, frame);
    const on = this.onScreen(frames, sc);
    this.lastShown = frame + on.length - 1;
    this.lastWhole = frame + sc.whole.length - 1;
    // Continuous: the scores of the frames on the screen open now, a password being asked for when one comes on.
    // A placeholder for an entry not known yet opens too: once open, its frames take its place (a new show).
    if (continuous) {
      const ks = [...new Set(on.filter((x) => { const i = host.item(x.k); return !i.missing && !i.needsAccess; }).map((x) => x.k))];
      await Promise.all(ks.map((k) => host.ensure(k)));
      if (seq !== this.seq) return;
      // One with frames that could not be opened is a placeholder on the strip now: lay it again.
      if (on.some((x) => x.frame.items.length && !host.scoreOf(x.k)?.draw)) { host.reflow(); return; }
    }
    // The frames with something on them, by item: each item's pages drawn at the widths of its boxes.
    const groups = new Map<number, typeof on>();
    for (const x of on) if (x.frame.items.length) groups.set(x.k, [...(groups.get(x.k) ?? []), x]);
    interface Group { k: number; score: OpenScore; widths: Map<number, number>; drawing: AsyncIterator<Drawn>[]; first?: Drawn[]; why?: Unread }
    const list: Group[] = [...groups].map(([k, xs]) => {
      const score = host.scoreOf(k)!;
      // Each page's first yield (a stand-in, or the exact page) shows the screen; the rest sharpen it.
      const widths = pageWidths(xs.map((x) => x.frame), xs.map((x) => x.box.w));
      return { k, score, widths, drawing: [...widths].map(([p, w]) => score.drawProgressive!(p + 1, Math.round(w * scale), { priority: 'now' })[Symbol.asyncIterator]()) };
    });
    const stopAll = () => { for (const g of list) for (const d of g.drawing) void d.return?.().catch(() => {}); };
    let failure: unknown;
    await Promise.all(list.map(async (g) => {
      try {
        g.first = await Promise.all(g.drawing.map(async (d) => {
          const r = await d.next();
          if (r.done) throw new Error('Nothing drawn');
          return r.value;
        }));
      } catch (e) {
        // A page not saved as a picture: of a PDF that can't be read until access is allowed, or of a file that is gone.
        if (e instanceof NoAccess || e instanceof NotSaved) g.why = host.item(g.k).fileGone ? 'unsaved' : 'access';
        else failure ??= e;
      }
    }));
    if (seq !== this.seq || failure) {
      stopAll();
      if (seq === this.seq) host.info(failed('draw this page', failure));
      return;
    }
    const unread = list.find((g) => g.why);
    if (unread && !continuous) {
      stopAll();
      this.showUnread(it.title, unread.why!, W, H, turned, place);
      return;
    }
    const drawn = list.filter((g) => !g.why);
    // Full screen missed as the reader opened (access took long to allow): asked for again by a turn
    // that shows its screen, not before, as asking for access needs the turn's tap more.
    if (turned && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
    this.pages = new Map(drawn.map((g) => [g.score.id, new Map([...g.widths.keys()].map((p, i) => [p, g.first![i].canvas]))]));

    // The slots of what is drawn; in the place of a frame that isn't, a box: why it can't be shown, or blank until it is known.
    const okK = new Set(drawn.map((g) => g.k));
    const slotOn = on.filter((x) => okK.has(x.k) && x.frame.items.length);
    const extra: HTMLElement[] = [];
    let access = false;
    for (const x of on) {
      if (slotOn.includes(x)) continue;
      const item = host.item(x.k), why = list.find((g) => g.k === x.k)?.why ?? (item.needsAccess ? 'access' : item.missing ? 'missing' : undefined);
      const box = why ? blankBox(undefined, { title: item.title, why }) : el('div', 'page blank');
      Object.assign(box.style, { left: x.box.x + 'px', top: x.box.y + 'px', width: x.box.w + 'px', height: x.box.h + 'px' });
      extra.push(box);
      if (why === 'access') access = true;
    }
    if (!access && this.askingAccess) { this.askingAccess = false; host.toast.hide(); }
    if (access) {
      host.toast.say('Volti needs access to the scores folder to show this.', ['Allow access', () => void host.allowAccess()], true);
      this.askingAccess = true;
      if (turned) void host.allowAccess();
    }
    // In a setlist the empty stretch past the last frame holds the next entry's title (or the end).
    if (host.inSetlist() && sc.empty) {
      const blank = this.blank(), end = sc.boxes[sc.whole.length - 1], e = sc.empty;
      const [x, y, w, h] = strip.along === 'x' ? [e.at, end.y, e.len, end.h] : [end.x, e.at, end.w, e.len];
      Object.assign(blank.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
      extra.push(blank);
    }
    this.slotList = placeSlots(slotOn.map((x) => x.frame), slotOn.map((x) => ({ k: x.k, f: x.f })), slotOn.map((x) => x.box), !!slotOn.length && slotOn[slotOn.length - 1].part);
    for (const slot of this.slotList) this.draw(slot, host.scoreOf(slot.k)!.state);
    this.put([...this.slotList.map((slot) => slot.box), ...extra], slide, strip.along, stripDistance(strip, this.firstFrame, frame));
    this.firstFrame = frame;
    if (place === 'fresh') this.zoom.placeFresh();
    // The pages counted are the current entry's whole frames on the screen: its own frame numbers.
    const k = host.k(), mine = on.slice(0, sc.whole.length).filter((x) => x.k === k), n = host.count(k);
    const a = mine[0]?.f ?? 0, b = mine[mine.length - 1]?.f ?? 0;
    host.showed(on[0]?.frame.items[0]?.cut.id, mine.length > 1 ? `Pages ${a + 1}–${b + 1} of ${n}` : `Page ${b + 1} of ${n}`);
    void this.predraw(seq, drawn.map((g) => ({ score: g.score, widths: g.widths })), scale);
    for (const g of drawn) [...g.widths.keys()].forEach((p, i) => void this.sharpen(seq, g.score, p, g.drawing[i]));
  }

  /**
   * Page p of `score`'s draws after its first: as each arrives, put it in `pages` and redraw the
   * slots that show it, unless the screen has moved on. A failure keeps the page that is shown.
   */
  private async sharpen(seq: number, score: OpenScore, p: number, drawing: AsyncIterator<Drawn>) {
    try {
      for (let r = await drawing.next(); !r.done; r = await drawing.next()) {
        if (seq !== this.seq) { void drawing.return?.().catch(() => {}); return; }
        this.pages.get(score.id)?.set(p, r.value.canvas);
        for (const slot of this.slotList) if (this.host.scoreOf(slot.k)?.id === score.id && slot.frame.items.some((i) => i.cut.page === p)) this.draw(slot, score.state);
      }
    } catch (e) {
      if (seq !== this.seq) return;
      this.host.info(failed('draw this page', e));
    }
  }

  /**
   * In place of the screen, a score that can't be shown: missing; (`access`) in the scores folder,
   * which Volti may not read until access is allowed, offered from a tap (and asked for at once when
   * `turned` to); or (`unsaved`) a gone file whose saved pages don't include this screen's.
   */
  private showUnread(title: string, why: Unread, W: number, H: number, turned = false, place: 'keep' | 'fresh' = 'fresh') {
    const { host } = this;
    this.slotList = [];
    this.lastShown = this.lastWhole = 0;
    // One A4 frame alone, centred, with nothing beside it.
    const box = blankBox(undefined, { title, why });
    placeBoxes([box], stripScreen(layStrip([A4], W, H, dpr(), smallestScale()), 0).boxes);
    this.finishSlide();
    this.boxes = [box];
    this.firstFrame = 0;
    host.screen.replaceChildren(box);
    if (place === 'fresh') this.zoom.placeFresh();
    host.showedUnread({ access: 'Needs access', missing: 'Missing', unsaved: 'Not saved' }[why]);
    // Offered until the screen shows something else, as the page can't be read without it.
    if (why === 'access') {
      host.toast.say('Volti needs access to the scores folder to show this.', ['Allow access', () => void host.allowAccess()], true);
      this.askingAccess = true;
      if (turned) void host.allowAccess();
    }
  }

  /** Draw a frame's music and ink at its current layout. */
  draw(slot: FrameSlot, s: State, hatches?: Hatches, extra?: Marking) {
    const score = this.host.scoreOf(slot.k)!;
    drawSlot(slot, this.pages.get(score.id) ?? new Map(), score.aspects, s.ink, hatches, extra);
  }

  drawInk(slot: FrameSlot, s: State, extra?: Marking) {
    drawSlotInk(slot, this.host.scoreOf(slot.k)!.aspects, s.ink, extra);
  }

  /** Each slot takes its frame from its item's `framesOf` (by its index) and its ink is drawn from its score's state. */
  reframe(framesOf: (k: number) => Frame[]) {
    for (const slot of this.slotList) {
      slot.frame = framesOf(slot.k)[slot.index];
      this.drawInk(slot, this.host.scoreOf(slot.k)!.state);
    }
  }

  /** Each slot of item `k` takes its frame of `frames`, where there is one, and is drawn from `s`: a cut dragged. */
  redraw(k: number, frames: Frame[], s: State, hatches?: Hatches) {
    for (const slot of this.slotList) {
      if (slot.k !== k) continue;
      slot.frame = frames[slot.index] ?? slot.frame;
      this.draw(slot, s, hatches);
    }
  }

  /** Draw the next and previous screens' pages in the background; `current` are the pages and widths of the screen's own. */
  private async predraw(seq: number, current: { score: OpenScore; widths: Map<number, number> }[], scale: number) {
    const { host } = this;
    const frames = host.frames(), strip = host.strip();
    // Each page of each score at one width: the current screen's where it is on it.
    const scores = new Map<string, OpenScore>(), near = new Map<string, Map<number, number>>();
    const note = (score: OpenScore, pages: Map<number, number>) => {
      scores.set(score.id, score);
      const have = near.get(score.id) ?? new Map<number, number>();
      for (const [p, w] of pages) have.set(p, w);
      near.set(score.id, have);
    };
    for (const start of host.neighbours()) {
      const on = this.onScreen(frames, stripScreen(strip, start)).filter((x) => x.frame.items.length);
      for (const k of new Set(on.map((x) => x.k))) {
        const score = host.scoreOf(k), xs = on.filter((x) => x.k === k);
        if (score?.draw) note(score, pageWidths(xs.map((x) => x.frame), xs.map((x) => x.box.w)));
      }
    }
    for (const { score, widths } of current) note(score, widths);
    const { signal } = this.ahead;
    await Promise.all([...near].flatMap(([id, pages]) => [...pages].map(([p, w]) => scores.get(id)!.draw?.(p + 1, Math.round(w * scale), { priority: 'ahead', signal }).catch(() => {}))));
    if (seq !== this.seq) return;
    // By score, on a score's last screen in a setlist, draw the next score's first screen too.
    if (host.continuous() || !host.inSetlist() || this.lastWhole < frames.length - 1) return;
    const next = await host.next();
    if (seq !== this.seq || !next) return;
    const nextWidths = this.widthsOf(next.frames, stripScreen(host.strip(next.frames), 0));
    await Promise.all([...nextWidths].map(([p, w]) => next.draw(p + 1, Math.round(w * scale), { priority: 'ahead', signal }).catch(() => {})));
  }

  /** The reader is closing, or the screen is going: no screen being drawn shows, and drawing ahead stops. */
  stop() {
    this.finishSlide();
    this.seq++;
    this.ahead.abort();
  }
}
