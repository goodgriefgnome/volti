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

/** How a score stands: open, opening, or why it can't be opened (nothing for one not tried yet). */
export type ScoreStatus = 'open' | 'opening' | 'missing' | 'needsAccess';

/** The scores being read, each opened when first needed, with its original open only near the one being read. */
export class OpenScores {
  private scores = new Map<string, OpenScore>();
  private opening = new Map<string, Promise<OpenScore | null>>();
  /** The scores found unreadable: no file and no saved pages, or a file Volti may not read until access is allowed. */
  private failed = new Map<string, 'missing' | 'needsAccess'>();
  /** The reader has closed: an original that finishes opening now is closed again. */
  closed = false;
  /** Called when a score finishes opening. */
  onOpened?: (scoreId: string) => void;

  /** `originalOf` gives a score's file in the library; none when it is gone. */
  constructor(private originalOf: (scoreId: string) => SourceFile | undefined, first: OpenScore | null) {
    if (first) this.scores.set(first.id, first);
  }

  get(scoreId: string): OpenScore | undefined { return this.scores.get(scoreId); }

  /** How the score stands; undefined for one not tried yet, or dropped. */
  status(scoreId: string): ScoreStatus | undefined {
    if (this.scores.get(scoreId)?.draw) return 'open';
    return this.failed.get(scoreId) ?? (this.opening.has(scoreId) ? 'opening' : undefined);
  }

  /** The score's file is not in the library: only its saved pages can be shown. */
  fileGone(scoreId: string): boolean { return !this.originalOf(scoreId); }

  /**
   * Open the score, or find that it can't be. Only with `ask` (the score is being turned to, not
   * opened ahead of time) is a PDF's password asked for; one that can't be opened without it then
   * waits for that. `askAccess` (a tap that opens it) asks for access to the scores folder too.
   */
  ensure(scoreId: string, ask = false, askAccess = false): Promise<OpenScore | null> {
    if (this.failed.has(scoreId)) return Promise.resolve(null);
    const have = this.scores.get(scoreId);
    if (have?.draw) return Promise.resolve(have);
    let p = this.opening.get(scoreId);
    if (!p) {
      p = this.open(scoreId, ask, askAccess).catch((e) => {
        if (e instanceof PasswordNotGiven && !ask) return null;
        // Not lost, only not readable until access to the scores folder is allowed again.
        const locked = e instanceof NoAccess;
        if (!locked && !(e instanceof FileGone)) console.error(e);
        this.failed.set(scoreId, locked ? 'needsAccess' : 'missing');
        return null;
      }).finally(() => this.opening.delete(scoreId));
      this.opening.set(scoreId, p);
    }
    // Opened ahead of time without asking for a password: ask now.
    return ask ? p.then((s) => s ?? (this.failed.has(scoreId) ? null : this.ensure(scoreId, true, askAccess))) : p;
  }

  private async open(id: string, ask: boolean, askAccess: boolean): Promise<OpenScore> {
    const original = this.originalOf(id);
    if (!this.scores.has(id)) {
      const s = await openScore(id, original, ask, askAccess);
      if (this.closed) { s.close?.(); throw new Error('Closed'); }
      const have = this.scores.get(id);
      if (have) {
        drop(have); // opened by another meanwhile
        have.draw = s.draw; have.drawProgressive = s.drawProgressive; have.readable = s.readable; have.close = s.close;
        return have;
      }
      this.scores.set(s.id, s);
      this.onOpened?.(s.id);
      return s;
    }
    const { draw, drawProgressive, aspects, readable, close } = await openPages(id, original, ask, askAccess);
    if (this.closed) { close?.(); throw new Error('Closed'); }
    try {
      const have = this.scores.get(id);
      if (have) {
        drop(have); // opened by another meanwhile
        have.draw = draw; have.drawProgressive = drawProgressive; have.readable = readable; have.close = close;
        return have;
      }
      const { state } = await loadScore(id, aspects);
      const s: OpenScore = { id, original, aspects, state, draw, drawProgressive, readable, close };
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
    for (const [id, why] of this.failed) if (why === 'needsAccess') this.failed.delete(id);
    for (const s of this.scores.values()) drop(s);
  }

  /** Keep the scores `keep`, open those of `ahead` ahead of time, and close the originals of scores further away. */
  keepNear(keep: readonly string[], ahead: readonly string[]) {
    const near = new Set(keep);
    for (const s of this.scores.values()) {
      if (!near.has(s.id)) drop(s);
    }
    for (const id of ahead) void this.ensure(id);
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
