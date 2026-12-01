// The library's setlists: the list of them, each opening to its scores, with their menus and
// offline rings. What their menus and dialogs do is in dialogs/setlists.ts.

import { askSetlistName, pickEntryExcerpt, removeSetlistEntry, setlistMenuItems } from '../dialogs/setlists';
import { excerptName } from '../scores/excerpts';
import { moveEntry, newSetlist, type Entry, type Setlist } from '../setlists/model';
import { button, el, GRIP, icon, plural } from '../ui/dom';
import { dragToReorder } from '../ui/drag-reorder';
import { showMenu } from '../ui/overlay';
import type { LibraryHost } from './_host';
import { offlineText, type OfflineStatus } from '../offline/status';
import { expandableRow, moreButton } from './_rows';

const RING_R = 8.5, RING_LENGTH = 2 * Math.PI * RING_R;

/** The 22 px ring for a status (mock-up C): a track and an arc filling as pages save; a filled circle with a tick when all are; a dashed warning ring with "!" when some can't be. */
function ringSvg(s: OfflineStatus): string {
  const body = s.kind === 'ready'
    ? '<circle class="done" cx="11" cy="11" r="10"/><path class="tick" d="M6.5 11.3l3 3 6-6.3"/>'
    : s.kind === 'blocked'
      ? `<circle class="track warn-ring" cx="11" cy="11" r="${RING_R}" stroke-dasharray="3 2.4"/><rect class="bang" x="10" y="5.5" width="2" height="7" rx="1"/><circle class="bang" cx="11" cy="15.5" r="1.2"/>`
      : `<circle class="track" cx="11" cy="11" r="${RING_R}"/><circle class="fill" cx="11" cy="11" r="${RING_R}" stroke-dasharray="${((s.of ? s.done / s.of : 0) * RING_LENGTH).toFixed(1)} ${RING_LENGTH.toFixed(1)}"/>`;
  return `<svg viewBox="0 0 22 22" width="22" height="22" aria-hidden="true">${body}</svg>`;
}

export class SetlistsSection {
  /** The buttons beside the heading: Show archived, New setlist. */
  readonly tools = el('div', 'head-tools');
  readonly list = el('ul', 'list setlists');
  private showArchived = false;
  /** Each row shown, by setlist id: its ⋯ button, and the ring before it while the setlist has a status. */
  private rows = new Map<string, { more: HTMLElement; ring?: HTMLButtonElement }>();

  constructor(private lib: LibraryHost) {}

  render() {
    const { lib } = this;
    const active = lib.setlists.filter((s) => !s.archived), archived = lib.setlists.filter((s) => s.archived);
    this.tools.replaceChildren();
    if (archived.length) {
      const b = button(this.showArchived ? 'Hide archived' : `Show archived (${archived.length})`, () => {
        this.showArchived = !this.showArchived;
        this.render();
      });
      b.setAttribute('aria-pressed', String(this.showArchived));
      this.tools.append(b);
    }
    this.tools.append(button('New setlist', () => askSetlistName('New setlist', '', 'Next', (name) => {
      const s = newSetlist(name);
      lib.openRows.add(s.id);
      void lib.change([s, ...lib.setlists]);
      lib.addScores(s.id);
    })));

    this.list.replaceChildren();
    this.rows.clear();
    if (!active.length) this.list.append(el('li', 'empty', 'No setlists yet. Use New setlist to make one.'));
    for (const s of active) this.list.append(this.row(s));
    // Archived setlists follow the others, in grey, only when asked for.
    if (this.showArchived) for (const s of archived) this.list.append(this.row(s));
  }

