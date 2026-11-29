// Laying out what each entry of a setlist plays as frames, and whether the setlist can be read
// continuously. Pure: the reader and the offline job give it what is loaded.

import { excerptCuts } from '../scores/excerpts';
import { pack, placeholder, type Frame } from '../scores/frames';
import { newScore, type Aspects, type Cut, type Score } from '../scores/model';
import type { Entry, Setlist } from './model';

/** What is known of a score, to lay out what entries play of it. */
export type Known =
  /** Its cuts (open, or saved, or fresh from its page shapes) and its pages' shapes. */
  | { kind: 'cuts'; cuts: readonly Cut[]; aspects: Aspects }
  /** Its file is gone and its shapes aren't known: one frame saying so. */
  | { kind: 'gone' }
  /** Its shapes have never been measured, but its file may be read later: no layout. */
  | { kind: 'none' };

/**
 * What is known of score `id` from its saved record and the shapes of its pages. A saved score with
 * its shapes gives its cuts; shapes alone give the cuts it would open with (every page whole, the
 * same ids every time); otherwise it is gone when its file isn't there, and has no layout when it is.
 */
export function knownFrom(id: string, saved: Score | undefined, aspects: Aspects | undefined, fileThere: boolean): Known {
  if (saved && aspects) return { kind: 'cuts', cuts: saved.cuts, aspects };
  if (aspects) return { kind: 'cuts', cuts: newScore(id, aspects).cuts, aspects };
  return fileThere ? { kind: 'none' } : { kind: 'gone' };
}

/** The frames entry `e` plays: its excerpt's cuts packed; one placeholder for 'gone' and 'none', and for an excerpt with no cuts. */
export function entryFrames(e: Entry, known: Known): Frame[] {
  if (known.kind !== 'cuts') return [placeholder()];
  const frames = pack(excerptCuts([...known.cuts], e), known.aspects);
  return frames.length ? frames : [placeholder()];
}

/** Whether the setlist can be read continuously: none of its entries' scores has no layout. */
export function canBeContinuous(s: Setlist, known: (scoreId: string) => Known): boolean {
  return s.entries.every((e) => known(e.scoreId).kind !== 'none');
}

/** Whether the setlist is read continuously now: set so, and it can be. */
export const readContinuously = (s: Setlist, known: (scoreId: string) => Known): boolean => !!s.continuous && canBeContinuous(s, known);
