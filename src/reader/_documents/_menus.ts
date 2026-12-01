// What the documents' menus do, in the reader: the title menu's rows and the dialogs they open
// (another entry's cuts, removing an entry, adding scores, a score's named excerpts), the ⋯
// menu's items, and exporting. Each is given the document it acts for and the host.

import { addScoresToSetlist, addToSetlistItems, pickEntryExcerpt, removeSetlistEntry, setlistMenuItems, type SetlistHost } from '../../dialogs/setlists';
import { moveToFolder, renameFile, type ScoreFileHost } from '../../dialogs/score-files';
import { openExportPdf } from '../../dialogs/export-pdf';
import { addNamedExcerpt, changeNamedExcerpt, deleteNamedExcerpt, type NamedExcerptHost } from '../../dialogs/named-excerpts';
import type { ExcerptSource } from '../../dialogs/thumbnail-strip';
import { folderStatus } from '../../originals/linked-folder';
import { subfolders, titleOf } from '../../originals/path-utils';
import type { SourceFile } from '../../originals/types';
import { canvasesOf } from '../../page-cache/cache';
import { ends, sameExcerpt, sortedExcerpts, type Excerpt } from '../../scores/excerpts';
import type { NamedExcerpt, Score } from '../../scores/model';
import { loadSavedScore, saveScore } from '../../scores/store';
import { moveEntry, withSetlist, type Setlist } from '../../setlists/model';
import { loadLastAddedTo } from '../../setlists/store';
import { button, dpr } from '../../ui/dom';
import { failed } from '../../ui/failure';
import { buttonRow, closeOverlay, overlayOpen, showDialog, whenOverlayCloses, type MenuItem } from '../../ui/overlay';
import type { DocumentContext, DocumentHost, ReaderDocument, TitleRow } from '../_document';
import type { OpenScore } from '../_open-scores';
import { excerptLabel } from './_shared';
import type { EntryInfo } from './_setlist';

/** An open score's pages, for the excerpt picker. */
function source(cur: OpenScore): ExcerptSource {
  return { state: cur.state, aspects: cur.aspects, pages: (p, w) => canvasesOf(cur.drawProgressive!(p + 1, Math.round(w * dpr()))) };
}

/** What `reopenAfter` gives back: ways to say the title menu should wait for something, or not come back at all. */
interface Reopen {
  /** The menu comes back only once `p` is done (the reader has gone to the entry it will show). */
  after(p: Promise<unknown>): void;
  /** The menu doesn't come back (the reader is leaving). */
  cancel(): void;
}

/** Open the title menu again once the dialog opened now closes, unless another took its place. */
export function reopenAfter(h: DocumentHost): Reopen {
  let wait: Promise<unknown> = Promise.resolve(), cancelled = false;
  whenOverlayCloses(() => setTimeout(() => {
    void wait.then(() => { if (!cancelled && !overlayOpen()) h.titleMenu(); });
  }));
  return { after: (p) => { wait = p; }, cancel: () => { cancelled = true; } };
}

/* ---------- a score's named excerpts ---------- */

/** Changing a score's named excerpts from the reader, saved with the score. */
function excerptHost(h: DocumentHost, cur: OpenScore): NamedExcerptHost {
  return {
    setlists: h.live.all,
    aspects: cur.aspects,
    save: (score, setlists) => {
      cur.state = { ...cur.state, score };
      if (setlists) h.live.change(setlists);
      h.live.saveScore(cur);
      h.shown();
    },
    say: (t) => h.say(t),
  };
}

/** How a score's document makes the documents its rows go to. */
export interface ScoreDocuments {
  whole(): ReaderDocument;
  excerpt(excerpt: Excerpt): ReaderDocument;
}

/**
 * The rows of a score's title menu: Whole score, and its named excerpts. `read` is the excerpt
 * read, none for the whole score.
 */
export function scoreRows(ctx: DocumentContext, h: DocumentHost, scoreId: string, read: Excerpt | undefined, make: ScoreDocuments): TitleRow[] {
  const rows: TitleRow[] = [{ label: 'Whole score', name: 'whole score', current: !read, go: () => h.go(make.whole()) }];
  const known = ctx.known(scoreId);
  if (known.kind !== 'cuts') return rows;
  const score = known.score;
  for (const x of sortedExcerpts(score)) {
    rows.push({
      label: x.name,
      name: x.name,
      current: !!read && sameExcerpt(score.cuts, x, read),
      go: () => h.go(make.excerpt(ends(x))),
      change: () => void changeNamed(h, scoreId, x, read, make),
      remove: () => void askToDeleteNamed(h, scoreId, x, read, make),
    });
  }
  return rows;
}

