// The cut editor's menus, on a right-click or a long press: on a tab, on the music, or above or
// below it.

import { cutAt, edgeKind, joinNext, passChoices, remove, restoreEdge, setPad, setPass, tidy } from '../../scores/edits';
import { passOf, type Cut, type State } from '../../scores/model';
import { type Placed } from '../../scores/frames';
import { closeWithOverlay, showMenu, type MenuItem } from '../../ui/overlay';
import { el } from '../../ui/dom';
import type { FrameSlot } from '../_slots';
import { pageLabel, type Edge, type EditorHost } from './_host';
import { openPicker } from './_insert-picker';

/** A menu at (x, y) on the screen, kept inside the stage. */
const menuAt = (host: EditorHost, x: number, y: number, title: string, items: MenuItem[]) =>
  showMenu({ x, y }, title, items, host.stage.getBoundingClientRect());

/** The menu for whatever is at (x, y) on the screen. */
export function openContext(host: EditorHost, x: number, y: number) {
  const tab = document.elementFromPoint(x, y)?.closest<HTMLElement>('.tab');
  const slot = host.slots().find((s) => (tab ? s.box.contains(tab) : false) || (() => {
    const r = s.box.getBoundingClientRect();
    return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  })());
  if (tab && slot) { tabMenu(host, slot, tab.dataset.cut!, tab.dataset.edge as Edge | 'pad', x, y); return; }
  const f = slot && slot.frame;
  if (!slot || !f?.items.length) return;
  const r = slot.box.getBoundingClientRect();
  const fy = (y - r.top) / r.width;
  const item = f.items.find((p) => fy >= p.top && fy < p.top + p.h);
  if (item) { cutMenu(host, slot, item, fy, x, y); return; }
  const above = fy < f.items[0].top;
  const c = above ? f.items[0].cut : f.items.at(-1)!.cut;
  menuAt(host, x, y, above ? 'Above the music' : 'Below the music', [
    { label: 'Insert original pages here…', run: () => openPicker(host, slot, { id: c.id, after: !above }, 'Insert original pages here', c.page) },
  ]);
}

/** Apply an edit from a menu: tidy, and show the given cut. */
function apply(host: EditorHost, slot: FrameSlot, s: State, focus?: string) {
  host.commit(slot, tidy(s), focus);
}

function removeItem(host: EditorHost, slot: FrameSlot, c: Cut): MenuItem[] {
  const s = host.scoreOf(slot).state;
  if (s.score.cuts.length <= 1) return [];
  return [{ label: 'Remove this cut', run: () => apply(host, slot, remove(s, c.id), c.id) }];
}

export function tabMenu(host: EditorHost, slot: FrameSlot, id: string, kind: Edge | 'pad', x: number, y: number) {
  const { state: s, aspects } = host.scoreOf(slot), cuts = s.score.cuts, i = cuts.findIndex((c) => c.id === id);
  const c = cuts[i];
  if (!c) return;
  if (kind === 'pad') {
    const items: MenuItem[] = (c.pad ?? 0) > 0.001 ? [{ label: 'Remove the white space', run: () => apply(host, slot, setPad(s, id, 0, aspects), id) }] : [];
    menuAt(host, x, y, 'Space above the music', items);
    return;
  }
  const top = kind === 'top', items: MenuItem[] = [];
  const first = top ? cuts[i - 1] : c;
  switch (edgeKind(cuts, i, kind)) {
    case 'cutOut':
      items.push({ label: top ? 'Restore the music cut out above' : 'Restore the music cut out below', run: () => apply(host, slot, joinNext(s, first.id), first.id) });
      break;
    case 'split':
      items.push({ label: top ? 'Join with the cut above' : 'Join with the cut below', run: () => apply(host, slot, joinNext(s, first.id), first.id) });
      break;
    case 'trimmed':
      items.push({ label: top ? 'Restore the top of the original page' : 'Restore the bottom of the original page', run: () => apply(host, slot, restoreEdge(s, id, kind), id) });
      break;
  }
  items.push(...removeItem(host, slot, c));
  menuAt(host, x, y, `${top ? 'Top' : 'Bottom'} of this cut (${pageLabel(c, s.score)})`, items);
}

/** The menu on a cut's music, pressed `fy` frame widths from the top of the frame. */
function cutMenu(host: EditorHost, slot: FrameSlot, p: Placed, fy: number, x: number, y: number) {
  const c = p.cut, { state: s, aspects } = host.scoreOf(slot);
  const at = c.y0 + (fy - p.top) / aspects[c.page];
  const cut = cutAt(s, c.id, at);
  const label = pageLabel(c, s.score);
  menuAt(host, x, y, `Cut from ${label}`, [
    ...(cut ? [{ label: 'Cut here', run: () => host.commit(slot, cut, c.id) }] : []),
    { label: 'Insert original pages before this cut…', run: () => openPicker(host, slot, { id: c.id, after: false }, `Insert original pages before this cut (${label})`, c.page) },
    { label: 'Insert original pages after this cut…', run: () => openPicker(host, slot, { id: c.id, after: true }, `Insert original pages after this cut (${label})`, c.page) },
    { label: 'Pass…', run: () => passMenu(host, slot, c, x, y) },
    ...removeItem(host, slot, c),
  ]);
  // Show where "Cut here" would cut while the menu is open.
  if (cut && slot.ui) {
    const mark = el('div', 'cut-mark');
    mark.style.top = fy * slot.w + 'px';
    slot.ui.append(mark);
    closeWithOverlay(mark);
  }
}

/** The choice of a cut's pass: each its page's cuts have, and one more; the cut's own is checked. */
function passMenu(host: EditorHost, slot: FrameSlot, c: Cut, x: number, y: number) {
  const s = host.scoreOf(slot).state, choices = passChoices(s.score, [c.page]), own = passOf(c);
  menuAt(host, x, y, `Pass of this cut (${pageLabel(c, s.score)})`, choices.map((n, i) => ({
    label: `Pass ${n}` + (i === choices.length - 1 ? ' (new)' : ''),
    checked: n === own,
    run: () => { if (n !== own) host.commit(slot, setPass(s, c.id, n), c.id); },
  })));
}