  /** A setlist: tap to play it; the arrow slides its scores open; ⋯ for the rest. */
  private row(s: Setlist): HTMLLIElement {
    const { lib } = this;
    const play = button('', () => {
      if (s.entries.length) lib.play(s);
      else lib.toast.say('This setlist has no scores yet.');
    }, 'open row-button');
    play.append(el('span', 'item-title setlist-title', s.title), el('span', 'meta', (s.archived ? 'Archived · ' : '') + plural(s.entries.length, 'score')));

    const more = moreButton(s.title, (at) => showMenu(at, s.title, setlistMenuItems(lib.setlistHost(), s, {
      addScores: () => lib.addScores(s.id),
      exportPdf: () => lib.exportPdf(s.title, s.entries),
    })));

    const row = { more, ring: undefined as HTMLButtonElement | undefined };
    this.rows.set(s.id, row);
    this.showRing(s.id, row);

    const entries = el('ol', 'entries');
    entries.setAttribute('aria-label', `Scores in ${s.title}`);
    s.entries.forEach((e, i) => entries.append(this.entryRow(s, e, i, entries)));
    if (!s.entries.length) {
      const li = el('li', 'empty-set');
      li.append(button('Add scores', () => lib.addScores(s.id)));
      entries.append(li);
    }
    return expandableRow({
      cls: 'set' + (s.archived ? ' archived' : ''),
      id: s.id,
      open: lib.openRows,
      label: `Scores in ${s.title}`,
      head: [play, ...(row.ring ? [row.ring] : []), more],
      inner: entries,
    });
  }

  /** The setlists' offline status changed: update the rings in place, without rebuilding the rows. */
  showOffline() {
    for (const [id, row] of this.rows) this.showRing(id, row);
  }

  /** Give a row the ring for its setlist's status, or take it off when it has none. */
  private showRing(id: string, row: { more: HTMLElement; ring?: HTMLButtonElement }) {
    const { lib } = this, status = lib.offline.get(id);
    if (!status) {
      row.ring?.remove();
      row.ring = undefined;
      return;
    }
    if (!row.ring) {
      row.ring = button('', () => {
        const now = lib.offline.get(id);
        if (now) lib.toast.say(offlineText(now));
      }, 'quiet icon-button ring');
      row.more.before(row.ring);
    }
    row.ring.dataset.status = status.kind;
    row.ring.setAttribute('aria-label', offlineText(status));
    row.ring.innerHTML = ringSvg(status);
  }

  private entryRow(s: Setlist, e: Entry, i: number, list: HTMLElement): HTMLLIElement {
    const { lib } = this;
    const o = lib.originalOf(e.scoreId), title = lib.titleOf(e.scoreId), score = lib.saved.get(e.scoreId), missing = !o;
    const excerpt = score ? excerptName(score, e, lib.aspects.get(e.scoreId)) : null;
    const li = el('li', 'entry');
    const handle = button('', () => {}, 'quiet icon-button handle');
    handle.append(icon(GRIP));
    handle.setAttribute('aria-label', `Move ${title}`);
    dragToReorder(handle, li, list, i, (to) => void this.lib.update(moveEntry(s, i, to)));
    const open = button('', () => lib.play(s, e.id), 'open row-button');
    open.append(el('span', 'item-title', title));
    if (score?.key) open.append(el('span', 'meta', score.key));
    if (excerpt) open.append(el('span', 'pill', excerpt));
    if (missing) open.append(el('span', 'pill missing', 'Missing'));
    const more = moreButton(title, (at) => showMenu(at, title, [
      i > 0 && { label: 'Move up', run: () => void lib.update(moveEntry(s, i, i - 1)) },
      i < s.entries.length - 1 && { label: 'Move down', run: () => void lib.update(moveEntry(s, i, i + 1)) },
      o && { label: 'Change excerpt…', run: () => void lib.withPages(o, (sc) => pickEntryExcerpt(sc, title, s.id, e.id, lib.setlistHost())) },
      { label: 'Remove from setlist', run: () => { removeSetlistEntry(lib.setlistHost(), s.id, e.id, title); } },
    ]));
    li.append(handle, el('span', 'num', String(i + 1)), open, more);
    return li;
  }
}