/** Name part of the score, in the excerpt picker. */
export async function addNamed(h: DocumentHost, scoreId: string, title: string) {
  if (!(await h.access())) { h.titleMenu(); return; }
  const cur = await h.open(scoreId);
  if (!cur?.draw) { h.titleMenu(); return; }
  addNamedExcerpt(source(cur), title, excerptHost(h, cur));
  reopenAfter(h);
}

/** Change the name and the cuts of a named excerpt, following it if it is the one read. */
async function changeNamed(h: DocumentHost, scoreId: string, x: NamedExcerpt, read: Excerpt | undefined, make: ScoreDocuments) {
  if (!(await h.access())) { h.titleMenu(); return; }
  const cur = await h.open(scoreId);
  if (!cur?.draw) { h.titleMenu(); return; }
  const isRead = !!read && sameExcerpt(cur.state.score.cuts, x, read);
  changeNamedExcerpt(source(cur), x, excerptHost(h, cur), (to) => {
    if (!isRead) return;
    h.live.saveScore(cur);
    h.go(make.excerpt(ends(to)));
  });
  reopenAfter(h);
}

/**
 * Delete a named excerpt, asking first. Deleting the one being read goes on to the next of the
 * score's (or the one before); with none left, back to the library.
 */
async function askToDeleteNamed(h: DocumentHost, scoreId: string, x: NamedExcerpt, read: Excerpt | undefined, make: ScoreDocuments) {
  const cur = await h.open(scoreId);
  if (!cur) return;
  const host = excerptHost(h, cur), score = cur.state.score;
  const isRead = !!read && sameExcerpt(score.cuts, x, read);
  const at = sortedExcerpts(score).findIndex((n) => n.name === x.name);
  const again = reopenAfter(h);
  deleteNamedExcerpt(score, x, {
    ...host,
    save: (next, setlists) => {
      host.save(next, setlists);
      if (!isRead) return;
      const left = sortedExcerpts(next), after = left[at] ?? left[at - 1];
      if (after) h.go(make.excerpt(ends(after))); else { again.cancel(); h.leave(); }
    },
  });
}

/* ---------- a setlist's entries ---------- */

/** Changing setlists from the reader; when `setlistId` is the setlist read, changes to its entries or title show at once. */
function setlistHost(h: DocumentHost, setlistId?: string, open?: OpenScore): SetlistHost {
  return {
    setlists: () => h.live.all,
    change: (next, scores) => {
      const before = setlistId ? h.live.get(setlistId) : undefined;
      for (const x of scores ?? []) {
        if (open?.state === x.state) h.live.saveScore(open);
        else void saveScore(x.state).catch((e) => h.say(failed('save the excerpts picked', e)));
      }
      h.live.change(next);
      const after = setlistId ? h.live.get(setlistId) : undefined;
      if (after?.entries.length && (after.entries !== before?.entries || after.title !== before?.title)) h.shown();
    },
    deleted: (s) => {
      h.live.change(h.live.all.filter((x) => x.id !== s.id));
      h.leave();
    },
    say: (t, action) => h.say(t, action),
  };
}

/** The rows of a setlist's title menu: its entries, the one read marked. */
export function entryRows(ctx: DocumentContext, h: DocumentHost, setlist: Setlist, infos: readonly EntryInfo[], current: number, go: (k: number) => void): TitleRow[] {
  return infos.map((info, k) => {
    const label = excerptLabel(ctx, info.entry.scoreId, info.excerpt);
    return {
      label: `${k + 1}. ${info.title}${label ? ` · ${label}` : ''}`,
      name: info.title,
      current: k === current,
      go: () => go(k),
      change: () => void changeEntry(h, setlist.id, info.entry.id, info.title),
      remove: () => confirmRemove(h, setlist.id, info.entry.id, info.title),
      index: k,
      move: (to) => {
        h.live.change(withSetlist(h.live.all, moveEntry(h.live.get(setlist.id) ?? setlist, k, to)));
        h.shown();
        h.titleMenu();
      },
    };
  });
}

