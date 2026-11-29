// The menu under the reader's title: what can be read, listed next to what is read, and the
// controls that change that list (move, change and remove an entry of a setlist; change and
// delete a score's named excerpts). The document gives the rows (_document.ts); this shows them.

import { button, GRIP, icon } from '../ui/dom';
import { dragToReorder } from '../ui/drag-reorder';
import { closeOverlay, showMenu } from '../ui/overlay';
import { el } from '../ui/dom';
import type { TitleRow } from './_document';

const SWAP = 'M4 8h15l-4-4M20 16H5l4 4';
const BIN = 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12';

/** A round icon button in a row, with its label for screen readers and a tooltip. */
function iconButton(cls: string, d: string, label: string, run?: () => void): HTMLButtonElement {
  const b = button('', () => { closeOverlay(); run?.(); }, `${cls} quiet icon-button`);
  b.append(icon(d));
  b.setAttribute('aria-label', label);
  b.title = label;
  return b;
}

/** Show the title menu below `anchor`: `rows` under `heading`, and the + that does `add`. */
export function showTitleMenu(anchor: HTMLElement, heading: string, rows: readonly TitleRow[], add: { label: string; run(): void } | null) {
  const list = el('div', 'title-list');
  for (const row of rows) {
    const inSetlist = row.index !== undefined;
    const li = el('div', 'title-row');
    if (row.current) { li.classList.add('current'); li.setAttribute('aria-current', 'true'); }
    if (row.index !== undefined && row.move) {
      const grip = button('', () => {}, 'grip quiet icon-button');
      grip.append(icon(GRIP));
      grip.setAttribute('aria-label', `Move ${row.name}`);
      const move = row.move;
      dragToReorder(grip, li, list, row.index, (to) => move(to));
      li.append(grip);
    }
    const go = button(row.label, () => { closeOverlay(); row.go(); }, 'go row-button');
    go.setAttribute('role', 'menuitem');
    li.append(go);
    if (row.change) li.append(iconButton('swap', SWAP, inSetlist ? `Change excerpt of ${row.name}` : `Change ${row.name}`, row.change));
    if (row.remove) li.append(iconButton('bin', BIN, inSetlist ? `Remove ${row.name} from setlist` : `Delete ${row.name}`, row.remove));
    list.append(li);
  }
  let plus: HTMLButtonElement | undefined;
  if (add) {
    plus = button('+', () => { closeOverlay(); add.run(); }, 'menu-action quiet icon-button');
    plus.setAttribute('aria-label', add.label);
    plus.title = add.label;
  }
  showMenu(anchor, heading, [list], undefined, plus);
}
