// Editing the played order on the frames: the tabs over each frame, dragging them, and long
// presses. Menus are in _menus.ts and each dialog in its own file; the edits themselves are
// scores/edits.ts.

import type { Hatches } from '../../render/draw';
import { edgeRange, release, setEdge, setPad, tidy } from '../../scores/edits';
import { freeze, roomBefore, type Frame } from '../../scores/frames';
import { passOf, type Cut, type Score, type State } from '../../scores/model';
import { closeOverlay, overlayOpen } from '../../ui/overlay';
import { el } from '../../ui/dom';
import type { FrameSlot } from '../_slots';
import { pageLabel, passShown, type Edge, type EditorHost } from './_host';
import { openContext, tabMenu } from './_menus';

type Drag =
  | { kind: 'edge'; slot: FrameSlot; pointer: number; id: string; edge: Edge; y0: number; orig: Cut; range: [number, number]; perUnit: number; before: State; frames: readonly Frame[]; moved: boolean; current: State; tab: Element }
  | { kind: 'pad'; slot: FrameSlot; pointer: number; id: string; y0: number; orig: number; perUnit: number; before: State; frames: readonly Frame[]; moved: boolean; current: State; tab: Element };

const LONG_PRESS_MS = 500;
const PRESS_SLOP = 6;
const DRAG_SLOP = 4;

/**
 * Editing the played order on the frames themselves: tabs that move a cut's edges, a tab for
 * white space at the top of a frame, shading for the room left on the frame before, and menus
 * on a right-click or a long press (_menus.ts). Everything else on the frames (turning, writing,
 * zooming) works as usual.
 */
