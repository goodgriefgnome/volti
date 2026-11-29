// Opening and closing the scores being read: each score's saved state and a way to draw its pages,
// opened when first needed and dropped when far from the score being read.

import { askPassword } from '../dialogs/passwords';
import { folderStatus } from '../originals/linked-folder';
import { savedPages } from '../originals/read/original';
import { NoAccess, PasswordNotGiven, Unreachable, type DrawOptions, type Pages, type SourceFile } from '../originals/types';
import type { Drawn } from '../page-cache/types';
import { loadScore } from '../scores/store';
import { type Aspects, type State } from '../scores/model';

/** Draw a page of the score (from 1), `pxWidth` device pixels wide. */
export type DrawPage = (page: number, pxWidth: number, options?: DrawOptions) => Promise<Drawn>;

/** As DrawPage, with stand-ins first (page-cache's drawPageProgressive), then the page as asked for. */
export type DrawProgressive = (page: number, pxWidth: number, options?: DrawOptions) => AsyncIterable<Drawn>;

/** The score's file isn't in the library, and none of its pages is saved. */
export class FileGone extends Error {
  name = 'FileGone';
}

/**
 * A score's pages, to read: drawn from its file where it can be read; where it can't (no file in
 * the library, no access to the scores folder yet, or no password given) but its pages are saved
 * and their aspects known, drawn by id, which can show only the pages saved. Only with `ask` is its
 * password asked for, and only with `askAccess` (a tap that opens it) access to the scores folder.
 * Whoever gets the pages calls their `close`, if there is one, when done.
 */
export async function openPages(id: string, o: SourceFile | undefined, ask: boolean, askAccess = false): Promise<{ draw: DrawPage; drawProgressive: DrawProgressive; aspects: Aspects; readable: boolean; close?: () => void }> {
  let failure: unknown = o ? undefined : new FileGone(`The file of ${id} is gone`);
  const from = async (pages: Pages, close?: () => void) => ({
    draw: (page: number, pxWidth: number, options?: DrawOptions) => pages.draw(page, pxWidth, options),
    drawProgressive: (page: number, pxWidth: number, options?: DrawOptions) => pages.drawProgressive(page, pxWidth, options),
    aspects: await pages.aspects(),
    readable: pages.whole,
    close,
  });
  if (o) {
    try {
      if (!askAccess && !(await o.canReadNow())) {
        const f = await folderStatus();
        throw new NoAccess(f.kind !== 'none' && f.place === 'drive' ? 'Not signed in to Google Drive.' : 'Volti has no access to the scores folder.');
      };
      const original = await o.read(ask ? askPassword : undefined);
      try {
        return await from(original, () => original.close());
      } catch (e) {
        original.close();
        throw e;
      }
    } catch (e) {
      if (!(e instanceof NoAccess || e instanceof Unreachable || e instanceof PasswordNotGiven)) throw e;
      failure = e;
    }
  }
  const pages = await savedPages(id);
  if (!pages) throw failure;
  return from(pages);
}

/** A score open in the reader. Every entry of a setlist that plays the score shares it. */
export interface OpenScore {
  id: string;
  /** Missing when the file is gone from the library. */
  original?: SourceFile;
  aspects: Aspects;
  state: State;
  /** Dropped while the score is far from the one being read, and opened again when needed. */
  draw?: DrawPage;
  drawProgressive?: DrawProgressive;
  /** Closes the original `draw` draws from; set and cleared with `draw`. */
  close?: () => void;
  /** Its file can be read; false when its pages are drawn by id, so only those saved can be shown. */
  readable?: boolean;
}

/** A score in the order read: the score itself, or one entry of a setlist. */
export interface Item {
  scoreId: string;
  title: string;
  /** Missing when the score isn't in the library. */
  original?: SourceFile;
  entryId?: string;
  /** Can't be opened: no file, or none that can be read. */
  missing?: boolean;
  /** No file in the library, so its saved pages are all it can show. */
  fileGone?: boolean;
  /** Its file is in the scores folder, which Volti may not read until access is allowed again. */
  needsAccess?: boolean;
}

/** A score opened: its pages to draw, and its state. The pages are closed again when its state can't be loaded. */
export async function openScore(id: string, original: SourceFile | undefined, ask: boolean, askAccess = false): Promise<OpenScore> {
  const { draw, drawProgressive, aspects, readable, close } = await openPages(id, original, ask, askAccess);
  try {
    const { state } = await loadScore(id, aspects);
    return { id, original, aspects, state, draw, drawProgressive, readable, close };
  } catch (e) {
    close?.();
    throw e;
  }
}

