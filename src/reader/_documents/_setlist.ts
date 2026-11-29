// What the two setlist documents share: an entry's title, frames and place in its setlist, where
// frames are saved from and found again, and the export of the whole setlist.

import type { ExportPart } from '../../export/pdf';
import { ends, type Excerpt } from '../../scores/excerpts';
import type { Frame } from '../../scores/frames';
import { entryFrames } from '../../setlists/layout';
import type { Entry, Setlist } from '../../setlists/model';
import type { DocumentContext, TitleParts } from '../_document';
import type { LastRead } from '../_last-read';
import { excerptLabel, scoreTitle } from './_shared';

/** An entry of a setlist as the documents read it: where it is, its title, and its frames. */
export interface EntryInfo {
  entry: Entry;
  /** The entry's place in its setlist, from 0, and how many entries there are. */
  index: number;
  of: number;
  title: string;
  /** What the entry plays of its score: its ends, none for the whole score. */
  excerpt: Excerpt;
  frames: Frame[];
}

/** Each entry of `setlist`, laid out from what the context knows. */
export function entryInfos(ctx: DocumentContext, setlist: Setlist): EntryInfo[] {
  return setlist.entries.map((entry, index) => ({
    entry,
    index,
    of: setlist.entries.length,
    title: scoreTitle(ctx, entry.scoreId),
    excerpt: ends(entry),
    frames: entryFrames(entry, ctx.known(entry.scoreId)),
  }));
}

/** What a screen starting in an entry is called: "2/5", what it plays, and the score's title. */
export function entryParts(ctx: DocumentContext, e: EntryInfo): TitleParts {
  return { position: { n: e.index + 1, of: e.of }, excerpt: excerptLabel(ctx, e.entry.scoreId, e.excerpt), title: e.title };
}

/** The spot of entry `entryId` of a setlist at `cut`. */
export const entrySpot = (setlistId: string, entryId: string, cut: string): LastRead => ({ kind: 'setlist', id: setlistId, entry: entryId, cut });

/** What an export of the whole setlist is made of: each entry's excerpt of its score, and the titles of those whose file is gone. */
export function setlistExport(ctx: DocumentContext, setlist: Setlist): { title: string; parts: ExportPart[]; missing: string[] } {
  const parts: ExportPart[] = [], missing: string[] = [];
  for (const e of setlist.entries) {
    const original = ctx.library.find((o) => o.id === e.scoreId);
    if (original) parts.push({ original, excerpt: ends(e) });
    else missing.push(scoreTitle(ctx, e.scoreId));
  }
  return { title: setlist.title, parts, missing };
}
