// A named excerpt of a score read on its own: the frames of the cuts it plays. Nothing is
// adjacent to it, and its ends follow edits to the score's cuts.

import type { ExportPart } from '../../export/pdf';
import type { SourceFile } from '../../originals/types';
import { ends, excerptCuts, followEdit, type Excerpt } from '../../scores/excerpts';
import { pack, placeholder, type Frame } from '../../scores/frames';
import type { Cut } from '../../scores/model';
import type { MenuItem } from '../../ui/overlay';
import type { Continuous, DocumentContext, DocumentHost, ReaderDocument, TitleParts, TitleRow } from '../_document';
import type { LastRead } from '../_last-read';
import { ScoreDocument } from './_score';
import { nameExcerpt, scoreItems, scoreRows } from './_menus';
import { excerptLabel, firstCut, frameHolding, pageText, scoreTitle } from './_shared';

export class ExcerptDocument implements ReaderDocument {
  readonly continuous: Continuous = 'none';
  private list: Frame[] = [];
  /** The score's cuts when the frames were last laid out, for the excerpt to follow an edit from. */
  private cuts: readonly Cut[] | undefined;
  private played: Excerpt;

  constructor(readonly ctx: DocumentContext, readonly original: SourceFile, excerpt: Excerpt) {
    this.played = ends(excerpt);
    this.relay();
  }

  /** The excerpt it plays now. */
  get excerpt(): Excerpt { return this.played; }

  frames() { return this.list; }

  scoreAt(_i: number) { return this.original.id; }

  editedFrames(_i: number) { return { from: 0, frames: this.list }; }

  excerptAt(_i: number): Excerpt { return this.played; }

  title(_i: number): TitleParts {
    return { title: scoreTitle(this.ctx, this.original.id), excerpt: excerptLabel(this.ctx, this.original.id, this.played) };
  }

  pageInfo(first: number, last: number) { return pageText(first, last, this.list.length); }

  afterText() { return null; }

  spot(i: number): LastRead | undefined {
    const cut = firstCut(this.list[i]);
    return cut ? { kind: 'excerpt', id: this.original.id, ...this.played, cut } : undefined;
  }

  find(spot: LastRead) {
    if (spot.kind !== 'excerpt' || spot.id !== this.original.id || spot.first !== this.played.first || spot.last !== this.played.last) return undefined;
    return frameHolding(this.list, spot.cut);
  }

  async previous(): Promise<ReaderDocument | null> { return null; }

  async next(): Promise<ReaderDocument | null> { return null; }

  async replacement(_spot: LastRead | undefined, _continuous: boolean): Promise<ReaderDocument> { return this; }

  relay() {
    const known = this.ctx.known(this.original.id);
    if (known.kind !== 'cuts') { this.list = [placeholder()]; return; }
    const cuts = known.score.cuts;
    if (this.cuts && this.cuts !== cuts) this.played = followEdit(this.played, this.cuts, cuts, true);
    this.cuts = cuts;
    this.list = pack(excerptCuts(cuts, this.played), known.aspects);
    if (!this.list.length) this.list = [placeholder()];
  }

  titleHeading() { return scoreTitle(this.ctx, this.original.id); }

  titleRows(h: DocumentHost, _at: number): TitleRow[] {
    return scoreRows(this.ctx, h, this.original.id, this.played, {
      whole: () => new ScoreDocument(this.ctx, this.original),
      excerpt: (x) => new ExcerptDocument(this.ctx, this.original, x),
    });
  }

  titleAdd(h: DocumentHost) { return nameExcerpt(h, this.original.id, this.titleHeading()); }

  /** The excerpt's name, else the score's title. */
  moreHeading() { return excerptLabel(this.ctx, this.original.id, this.played) ?? this.titleHeading(); }

  moreItems(anchor: HTMLElement, h: DocumentHost): Promise<MenuItem[]> {
    return scoreItems(this, anchor, h, this.original, this.played, this.moreHeading(), () => h.shown());
  }

  exportParts(): { title: string; parts: ExportPart[]; missing: string[] } {
    const title = scoreTitle(this.ctx, this.original.id), name = excerptLabel(this.ctx, this.original.id, this.played);
    return { title: name ? `${title} - ${name}` : title, parts: [{ original: this.original, excerpt: this.played }], missing: [] };
  }
}
