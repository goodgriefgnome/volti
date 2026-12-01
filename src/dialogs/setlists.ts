// Setlist menus and dialogs that both the library and the reader use: naming and picking a
// setlist, adding scores or a score to one, picking what an entry plays, removing an entry with
// Undo, and a setlist's ⋯ menu and delete confirmation. Ones that a single screen uses live with
// that screen.

import { titleOf } from '../originals/path-utils';
import type { SourceFile } from '../originals/types';
import type { Excerpt } from '../scores/excerpts';
import type { Score } from '../scores/model';
import { addEntries, defaultSetlist, duplicate, newSetlist, setEntryExcerpt, withSetlist, type Setlist } from '../setlists/model';
import { deleteSetlist, saveLastAddedTo } from '../setlists/store';
import { askText } from '../ui/ask-text';
import { button, el, plural } from '../ui/dom';
import { failed, failedOnce } from '../ui/failure';
import { buttonRow, closeOverlay, showDialog, showMenu, type MenuItem } from '../ui/overlay';
import { openAddScores } from './add-scores';
import { openExcerptPicker } from './excerpt-picker';
import { openScore, type LibraryScore } from './open-score';
import { askPasswordsOf } from './passwords';
import type { ExcerptSource } from './thumbnail-strip';

/** Where setlists and their entries are changed. */
export interface SetlistHost {
  setlists(): readonly Setlist[];
  /** Save a change to the setlists (with `scores`, whose cuts new excerpts name), and show it. */
  change(next: Setlist[], scores?: ExcerptSource[]): void;
  /** Open setlist `id`'s row in the list, where the screen has rows (as Duplicate does in the library). */
  openRow?(id: string): void;
  /** Note that scores were added to setlist `id`, the default from now on. */
  addedTo?(id: string): void;
  /** Setlist `s` has been deleted from storage: take it out of the screen. */
  deleted(s: Setlist): void;
  /** Say why deleting a setlist failed; defaults to `say`. */
  fail?(text: string): void;
  /** Say something in a toast, with an action when there is one (such as Undo). */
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

function noteAddedTo(h: SetlistHost, id: string) {
  h.addedTo?.(id);
  void saveLastAddedTo(id).catch((e) => failedOnce('save the setlist last added to', e));
}

/**
 * "Add to <default setlist>" and "Add to setlist…" for a score, or `excerpt` of it, called
 * `what`; the second opens `pickSetlist` below `anchor`. `lastAddedTo` is the id of the setlist a
 * score was last added to; `added` hears when it is added.
 */
export function addToSetlistItems(
  h: SetlistHost,
  anchor: Element,
  scoreId: string,
  what: string,
  lastAddedTo: string | undefined,
  excerpt?: Excerpt,
  added?: () => void,
): MenuItem[] {
  const add = (s: Setlist) => {
    s = h.setlists().find((x) => x.id === s.id) ?? s;
    noteAddedTo(h, s.id);
    h.change(withSetlist(h.setlists(), addEntries(s, [{ scoreId, excerpt }])));
    h.say(`Added “${what}” to “${s.title}”.`);
    added?.();
  };
  const d = defaultSetlist(h.setlists(), lastAddedTo);
  return [
    ...(d ? [{ label: `Add to “${d.title}”`, run: () => add(d) }] : []),
    { label: 'Add to setlist…', run: () => pickSetlist(anchor, `Add “${what}” to`, h.setlists(), add, scoreId) },
  ];
}

export interface AddScoresOptions {
  originals: readonly SourceFile[];
  saved: ReadonlyMap<string, Score>;
  open?(o: SourceFile): Promise<LibraryScore | null>;
  askPasswords?(files: readonly SourceFile[]): void;
}

/** Open "Add scores" for setlist `id`; what is picked goes at the end. */
export function addScoresToSetlist(h: SetlistHost, id: string, options: AddScoresOptions) {
  const s = h.setlists().find((x) => x.id === id);
  if (!s) return;
  openAddScores({
    setlist: s,
    originals: options.originals,
    saved: options.saved,
    askPasswords: options.askPasswords ?? ((files) => void askPasswordsOf(files)),
    open: options.open ?? ((o) => openScore(o).catch((e) => {
      h.say(failed('open', e, titleOf(o.path)));
      return null;
    })),
    add: (entries, scores) => {
      const now = h.setlists().find((x) => x.id === id);
      if (!now) return;
      noteAddedTo(h, id);
      // The scores excerpts were picked from too, so the excerpts and the cuts they name agree.
      h.change(withSetlist(h.setlists(), addEntries(now, entries)), scores);
      h.say(`Added ${plural(entries.length, 'score')} to “${now.title}”.`);
    },
  });
}

/** Pick the cuts an entry of a setlist plays, in the excerpt picker. */
export function pickEntryExcerpt(src: ExcerptSource, title: string, setlistId: string, entryId: string, h: SetlistHost) {
  const s = h.setlists().find((x) => x.id === setlistId);
  const index = s ? s.entries.findIndex((e) => e.id === entryId) : -1;
  if (!s || index < 0) return;
  openExcerptPicker({
    ...src,
    question: `Which part of “${title}” does entry ${index + 1} play?`,
    verb: 'This entry plays',
    named: true,
    excerpt: s.entries[index],
    done: (excerpt) => {
      const now = h.setlists().find((x) => x.id === setlistId);
      if (now) h.change(withSetlist(h.setlists(), setEntryExcerpt(now, entryId, excerpt)), [src]);
    },
  });
}

/**
 * Take entry `entryId` out of its setlist, with Undo when entries remain (or always, unless
 * `emptyLeaves`, when an empty setlist closes the reader). Gives whether entries remain.
 */
export function removeSetlistEntry(h: SetlistHost, setlistId: string, entryId: string, title: string, emptyLeaves = false): boolean {
  const s = h.setlists().find((x) => x.id === setlistId);
  const at = s ? s.entries.findIndex((x) => x.id === entryId) : -1;
  if (!s || at < 0) return true;
  const e = s.entries[at];
  const next = { ...s, entries: s.entries.filter((x) => x !== e) };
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
      try {
        await deleteSetlist(h.setlists(), s.id);
      } catch (e) {
        (h.fail ?? h.say)(failed('delete', e, s.title));
        return;
      }
      h.deleted(s);
    }, 'danger')),
  );
}

