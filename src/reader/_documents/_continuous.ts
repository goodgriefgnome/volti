// A setlist read continuously: every entry's frames on one strip, in the order of the entries,
// each entry playing its excerpt. Nothing is adjacent to it.

import type { ExportPart } from '../../export/pdf';
import type { Excerpt } from '../../scores/excerpts';
import type { Frame } from '../../scores/frames';
import type { Setlist } from '../../setlists/model';
import type { MenuItem } from '../../ui/overlay';
import type { Continuous, DocumentContext, DocumentHost, ReaderDocument, TitleParts, TitleRow } from '../_document';
import type { LastRead } from '../_last-read';
import { replaceSetlistDocument } from './_entry';
import { addToSetlist, entryRows, setlistItems } from './_menus';
import { firstCut, frameHolding, pageText } from './_shared';
import { entryInfos, entryParts, entrySpot, setlistExport, type EntryInfo } from './_setlist';

export class ContinuousDocument implements ReaderDocument {
  readonly continuous: Continuous = 'on';
  private infos: EntryInfo[] = [];
  private list: Frame[] = [];
  /** `ends[k]` is one past entry `k`'s last frame on the strip. */
  private ends: number[] = [];

  constructor(readonly ctx: DocumentContext, readonly setlistId: string) {
    this.relay();
  }

  private get setlist(): Setlist | undefined { return this.ctx.live.get(this.setlistId); }

  /** The entry frame `i` is in: its place among the entries. */
  private entryAt(i: number): number {
    const at = this.ends.findIndex((end) => i < end);
    return at < 0 ? Math.max(0, this.ends.length - 1) : at;
  }

  /** The first frame of entry `k`. */
  private startOf(k: number): number { return k > 0 ? this.ends[k - 1] : 0; }

  /** The first frame of the entry with this id; undefined when there is none. */
  startOfEntry(entryId: string): number | undefined {
    const k = this.infos.findIndex((e) => e.entry.id === entryId);
    return k < 0 ? undefined : this.startOf(k);
  }

  frames() { return this.list; }

  scoreAt(i: number) { return this.infos[this.entryAt(i)]?.entry.scoreId ?? ''; }

  editedFrames(i: number) {
    const k = this.entryAt(i);
    return { from: this.startOf(k), frames: this.infos[k]?.frames ?? [] };
  }

  excerptAt(i: number): Excerpt | undefined { return this.infos[this.entryAt(i)]?.excerpt; }

  title(i: number): TitleParts {
    const e = this.infos[this.entryAt(i)];
    return e ? entryParts(this.ctx, e) : { title: '' };
  }

  /** Counted among the frames of the first frame's entry: its frames on the screen, not the next entry's. */
  pageInfo(first: number, last: number) {
    const k = this.entryAt(first), from = this.startOf(k);
    return pageText(first - from, Math.min(last, this.ends[k] - 1) - from, this.infos[k]?.frames.length ?? 0);
  }

  afterText() { return 'End of the setlist'; }

  spot(i: number): LastRead | undefined {
    const e = this.infos[this.entryAt(i)], cut = firstCut(this.list[i]);
    return e && cut ? entrySpot(this.setlistId, e.entry.id, cut) : undefined;
  }

  /** Looks only in the spot's entry, so the same score played twice is found where the spot says. */
  find(spot: LastRead) {
    if (spot.kind !== 'setlist' || spot.id !== this.setlistId) return undefined;
    const k = this.infos.findIndex((e) => e.entry.id === spot.entry);
    if (k < 0) return undefined;
    const f = frameHolding(this.infos[k].frames, spot.cut);
    return f === undefined ? undefined : this.startOf(k) + f;
  }

  async previous(): Promise<ReaderDocument | null> { return null; }

  async next(): Promise<ReaderDocument | null> { return null; }

  async replacement(spot: LastRead | undefined, continuous: boolean): Promise<ReaderDocument> {
    return replaceSetlistDocument(this.ctx, this.setlistId, spot, continuous, this.infos[0]?.entry.id ?? '');
  }

  relay() {
    const s = this.setlist;
    this.infos = s ? entryInfos(this.ctx, s) : [];
    this.list = this.infos.flatMap((e) => e.frames);
    let at = 0;
    this.ends = this.infos.map((e) => (at += e.frames.length));
  }

  titleHeading() { return this.setlist?.title ?? ''; }

  /** The entries, the one holding frame `at` marked; going to one lands on its first frame. */
  titleRows(h: DocumentHost, at: number): TitleRow[] {
    const s = this.setlist;
    if (!s) return [];
    return entryRows(this.ctx, h, s, this.infos, this.entryAt(at), (k) => h.go(this, this.startOf(k)));
  }

  titleAdd(h: DocumentHost) { return addToSetlist(h, this.setlistId); }

  moreHeading() { return this.titleHeading(); }

  async moreItems(_anchor: HTMLElement, h: DocumentHost): Promise<MenuItem[]> { return setlistItems(this, h, this.setlistId); }

  exportParts(): { title: string; parts: ExportPart[]; missing: string[] } {
    const s = this.setlist;
    return s ? setlistExport(this.ctx, s) : { title: '', parts: [], missing: [] };
  }
}
