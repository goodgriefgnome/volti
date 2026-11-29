// What is on the reader's screen: the frames shown as slots, drawn from their pages (stand-ins
// first, then sharp), the boxes saying why a score can't be shown, drawing frames and their ink,
// the frozen layout while a cut is dragged, and drawing the next screens ahead. Which screen to
// show is the Pager's; it gives the screen a plan.

import type { Marking } from '../markings/model';
import { NoAccess } from '../originals/types';
import { NotSaved, type Drawn } from '../page-cache/types';
import type { Hatches } from '../render/draw';
import { pageWidths } from '../render/screen';
import { stripDistance, stripScreen, type StripLayout, type StripScreen } from '../render/strip';
import type { Frame } from '../scores/frames';
import type { State } from '../scores/model';
import { dpr, el } from '../ui/dom';
import { failed } from '../ui/failure';
import { slideMs } from '../settings/turning';
import type { Toast } from '../ui/toast';
import type { LastRead } from './_last-read';
import type { OpenScore } from './_open-scores';
import { blankBox, unreadBox, type Unread } from './_setlist';
import { drawSlot, drawSlotInk, placeBoxes, placeSlots, type FrameSlot } from './_slots';
import type { StageZoom } from './_stage-zoom';

/** What the pager asks the screen to show. */
export interface ScreenPlan {
  frames: readonly Frame[];
  layout: StripLayout;
  /** The first frame on the screen, a start of a screen of `layout`'s list. */
  first: number;
  /** Frame i's score, open, or why it can't be shown (null: not known yet, so a blank). */
  scoreAt(i: number): { score: OpenScore } | { why: Unread | null };
  /** The id of frame i's score. */
  idAt(i: number): string;
  /** The title of frame i's score, for the box saying why it can't be shown. */
  titleAt(i: number): string;
  /** The index of the first frame of the frames frame i's cuts are edited among (until the editor asks the document). */
  editedFrom(i: number): number;
  /** The first frames of the screens before and after, to draw ahead. */
  around: readonly number[];
  /** What fills the empty stretch past the last frame. */
  afterText: string | null;
  /** The page info for the whole frames from `first` to the last whole one. */
  pageInfo(first: number, last: number): string;
  /** Where the screen's first frame is, to save as the place read. */
  spot: LastRead | undefined;
}

export interface ScreenHost {
  stage: HTMLElement;
  screen: HTMLElement;
  toast: Toast;
  /** Open a score, asking for its password when it needs one. */
  ensure(scoreId: string): Promise<unknown>;
  /** The score's file is not in the library: only its saved pages can be shown. */
  fileGone(scoreId: string): boolean;
  /** What is on the strip changed (a score could not be opened): lay it out again and show it. */
  reflow(): void;
  /** The title, before a screen is drawn. */
  title(): void;
  /** A screen of the score's frames shows, at `spot`: the cut editor, the tools' chrome, the selection, the page info `info`, the score card and the place read follow. */
  showed(spot: LastRead | undefined, info: string): void;
  /** A screen with nothing of a score on it shows, with the page info `info`: the score card follows. */
  showedUnread(info: string): void;
  /** Ask for access to the scores folder, from a tap. */
  allowAccess(): Promise<boolean>;
}

export class Screen {
  private slotList: FrameSlot[] = [];
  /** The last frame on the screen, whole or part, and the last whole one. */
  private lastShown = 0;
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

  /** The frames on the screen at `sc` (whole ones, then the part): each with its index, frame and box. */
  private onScreen(plan: ScreenPlan, sc: StripScreen) {
    const idx = [...sc.whole, ...(sc.part === undefined ? [] : [sc.part])];
    return idx.map((i, n) => ({ i, frame: plan.frames[i], box: sc.boxes[n], part: n >= sc.whole.length }));
  }

