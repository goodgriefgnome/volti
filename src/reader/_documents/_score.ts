// A score read on its own: all its cuts, with the library's previous and next scores as the
// documents either side of it.

import type { ExportPart } from '../../export/pdf';
import type { SourceFile } from '../../originals/types';
import { pack, placeholder, type Frame } from '../../scores/frames';
import type { MenuItem } from '../../ui/overlay';
import type { Continuous, DocumentContext, DocumentHost, ReaderDocument, TitleParts, TitleRow } from '../_document';
import type { LastRead } from '../_last-read';
import { ExcerptDocument } from './_excerpt';
import { nameExcerpt, scoreItems, scoreRows } from './_menus';
import { firstCut, frameHolding, pageText, scoreTitle } from './_shared';

export class ScoreDocument implements ReaderDocument {
  readonly continuous: Continuous = 'none';
  private list: Frame[] = [];

  constructor(readonly ctx: DocumentContext, readonly original: SourceFile) {
    this.relay();
  }

  frames() { return this.list; }

  scoreAt(_i: number) { return this.original.id; }

  editedFrames(_i: number) { return { from: 0, frames: this.list }; }

  excerptAt(_i: number) { return undefined; }

  title(_i: number): TitleParts { return { title: scoreTitle(this.ctx, this.original.id) }; }

  pageInfo(first: number, last: number) { return pageText(first, last, this.list.length); }

  afterText() { return null; }

  spot(i: number): LastRead | undefined {
    const cut = firstCut(this.list[i]);
    return cut ? { kind: 'excerpt', id: this.original.id, cut } : undefined;
  }

  find(spot: LastRead) {
    if (spot.kind !== 'excerpt' || spot.id !== this.original.id || spot.first || spot.last) return undefined;
    return frameHolding(this.list, spot.cut);
  }

  previous() { return this.neighbour(-1); }

  next() { return this.neighbour(1); }

  /** The library's score `dir` places from this one, as a document of its own. */
  private async neighbour(dir: 1 | -1): Promise<ReaderDocument | null> {
    const here = this.ctx.library.findIndex((o) => o.id === this.original.id);
    const o = here < 0 ? undefined : this.ctx.library[here + dir];
    if (!o) return null;
    await this.ctx.load([o.id]);
    return new ScoreDocument(this.ctx, o);
  }

  async replacement(_spot: LastRead | undefined, _continuous: boolean): Promise<ReaderDocument> { return this; }

  relay() {
    const known = this.ctx.known(this.original.id);
    this.list = known.kind === 'cuts' ? pack(known.score.cuts, known.aspects) : [];
    if (!this.list.length) this.list = [placeholder()];
  }

  titleHeading() { return scoreTitle(this.ctx, this.original.id); }

  titleRows(h: DocumentHost, _at: number): TitleRow[] {
    return scoreRows(this.ctx, h, this.original.id, undefined, {
      whole: () => this,
      excerpt: (x) => new ExcerptDocument(this.ctx, this.original, x),
    });
  }

  titleAdd(h: DocumentHost) { return nameExcerpt(h, this.original.id, this.titleHeading()); }

  moreHeading() { return this.titleHeading(); }

  moreItems(anchor: HTMLElement, h: DocumentHost): Promise<MenuItem[]> {
    return scoreItems(this, anchor, h, this.original, undefined, this.titleHeading(), () => h.shown());
  }

  exportParts(): { title: string; parts: ExportPart[]; missing: string[] } {
    return { title: scoreTitle(this.ctx, this.original.id), parts: [{ original: this.original }], missing: [] };
  }
}