/** Change which of the score's cuts entry `entryId` plays. */
async function changeEntry(h: DocumentHost, setlistId: string, entryId: string, title: string) {
  if (!(await h.access())) { h.titleMenu(); return; }
  const entry = h.live.get(setlistId)?.entries.find((e) => e.id === entryId);
  const cur = entry && await h.open(entry.scoreId);
  if (!cur?.draw || !entry) {
    h.say(`Could not open “${title}”.`);
    h.titleMenu();
    return;
  }
  pickEntryExcerpt(source(cur), title, setlistId, entryId, setlistHost(h, setlistId, cur));
  reopenAfter(h);
}

/** Ask before taking entry `entryId` out of the setlist; with none left, back to the library. */
function confirmRemove(h: DocumentHost, setlistId: string, entryId: string, title: string) {
  const s = h.live.get(setlistId);
  if (!s?.entries.some((e) => e.id === entryId)) return;
  const d = showDialog(`Remove “${title}” from “${s.title}”?`);
  const again = reopenAfter(h);
  d.append(buttonRow(button('Cancel', closeOverlay), button('Remove', () => {
    closeOverlay();
    if (!removeSetlistEntry(setlistHost(h, setlistId), setlistId, entryId, title, true)) { again.cancel(); h.leave(); }
  }, 'danger')));
}

/** Add scores to the end of the setlist, as from the library. */
export async function addScores(h: DocumentHost, setlistId: string) {
  // The scores as saved: a preview opens them from there.
  await h.live.flush();
  const saved = await Promise.all(h.library.map((o) => loadSavedScore(o.id)));
  if (!h.live.get(setlistId)) { h.titleMenu(); return; }
  addScoresToSetlist(setlistHost(h, setlistId), setlistId, {
    originals: h.library,
    saved: new Map(saved.filter((x): x is Score => !!x).map((x) => [x.id, x])),
  });
  reopenAfter(h);
}

/* ---------- the ⋯ menu ---------- */

/** The ⋯ items of a score read on its own, or of a named excerpt of it (no file items then). */
export async function scoreItems(doc: ReaderDocument, anchor: HTMLElement, h: DocumentHost, o: SourceFile, excerpt: Excerpt | undefined, what: string, renamed: (now: SourceFile) => void): Promise<MenuItem[]> {
  const add = addToSetlistItems(setlistHost(h), anchor, o.id, what, await loadLastAddedTo(), excerpt);
  const files = (): ScoreFileHost => ({ say: (t) => h.say(t), changed: (change) => { if ('now' in change) renamed(change.now); } });
  const exportItem = { label: 'Export PDF…', run: () => void exportDocument(h, doc) };
  if (excerpt) return [...add, exportItem];
  return [
    ...add,
    { label: 'Rename…', run: () => renameFile(files(), o) },
    exportItem,
    { label: 'Move to folder…', run: () => moveToFolder(files(), o, subfolders(h.library)) },
    { label: 'Remove', run: () => void removeFile(h, o) },
  ];
}

/** Move the score's file into Recently removed, and go back to the library. */
async function removeFile(h: DocumentHost, o: SourceFile) {
  try {
    await o.remove();
  } catch (e) {
    h.say(failed('remove', e, titleOf(o.path)));
    return;
  }
  h.leave();
}

/** The ⋯ items of a setlist. */
export function setlistItems(doc: ReaderDocument, h: DocumentHost, setlistId: string): MenuItem[] {
  const s = h.live.get(setlistId);
  if (!s) return [];
  return setlistMenuItems(setlistHost(h, setlistId), s, { exportPdf: () => void exportDocument(h, doc) });
}

/** Export what the reader pages through: the score, the excerpt, or the whole setlist. */
export async function exportDocument(h: DocumentHost, doc: ReaderDocument) {
  // Exporting reads the PDFs.
  if (!(await h.access())) return;
  h.dismiss();
  // The export reads the scores as saved.
  await h.live.flush();
  const { title, parts, missing } = doc.exportParts();
  if (!parts.length) { h.say('Its scores are all missing.'); return; }
  openExportPdf({
    title,
    parts,
    missing,
    toFolder: (await folderStatus()).kind !== 'none',
    saved: (name) => h.say(`Saved “${name}.pdf” in Exports, in the scores folder.`),
  });
}

/** What the title menu's + does for a score or an excerpt of it: name part of the score. */
export const nameExcerpt = (h: DocumentHost, scoreId: string, title: string) => ({ label: 'Add excerpt…', run: () => void addNamed(h, scoreId, title) });

/** What the title menu's + does in a setlist: add scores to it. */
export const addToSetlist = (h: DocumentHost, setlistId: string) => ({ label: 'Add scores…', run: () => void addScores(h, setlistId) });