/** The scores being read, each opened when first needed, with its original open only near the one being read. */
export class OpenScores {
  private scores = new Map<string, OpenScore>();
  private opening = new Map<string, Promise<OpenScore | null>>();
  /** The reader has closed: an original that finishes opening now is closed again. */
  closed = false;
  /** Called when a score finishes opening. */
  onOpened?: (scoreId: string) => void;

  constructor(private items: readonly Item[], first: OpenScore | null) {
    if (first) this.scores.set(first.id, first);
  }

  get(scoreId: string): OpenScore | undefined { return this.scores.get(scoreId); }

  /** Take a score opened elsewhere, as when the reader turns to another score. */
  adopt(s: OpenScore) {
    const old = this.scores.get(s.id);
    if (old && old !== s) drop(old);
    this.scores.set(s.id, s);
  }

  /**
   * Open item k's score, or find that it can't be. Only with `ask` (the score is being turned to,
   * not opened ahead of time) is a PDF's password asked for; one that can't be opened without it
   * then waits for that.
   */
  ensure(k: number, ask = false): Promise<OpenScore | null> {
    const it = this.items[k];
    if (!it || it.missing || it.needsAccess) return Promise.resolve(null);
    const have = this.scores.get(it.scoreId);
    if (have?.draw) return Promise.resolve(have);
    let p = this.opening.get(it.scoreId);
    if (!p) {
      p = this.open(it, it.original, ask).catch((e) => {
        if (e instanceof PasswordNotGiven && !ask) return null;
        // Not lost, only not readable until access to the scores folder is allowed again.
        const locked = e instanceof NoAccess;
        if (!locked && !(e instanceof FileGone)) console.error(e);
        for (const x of this.items) if (x.scoreId === it.scoreId) x[locked ? 'needsAccess' : 'missing'] = true;
        return null;
      }).finally(() => this.opening.delete(it.scoreId));
      this.opening.set(it.scoreId, p);
    }
    // Opened ahead of time without asking for a password: ask now.
    return ask ? p.then((s) => s ?? (it.missing ? null : this.ensure(k, true))) : p;
  }

  private async open(it: Item, original: SourceFile | undefined, ask: boolean): Promise<OpenScore> {
    if (!this.scores.has(it.scoreId)) {
      const s = await openScore(it.scoreId, original, ask);
      if (this.closed) { s.close?.(); throw new Error('Closed'); }
      const have = this.scores.get(it.scoreId);
      if (have) {
        drop(have); // opened by another meanwhile
        have.draw = s.draw; have.drawProgressive = s.drawProgressive; have.readable = s.readable; have.close = s.close;
        return have;
      }
      this.scores.set(s.id, s);
      this.onOpened?.(s.id);
      return s;
    }
    const { draw, drawProgressive, aspects, readable, close } = await openPages(it.scoreId, original, ask);
    if (this.closed) { close?.(); throw new Error('Closed'); }
    try {
      const have = this.scores.get(it.scoreId);
      if (have) {
        drop(have); // opened by another meanwhile
        have.draw = draw; have.drawProgressive = drawProgressive; have.readable = readable; have.close = close;
        return have;
      }
      const { state } = await loadScore(it.scoreId, aspects);
      const s: OpenScore = { id: it.scoreId, original, aspects, state, draw, drawProgressive, readable, close };
      this.scores.set(s.id, s);
      this.onOpened?.(s.id);
      return s;
    } catch (e) {
      close?.();
      throw e;
    }
  }

  /** Access to the scores folder was allowed: open the scores again, now from their PDFs too. */
  accessAllowed() {
    for (const it of this.items) it.needsAccess = false;
    for (const s of this.scores.values()) drop(s);
  }

  /** Keep the scores of the items `keep`, open those of `ahead` ahead of time, and close the originals of scores further away. */
  keepNear(keep: readonly number[], ahead: readonly number[]) {
    const near = new Set(keep.map((i) => this.items[i]?.scoreId));
    for (const s of this.scores.values()) {
      if (!near.has(s.id)) drop(s);
    }
    for (const i of ahead) if (i >= 0 && i < this.items.length) void this.ensure(i);
  }

  destroy() {
    for (const s of this.scores.values()) drop(s);
  }
}

/** Let go of a score's pages: close the original they are drawn from. */
function drop(s: OpenScore) {
  s.close?.();
  s.close = undefined;
  s.draw = undefined;
  s.drawProgressive = undefined;
}
