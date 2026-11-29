// What the four documents share: a score's title and what it plays, page info text, and finding
// the frame that holds a cut.

import { titleOf } from '../../originals/path-utils';
import { excerptName, type Excerpt } from '../../scores/excerpts';
import { frameOf, type Frame } from '../../scores/frames';
import type { DocumentContext } from '../_document';

/** A score's title: its file's, else as last seen, else "Missing score". */
export function scoreTitle(ctx: DocumentContext, scoreId: string): string {
  const original = ctx.library.find((o) => o.id === scoreId);
  return (original && titleOf(original.path)) ?? ctx.titles[scoreId] ?? 'Missing score';
}

/** What `excerpt` of a score is called ("Kyrie", "Pages 2–3"); undefined for the whole score or a score not known. */
export function excerptLabel(ctx: DocumentContext, scoreId: string, excerpt: Excerpt): string | undefined {
  const known = ctx.known(scoreId);
  return (known.kind === 'cuts' && excerptName(known.score, excerpt, known.aspects)) || undefined;
}

/** "Page 4 of 4", or "Pages 3–4 of 4": frames `a` to `b` (0-based) among the `n` frames of their excerpt. */
export function pageText(a: number, b: number, n: number): string {
  return b > a ? `Pages ${a + 1}–${b + 1} of ${n}` : `Page ${b + 1} of ${n}`;
}

/** The index of the frame holding cut `cut`, among `frames`; undefined when none does. */
export function frameHolding(frames: readonly Frame[], cut: string): number | undefined {
  const i = frameOf(frames, cut);
  return i < 0 ? undefined : i;
}

/** The first cut on a frame; undefined on one with none (a placeholder). */
export const firstCut = (frame: Frame | undefined): string | undefined => frame?.items[0]?.cut.id;
