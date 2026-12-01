// Setlist menus and dialogs that both the library and the reader use: naming and picking a
// setlist, adding a score to one, picking what an entry plays, removing an entry with Undo, and a
// setlist's ⋯ menu and delete confirmation. Ones that a single screen uses live with that screen.

import type { Excerpt } from '../scores/excerpts';
import { addEntries, defaultSetlist, duplicate, newSetlist, setEntryExcerpt, withSetlist, type Setlist } from '../setlists/model';
import { deleteSetlist, saveLastAddedTo } from '../setlists/store';
import { askText } from '../ui/ask-text';
import { button, el } from '../ui/dom';
import { failed, failedOnce } from '../ui/failure';
import { buttonRow, closeOverlay, showDialog, showMenu, type MenuItem } from '../ui/overlay';
import { openExcerptPicker } from './excerpt-picker';
import type { ExcerptSource } from './thumbnail-strip';

/** Where setlists and their entries are changed. */
export interface SetlistHost {
  setlists(): readonly Setlist[];
  /** Save a change to the setlists, opening `openId`'s row where the screen has rows, and show it. */
  change(next: Setlist[], openId?: string): void;
  addedTo?(id: string): void;
  deleted(s: Setlist): void;
  fail?(text: string): void;
  say(text: string, action?: [label: string, run: () => void]): void;
}

/** Ask for a setlist's name. */
export function askSetlistName(heading: string, value: string, okLabel: string, done: (name: string) => void) {
  askText({
    title: heading,
    value,
    placeholder: 'For example, Spring recital',
    label: 'Setlist name',
    okLabel,
    check: (v) => (v.trim() ? null : ''),
    done: (v) => done(v.trim()),
  });
}

/**
 * A menu of setlists to add to: the active ones, then the archived ones, then New setlist….
 * With `scoreId`, setlists that already have that score say so.
 */
export function pickSetlist(anchor: Element, title: string, setlists: readonly Setlist[], pick: (s: Setlist) => void, scoreId?: string) {
  const has = (s: Setlist) => !!scoreId && s.entries.some((e) => e.scoreId === scoreId);
  const ordered = [...setlists.filter((s) => !s.archived), ...setlists.filter((s) => s.archived)];
  showMenu(anchor, title, [
    ...ordered.map((s) => ({
      label: s.title + (s.archived ? ' (archived)' : '') + (has(s) ? ' · has it already' : ''),
      run: () => pick(s),
    })),
    { label: 'New setlist…', run: () => askSetlistName('New setlist', '', 'Make setlist', (name) => pick(newSetlist(name))) },
  ]);
}

export function _noteAddedTo(h: SetlistHost, id: string) {
  h.addedTo?.(id);
  void saveLastAddedTo(id).catch((e) => failedOnce('save the setlist last added to', e));
}

/** "Add to <default setlist>" and "Add to setlist…" for a score, or `excerpt` of it, called `what`. */
export function addToSetlistItems(h: SetlistHost, anchor: Element, scoreId: string, what: string, lastAddedTo?: string, excerpt?: Excerpt, added?: () => void): MenuItem[] {
  const add = (s: Setlist) => {
    s = h.setlists().find((x) => x.id === s.id) ?? s;
    _noteAddedTo(h, s.id);
    h.change(withSetlist(h.setlists(), addEntries(s, [{ scoreId, excerpt }])), s.id);
    h.say(`Added “${what}” to “${s.title}”.`);
    added?.();
  };
  const d = defaultSetlist(h.setlists(), lastAddedTo);
  return [
    ...(d ? [{ label: `Add to “${d.title}”`, run: () => add(d) }] : []),
    { label: 'Add to setlist…', run: () => pickSetlist(anchor, `Add “${what}” to`, h.setlists(), add, scoreId) },
  ];
}

/** Pick the cuts an entry of a setlist plays, in the excerpt picker. */
export function pickEntryExcerpt(src: ExcerptSource, title: string, setlistId: string, entryId: string, h: SetlistHost) {
  const s = h.setlists().find((x) => x.id === setlistId), index = s ? s.entries.findIndex((e) => e.id === entryId) : -1;
  if (!s || index < 0) return;
  openExcerptPicker({
    ...src,
    question: `Which part of “${title}” does entry ${index + 1} play?`,
    verb: 'This entry plays',
    named: true,
    excerpt: s.entries[index],
    done: (excerpt) => {
      const now = h.setlists().find((x) => x.id === setlistId);
      if (now) h.change(withSetlist(h.setlists(), setEntryExcerpt(now, entryId, excerpt)));
    },
  });
}

/** Take entry `entryId` out of its setlist, with Undo unless `emptyLeaves` and none remain. Gives whether entries remain. */
export function removeSetlistEntry(h: SetlistHost, setlistId: string, entryId: string, title: string, emptyLeaves = false): boolean {
  const s = h.setlists().find((x) => x.id === setlistId), at = s ? s.entries.findIndex((x) => x.id === entryId) : -1;
  if (!s || at < 0) return true;
  const e = s.entries[at], next = { ...s, entries: s.entries.filter((x) => x !== e) };
  h.change(withSetlist(h.setlists(), next));
  if (emptyLeaves && !next.entries.length) return false;
  h.say(`Removed “${title}” from “${s.title}”.`, ['Undo', () => {
    const now = h.setlists().find((x) => x.id === setlistId);
    if (!now) return;
    const entries = [...now.entries];
    entries.splice(Math.min(at, entries.length), 0, e);
    h.change(withSetlist(h.setlists(), { ...now, entries }));
  }]);
  return true;
}

/** Only an archived setlist can be deleted. */
export function confirmDeleteSetlist(h: SetlistHost, s: Setlist) {
  const d = showDialog(`Delete “${s.title}”?`);
  d.append(
    el('p', '', 'The scores, with their cuts and markings, stay in the library.'),
    buttonRow(button('Cancel', closeOverlay), button('Delete', async () => {
      closeOverlay();
      try { await deleteSetlist(h.setlists(), s.id); } catch (e) { (h.fail ?? h.say)(failed('delete', e, s.title)); return; }
      h.deleted(s);
    }, 'danger')),
  );
}

/** The ⋯ menu's items for a setlist (`addScores` first in the library; the reader has + in its title menu). */
export function setlistMenuItems(h: SetlistHost, s: Setlist, actions: { addScores?(): void; exportPdf(): void }): MenuItem[] {
  const now = () => h.setlists().find((x) => x.id === s.id) ?? s;
  const update = (next: Setlist) => h.change(withSetlist(h.setlists(), next));
  return [
    ...(actions.addScores ? [{ label: 'Add scores…', run: actions.addScores }] : []),
    { label: 'Rename…', run: () => askSetlistName('Rename setlist', s.title, 'Rename', (title) => update({ ...now(), title })) },
    { label: 'Duplicate', run: () => { const c = duplicate(s); h.change([c, ...h.setlists()], c.id); h.say(`Made “${c.title}”.`); } },
    ...(s.entries.length > 0 ? [{ label: 'Export PDF…', run: actions.exportPdf }] : []),
    s.archived
      ? { label: 'Unarchive', run: () => { update({ ...now(), archived: false }); h.say(`Unarchived “${s.title}”.`); } }
      : { label: 'Archive', run: () => { update({ ...now(), archived: true }); h.say(`Archived “${s.title}”.`); } },
    ...(s.archived ? [{ label: 'Delete…', run: () => confirmDeleteSetlist(h, s) }] : []),
  ];
}
