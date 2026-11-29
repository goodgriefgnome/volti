// One entry of a setlist read by score: the frames of the cuts it plays, with the previous and
// next entries as the documents either side of it.

import type { ExportPart } from '../../export/pdf';
import type { Excerpt } from '../../scores/excerpts';
import type { Frame } from '../../scores/frames';
import { canBeContinuous } from '../../setlists/layout';
import { setContinuous, withSetlist, type Entry, type Setlist } from '../../setlists/model';
import type { MenuItem } from '../../ui/overlay';
import type { Continuous, DocumentContext, DocumentHost, ReaderDocument, TitleParts, TitleRow } from '../_document';
import type { LastRead } from '../_last-read';
import { ContinuousDocument } from './_continuous';
import { addToSetlist, entryRows, setlistItems } from './_menus';
import { firstCut, frameHolding, pageText } from './_shared';
import { entryInfos, entryParts, entrySpot, setlistExport, type EntryInfo } from './_setlist';

export class EntryDocument implements ReaderDocument {
  private info: EntryInfo | undefined;
  /** Where the entry was last, to read the one now there when it is removed. */
  private lastIndex = 0;
  private list: Frame[] = [];

  constructor(readonly ctx: DocumentContext, readonly setlistId: string, readonly entryId: string) {
    this.relay();
  }

  private get setlist(): Setlist | undefined { return this.ctx.live.get(this.setlistId); }

  /** `info` is there while the entry is: it goes when it is removed, and the document is then replaced. */
  private get entry(): Entry | undefined { return this.info?.entry; }

  frames() { return this.list; }

  scoreAt(_i: number) { return this.entry?.scoreId ?? ''; }

  editedFrames(_i: number) { return { from: 0, frames: this.list }; }

  excerptAt(_i: number): Excerpt | undefined { return this.info?.excerpt; }

  title(_i: number): TitleParts {
    return this.info ? entryParts(this.ctx, this.info) : { title: '' };
  }

  pageInfo(first: number, last: number) { return pageText(first, last, this.list.length); }

  /** "Next" and the next entry's title, or the end. */
  afterText() {
    const next = this.neighbour(1);
    return next ? `Next\n${next.title}` : 'End of the setlist';
  }

  spot(i: number): LastRead | undefined {
    const cut = firstCut(this.list[i]);
    return cut ? entrySpot(this.setlistId, this.entryId, cut) : undefined;
  }

  find(spot: LastRead) {
    if (spot.kind !== 'setlist' || spot.id !== this.setlistId || spot.entry !== this.entryId) return undefined;
    return frameHolding(this.list, spot.cut);
  }

  /** The entry `dir` places from this one, laid out as it is now. */
  private neighbour(dir: 1 | -1): EntryInfo | undefined {
    const s = this.setlist;
    if (!s) return undefined;
    const at = s.entries.findIndex((e) => e.id === this.entryId);
    return at < 0 ? undefined : entryInfos(this.ctx, s)[at + dir];
  }

  private async adjacent(dir: 1 | -1): Promise<ReaderDocument | null> {
    const s = this.setlist;
    const at = s ? s.entries.findIndex((e) => e.id === this.entryId) : -1;
    const e = s?.entries[at + dir];
    if (!e) return null;
    await this.ctx.load([e.scoreId]);
    return new EntryDocument(this.ctx, this.setlistId, e.id);
  }

  previous() { return this.adjacent(-1); }

  next() { return this.adjacent(1); }

  get continuous(): Continuous {
    const s = this.setlist;
    return s?.continuous && !canBeContinuous(s, (id) => this.ctx.known(id)) ? 'unavailable' : 'off';
  }

  async replacement(spot: LastRead | undefined, continuous: boolean): Promise<ReaderDocument> {
    const s = this.setlist;
    const here = s?.entries.some((e) => e.id === this.entryId) ? this.entryId : s?.entries[Math.min(this.lastIndex, s.entries.length - 1)]?.id ?? this.entryId;
    return replaceSetlistDocument(this.ctx, this.setlistId, spot, continuous, here);
  }

  relay() {
    const s = this.setlist;
    this.info = s && entryInfos(this.ctx, s).find((e) => e.entry.id === this.entryId);
    this.list = this.info?.frames ?? [];
    if (this.info) this.lastIndex = this.info.index;
  }

  titleHeading() { return this.setlist?.title ?? ''; }

  titleRows(h: DocumentHost, _at: number): TitleRow[] {
    const s = this.setlist;
    if (!s) return [];
    const infos = entryInfos(this.ctx, s);
    return entryRows(this.ctx, h, s, infos, this.info?.index ?? -1, (k) => h.go(new EntryDocument(this.ctx, this.setlistId, s.entries[k].id)));
  }

  titleAdd(h: DocumentHost) { return addToSetlist(h, this.setlistId); }

  moreHeading() { return this.titleHeading(); }

  async moreItems(_anchor: HTMLElement, h: DocumentHost): Promise<MenuItem[]> { return setlistItems(this, h, this.setlistId); }

  exportParts(): { title: string; parts: ExportPart[]; missing: string[] } {
    const s = this.setlist;
    return s ? setlistExport(this.ctx, s) : { title: '', parts: [], missing: [] };
  }
}

/**
 * Store the mode on the setlist (not an undo step), and give the document to read instead: the
 * setlist read continuously when `continuous` and it can be, else the by-score document of the
 * entry of `spot` (or `fallback`, when `spot` names none that is there).
 */
export async function replaceSetlistDocument(ctx: DocumentContext, setlistId: string, spot: LastRead | undefined, continuous: boolean, fallback: string): Promise<ReaderDocument> {
  const was = ctx.live.get(setlistId);
  if (!was) return new EntryDocument(ctx, setlistId, fallback);
  ctx.live.change(withSetlist(ctx.live.all, setContinuous(was, continuous)));
  const s = ctx.live.get(setlistId)!;
  await ctx.load(s.entries.map((e) => e.scoreId));
  if (continuous && canBeContinuous(s, (id) => ctx.known(id))) return new ContinuousDocument(ctx, setlistId);
  const wanted = spot?.kind === 'setlist' && spot.id === setlistId ? spot.entry : fallback;
  return new EntryDocument(ctx, setlistId, s.entries.some((e) => e.id === wanted) ? wanted : s.entries.some((e) => e.id === fallback) ? fallback : s.entries[0].id);
}