export class CutEditor {
  enabled = false;
  private drag: Drag | null = null;
  private press: { pointer: number; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;

  constructor(private host: EditorHost) {}

  setEnabled(on: boolean) {
    this.enabled = on;
    if (!on) { this.cancel(); this.dismiss(); }
  }

  /** Stop a drag or long press, as when a second finger lands. */
  cancel() {
    this.endPress();
    if (this.drag?.moved) this.host.preview(this.drag.slot, null, null);
    this.drag = null;
  }

  /** Close an open menu or dialog; true if there was one. */
  dismiss(): boolean {
    return closeOverlay();
  }

  /* ---------- the tabs and shading over each frame ---------- */

  /**
   * Tabs and shading over each of `slots`' frames. While a drag is previewed, `preview` are the
   * frames of the dragged slot's frames, laid out with the cut as it is dragged.
   */
  decorate(slots: readonly FrameSlot[], preview?: readonly Frame[]) {
    for (const s of slots) { s.ui?.remove(); s.ui = undefined; }
    if (!this.enabled) return;
    const d = this.drag, dragged = d && this.host.editedFrames(d.slot).from;
    for (const slot of slots) {
      const { state, aspects } = this.host.scoreOf(slot), edited = this.host.editedFrames(slot);
      // Only the frames of the dragged slot's score and place are drawn as dragged.
      const working = !!d && edited.from === dragged && this.host.scoreOf(d.slot) === this.host.scoreOf(slot);
      const frames = working && preview ? preview : edited.frames, own = slot.i - edited.from, dragging = !!preview;
      const cuts = (working && d?.current ? d.current : state).score.cuts;
      const now = new Map(cuts.map((c) => [c.id, c]));
      const f = frames[own];
      if (!f?.items.length) continue;
      const w = slot.w, ui = el('div', 'cuts-ui');
      const at = (y: number) => y * w + 'px';

      // How much of this frame's music would fit on the frame before, when that one is fairly empty.
      const room = dragging ? null : roomBefore(frames, own);
      if (room !== null) {
        const band = el('div', 'room');
        band.style.height = at(room);
        ui.append(band);
      }

      for (const p of f.items) {
        // While dragging, the cut is drawn with all the music it had or has; its tabs sit at its edges now.
        const c = now.get(p.cut.id) ?? p.cut, a = aspects[c.page];
        const y = (v: number) => p.top + (v - p.cut.y0) * a;
        ui.append(this.tab(slot, state.score, c, 'top', at(y(c.y0))), this.tab(slot, state.score, c, 'bottom', at(y(c.y1))));
      }

      const first = f.items[0], c = now.get(first.cut.id) ?? first.cut;
      if (first.top > 0.001) {
        const line = el('div', 'pad-line');
        line.style.top = at(first.top);
        ui.append(line);
      }
      ui.append(this.tab(slot, state.score, c, 'pad', at(first.top)));
      slot.box.append(ui);
      slot.ui = ui;
    }
  }

  private tab(slot: FrameSlot, score: Score, c: Cut, kind: Edge | 'pad', top: string): HTMLElement {
    const b = el('button', `tab ${kind}`);
    b.type = 'button';
    b.dataset.cut = c.id;
    b.dataset.edge = kind;
    b.style.top = top;
    b.setAttribute('aria-label', kind === 'pad' ? 'Space above the music' : `${kind === 'top' ? 'Top' : 'Bottom'} of this cut (${pageLabel(c, score)})`);
    // While Cuts is on, the top tab says which pass the cut plays, when its page has more than one.
    if (kind === 'top' && passShown(c, score)) b.append(el('span', 'tab-pass', `Pass ${passOf(c)}`));
    const d = this.drag;
    if (d && d.moved && d.id === c.id && (d.kind === 'pad' ? 'pad' : d.edge) === kind) b.classList.add('dragging');
    // From the keyboard, a tab opens its menu.
    b.addEventListener('click', (e) => {
      if (e.detail !== 0) return;
      const r = b.getBoundingClientRect();
      tabMenu(this.host, slot, c.id, kind, r.left, r.bottom);
    });
    return b;
  }

  /* ---------- pointers ---------- */

  onDown(e: PointerEvent): boolean {
    if (!this.enabled) return false;
    const target = e.target as Element;
    const tab = target.closest<HTMLElement>('.tab');
    const slot = this.host.slots().find((s) => s.box.contains(target));
    if (tab && slot) {
      const id = tab.dataset.cut!, kind = tab.dataset.edge as Edge | 'pad';
      const { state: s, aspects } = this.host.scoreOf(slot), i = s.score.cuts.findIndex((c) => c.id === id);
      const c = s.score.cuts[i];
      const rect = slot.box.getBoundingClientRect();
      const base = { slot, pointer: e.pointerId, id, y0: e.clientY, before: s, frames: this.host.editedFrames(slot).frames, moved: false, current: s, tab };
      this.drag = kind === 'pad'
        ? { ...base, kind: 'pad', orig: c.pad ?? 0, perUnit: rect.width }
        : { ...base, kind: 'edge', edge: kind, orig: c, range: edgeRange(s.score.cuts, i, kind), perUnit: rect.width * aspects[c.page] };
      this.startPress(e, () => {
        this.drag = null;
        const r = tab.getBoundingClientRect();
        tabMenu(this.host, slot, id, kind, r.left, r.bottom);
      });
      return true;
    }
    return false;
  }

  onMove(e: PointerEvent): boolean {
    const p = this.press;
    if (p && p.pointer === e.pointerId && Math.hypot(e.clientX - p.x, e.clientY - p.y) > PRESS_SLOP) this.endPress();
    const d = this.drag;
    if (!d || d.pointer !== e.pointerId) return false;
    const dy = e.clientY - d.y0;
    if (!d.moved && Math.abs(dy) <= DRAG_SLOP) return true;
    d.moved = true;
    this.endPress();
    const { aspects } = this.host.scoreOf(d.slot);
    if (d.kind === 'pad') {
      d.current = setPad(d.before, d.id, d.orig + dy / d.perUnit, aspects);
      this.host.preview(d.slot, d.current, freeze(d.frames, d.current.score.cuts, aspects));
      return true;
    }
    const v = (d.edge === 'top' ? d.orig.y0 : d.orig.y1) + dy / d.perUnit;
    d.current = setEdge(d.before, d.id, d.edge, v, d.range);
    // Show the cut with all the music it had or has now: what is being cut away stays, hatched.
    const now = d.current.score.cuts.find((c) => c.id === d.id)!;
    const shown: Cut = { ...now, y0: Math.min(now.y0, d.orig.y0), y1: Math.max(now.y1, d.orig.y1) };
    const cuts = d.current.score.cuts.map((c) => (c.id === d.id ? shown : c));
    const hatches: Hatches = new Map([[d.id, [[d.orig.y0, now.y0], [now.y1, d.orig.y1]].filter(([a, b]) => b > a) as [number, number][]]]);
    this.host.preview(d.slot, d.current, freeze(d.frames, cuts, aspects), hatches);
    return true;
  }

  onUp(e: PointerEvent, cancelled: boolean): boolean {
    if (this.press?.pointer === e.pointerId) this.endPress();
    const d = this.drag;
    if (!d || d.pointer !== e.pointerId) return false;
    this.drag = null;
    if (!d.moved) return true; // a tap on a tab does nothing
    if (cancelled) { this.host.preview(d.slot, null, null); return true; }
    if (d.kind === 'pad') { this.host.commit(d.slot, tidy(d.current), d.id); return true; }
    this.host.commit(d.slot, release(d.current, d.before, d.id), d.id);
    return true;
  }

  /** The context menu at a point on the screen, while Cuts is on. */
  menuAt(x: number, y: number) {
    if (this.enabled) openContext(this.host, x, y);
  }

  onContext(e: MouseEvent) {
    if (!this.enabled) return;
    e.preventDefault();
    this.endPress();
    if (this.drag?.moved) this.host.preview(this.drag.slot, null, null);
    this.drag = null;
    this.host.cancelGesture();
    // Android may send this after a long press has already opened the same menu.
    if (!overlayOpen()) openContext(this.host, e.clientX, e.clientY);
  }

  private startPress(e: PointerEvent, open: () => void) {
    this.endPress();
    this.press = { pointer: e.pointerId, x: e.clientX, y: e.clientY, timer: setTimeout(() => { this.press = null; open(); }, LONG_PRESS_MS) };
  }

  private endPress() {
    if (this.press) clearTimeout(this.press.timer);
    this.press = null;
  }
}