  /**
   * Show the screen of `plan`. `turned`, from a tap that turned to it: a screen that can't be shown
   * at all without access to the scores folder asks for it then. Otherwise only the toolbar asks.
   * `place`: a new screen is placed fresh (see placeFresh); 'keep' leaves the screen where it is.
   * The frames on the screen may be of several scores: each is drawn from its own, and one that
   * can't be shown is a box saying why, in its place.
   */
  async show(plan: ScreenPlan, { turned = false, place = 'fresh', slide }: { turned?: boolean; place?: 'keep' | 'fresh'; slide?: 1 | -1 } = {}) {
    const { host } = this;
    this.finishSlide();
    const seq = ++this.seq; // a newer show() (turn, resize, edit) supersedes this one
    this.ahead.abort();
    this.ahead = new AbortController();
    if (!host.stage.clientWidth || !host.stage.clientHeight) return;
    host.title();
    const sc = stripScreen(plan.layout, plan.first);
    const on = this.onScreen(plan, sc);
    this.lastShown = plan.first + on.length - 1;
    if (!(await this.openOnScreen(plan, on, seq))) return;
    const drawn = await this.firstDraws(plan, on, seq);
    if (!drawn) return;
    this.pages = new Map(drawn.list.filter((g) => !g.why).map((g) => [g.score.id, new Map([...g.widths.keys()].map((p, i) => [p, g.first![i].canvas]))]));
    // Full screen missed as the reader opened (access took long to allow): asked for again by a turn
    // that shows its screen, not before, as asking for access needs the turn's tap more.
    if (turned && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().catch(() => {});
    this.placeBoxes(plan, sc, on, drawn.list, slide, turned);
    if (place === 'fresh') this.zoom.placeFresh();
    this.finish(plan, sc, on, drawn.list, seq);
  }

  /** The scores of the frames on the screen open now, a password being asked for when one comes on; false when the screen has moved on, or is laid out again. */
  private async openOnScreen(plan: ScreenPlan, on: ReturnType<Screen['onScreen']>, seq: number): Promise<boolean> {
    const { host } = this;
    await Promise.all([...new Set(on.map((x) => plan.idAt(x.i)))].map((id) => host.ensure(id)));
    if (seq !== this.seq) return false;
    // One with frames that could not be opened is a placeholder on the strip now: lay it again.
    if (on.some((x) => x.frame.items.length && 'why' in plan.scoreAt(x.i))) { host.reflow(); return false; }
    return true;
  }

  /**
   * The pages of the frames with something on them, by score: each score's pages drawn at the
   * widths of its boxes, their first yields (a stand-in, or the exact page) awaited. A score whose
   * pages can't be read has `why`.
   */
  private async firstDraws(plan: ScreenPlan, on: ReturnType<Screen['onScreen']>, seq: number) {
    const { host } = this;
    const scale = dpr();
    interface Group { score: OpenScore; widths: Map<number, number>; drawing: AsyncIterator<Drawn>[]; first?: Drawn[]; why?: Unread }
    const groups = new Map<string, typeof on>();
    for (const x of on) {
      const at = plan.scoreAt(x.i);
      if (x.frame.items.length && 'score' in at) groups.set(at.score.id, [...(groups.get(at.score.id) ?? []), x]);
    }
    const list: Group[] = [...groups.values()].map((xs) => {
      const score = (plan.scoreAt(xs[0].i) as { score: OpenScore }).score;
      const widths = pageWidths(xs.map((x) => x.frame), xs.map((x) => x.box.w));
      return { score, widths, drawing: [...widths].map(([p, w]) => score.drawProgressive!(p + 1, Math.round(w * scale), { priority: 'now' })[Symbol.asyncIterator]()) };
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
        if (e instanceof NoAccess || e instanceof NotSaved) g.why = host.fileGone(g.score.id) ? 'unsaved' : 'access';
        else failure ??= e;
      }
    }));
    if (seq !== this.seq || failure) {
      stopAll();
      if (seq === this.seq) host.toast.say(failed('draw this page', failure));
      return null;
    }
    return { list };
  }

  /** The slots of what is drawn, in the place of a frame that isn't a box: why it can't be shown, or blank until it is known; and the box past the last frame. */
  private placeBoxes(plan: ScreenPlan, sc: StripScreen, on: ReturnType<Screen['onScreen']>, list: { score: OpenScore; why?: Unread }[], slide: 1 | -1 | undefined, turned: boolean) {
    const { host } = this;
    const whyOf = new Map(list.filter((g) => g.why).map((g) => [g.score.id, g.why!]));
    const drawnIds = new Set(list.filter((g) => !g.why).map((g) => g.score.id));
    const slotOn = on.filter((x) => {
      const at = plan.scoreAt(x.i);
      return x.frame.items.length && 'score' in at && drawnIds.has(at.score.id);
    });
    const extra: HTMLElement[] = [];
    let access = false;
    for (const x of on) {
      if (slotOn.includes(x)) continue;
      const at = plan.scoreAt(x.i);
      const why = 'score' in at ? whyOf.get(at.score.id) : at.why ?? undefined;
      const box = why ? unreadBox(plan.titleAt(x.i), why) : el('div', 'page blank');
      placeBoxes([box], [x.box]);
      extra.push(box);
      if (why === 'access') access = true;
    }
    if (!access && this.askingAccess) { this.askingAccess = false; host.toast.hide(); }
    if (access) this.askForAccess(turned);
    // The empty stretch past the last frame holds the next entry's title (or the end).
    if (plan.afterText && sc.empty) {
      const blank = blankBox(plan.afterText), end = sc.boxes[sc.whole.length - 1], e = sc.empty;
      const [x, y, w, h] = plan.layout.along === 'x' ? [e.at, end.y, e.len, end.h] : [end.x, e.at, end.w, e.len];
      placeBoxes([blank], [{ ...end, x, y, w, h }]);
      extra.push(blank);
    }
    this.slotList = placeSlots(slotOn.map((x) => x.frame), slotOn.map((x) => ({ i: x.i, from: plan.editedFrom(x.i) })), slotOn.map((x) => x.box), !!slotOn.length && slotOn[slotOn.length - 1].part);
    this.scoreOf = (i) => { const at = plan.scoreAt(i); return 'score' in at ? at.score : undefined; };
    for (const slot of this.slotList) this.draw(slot, (plan.scoreAt(slot.i) as { score: OpenScore }).score.state);
    this.put([...this.slotList.map((slot) => slot.box), ...extra], slide, plan.layout.along, stripDistance(plan.layout, this.firstFrame, plan.first));
    this.firstFrame = plan.first;
  }

  /** The score of frame `i` of the screen, once open; set as the screen is placed. */
  private scoreOf: (i: number) => OpenScore | undefined = () => undefined;

  /** The page info, the follow-up in the reader, and the pages drawn ahead and sharpened. */
  private finish(plan: ScreenPlan, sc: StripScreen, on: ReturnType<Screen['onScreen']>, list: { score: OpenScore; widths: Map<number, number>; drawing: AsyncIterator<Drawn>[]; why?: Unread }[], seq: number) {
    const { host } = this;
    const drawn = list.filter((g) => !g.why);
    if (!this.slotList.length) {
      const why = on.map((x) => plan.scoreAt(x.i)).find((a): a is { why: Unread } => 'why' in a && !!a.why)?.why;
      host.showedUnread(why ? { access: 'Needs access', missing: 'Missing', unsaved: 'Not saved' }[why] : '');
      return;
    }
    const whole = on.slice(0, sc.whole.length);
    host.showed(plan.spot, plan.pageInfo(whole[0].i, whole[whole.length - 1].i));
    void this.drawAhead(seq, plan, plan.around, drawn.map((g) => ({ score: g.score, widths: g.widths })));
    for (const g of drawn) [...g.widths.keys()].forEach((p, i) => void this.sharpen(seq, g.score, p, g.drawing[i]));
  }

  /** The toast offering access to the scores folder, asked for at once when `turned` to. */
  private askForAccess(turned: boolean) {
    const { host } = this;
    host.toast.say('Volti needs access to the scores folder to show this.', ['Allow access', () => void host.allowAccess()], true);
    this.askingAccess = true;
    if (turned) void host.allowAccess();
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
        for (const slot of this.slotList) if (this.scoreOf(slot.i)?.id === score.id && slot.frame.items.some((i) => i.cut.page === p)) this.draw(slot, score.state);
      }
    } catch (e) {
      if (seq !== this.seq) return;
      this.host.toast.say(failed('draw this page', e));
    }
  }

  /** Draw a frame's music and ink at its current layout. */
  draw(slot: FrameSlot, s: State, hatches?: Hatches, extra?: Marking) {
    const score = this.scoreOf(slot.i)!;
    drawSlot(slot, this.pages.get(score.id) ?? new Map(), score.aspects, s.ink, hatches, extra);
  }

  drawInk(slot: FrameSlot, s: State, extra?: Marking) {
    drawSlotInk(slot, this.scoreOf(slot.i)!.aspects, s.ink, extra);
  }

  /** Each slot takes its frame from `frames`, by its index, and its ink is drawn from its score's state. */
  reframe(frames: readonly Frame[]) {
    for (const slot of this.slotList) {
      slot.frame = frames[slot.i] ?? slot.frame;
      this.drawInk(slot, this.scoreOf(slot.i)!.state);
    }
  }

  /** Each slot from frame `from` for `frames.length` frames takes its frame of `frames`, and is drawn from `s`: a cut dragged. */
  redraw(from: number, frames: readonly Frame[], s: State, hatches?: Hatches) {
    for (const slot of this.slotList) {
      if (slot.from !== from) continue;
      slot.frame = frames[slot.index] ?? slot.frame;
      this.draw(slot, s, hatches);
    }
  }

  /**
   * Draw the pages of the screens starting at `starts` of `plan` in the background, so turning to
   * them is quick: the next document's first screen, from the pager. `current` are the pages and
   * widths of the screen's own, which these use too.
   */
  async predraw(plan: ScreenPlan, starts: readonly number[] = [plan.first]) {
    await this.drawAhead(this.seq, plan, starts, []);
  }

  private async drawAhead(seq: number, plan: ScreenPlan, starts: readonly number[], current: { score: OpenScore; widths: Map<number, number> }[]) {
    const scale = dpr();
    // Each page of each score at one width: the current screen's where it is on it.
    const scores = new Map<string, OpenScore>(), near = new Map<string, Map<number, number>>();
    const note = (score: OpenScore, pages: Map<number, number>) => {
      scores.set(score.id, score);
      const have = near.get(score.id) ?? new Map<number, number>();
      for (const [p, w] of pages) have.set(p, w);
      near.set(score.id, have);
    };
    for (const start of starts) {
      const sc = stripScreen(plan.layout, start);
      const on = this.onScreen(plan, sc).filter((x) => x.frame.items.length);
      const byScore = new Map<string, typeof on>();
      for (const x of on) {
        const at = plan.scoreAt(x.i);
        if ('score' in at && at.score.draw) byScore.set(at.score.id, [...(byScore.get(at.score.id) ?? []), x]);
      }
      for (const xs of byScore.values()) note((plan.scoreAt(xs[0].i) as { score: OpenScore }).score, pageWidths(xs.map((x) => x.frame), xs.map((x) => x.box.w)));
    }
    for (const { score, widths } of current) note(score, widths);
    const { signal } = this.ahead;
    await Promise.all([...near].flatMap(([id, pages]) => [...pages].map(([p, w]) => scores.get(id)!.draw?.(p + 1, Math.round(w * scale), { priority: 'ahead', signal }).catch(() => {}))));
    void seq;
  }

  /** The reader is closing, or the screen is going: no screen being drawn shows, and drawing ahead stops. */
  stop() {
    this.finishSlide();
    this.seq++;
    this.ahead.abort();
  }
}