/**
 * The ⋯ menu's items for a setlist: `addScores` first when given (in the library; the reader has +
 * in its title menu), then Rename, Duplicate, Export PDF (when it has scores), Archive or
 * Unarchive, and Delete when archived.
 */
export function setlistMenuItems(
  h: SetlistHost,
  s: Setlist,
  actions: { addScores?(): void; exportPdf(): void },
): MenuItem[] {
  const now = () => h.setlists().find((x) => x.id === s.id) ?? s;
  const update = (next: Setlist) => h.change(withSetlist(h.setlists(), next));
  return [
    ...(actions.addScores ? [{ label: 'Add scores…', run: actions.addScores }] : []),
    { label: 'Rename…', run: () => askSetlistName('Rename setlist', s.title, 'Rename', (title) => update({ ...now(), title })) },
    { label: 'Duplicate', run: () => {
      const c = duplicate(s);
      h.openRow?.(c.id);
      h.change([c, ...h.setlists()]);
      h.say(`Made “${c.title}”.`);
    } },
    ...(s.entries.length > 0 ? [{ label: 'Export PDF…', run: actions.exportPdf }] : []),
    s.archived
      ? { label: 'Unarchive', run: () => { update({ ...now(), archived: false }); h.say(`Unarchived “${s.title}”.`); } }
      : { label: 'Archive', run: () => { update({ ...now(), archived: true }); h.say(`Archived “${s.title}”.`); } },
    ...(s.archived ? [{ label: 'Delete…', run: () => confirmDeleteSetlist(h, s) }] : []),
  ];
}

