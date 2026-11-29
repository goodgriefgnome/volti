import { describe, expect, it } from 'vitest';
import { A4, cut, state } from '../scores/testing';
import { newScore } from '../scores/model';
import { addEntries, newSetlist, setContinuous, type Setlist } from './model';
import { canBeContinuous, entryFrames, knownFrom, readContinuously, type Known } from './layout';

const four = state([cut(0), cut(1), cut(2), cut(3)]);
const cuts: Known = { kind: 'cuts', cuts: four.score.cuts, aspects: [A4, A4, A4, A4] };
const entry = (scoreId: string, excerpt: { first?: string; last?: string } = {}) => addEntries(newSetlist('s'), [{ scoreId, excerpt }]).entries[0];

describe('entryFrames', () => {
  it('packs only the cuts the excerpt plays', () => {
    const [, b, c] = four.score.cuts;
    expect(entryFrames(entry('a', { first: b.id, last: c.id }), cuts)).toHaveLength(2);
    expect(entryFrames(entry('a'), cuts)).toHaveLength(4);
  });
  it('gives one placeholder for a score that is gone or has no layout', () => {
    for (const known of [{ kind: 'gone' }, { kind: 'none' }] as Known[]) {
      const frames = entryFrames(entry('a'), known);
      expect(frames).toHaveLength(1);
      expect(frames[0].items).toEqual([]);
    }
  });
});

describe('knownFrom', () => {
  it('gives fresh cuts p0… when only the shapes are known', () => {
    const k = knownFrom('x', undefined, [A4, A4], true);
    expect(k.kind === 'cuts' && k.cuts.map((c) => c.id)).toEqual(['p0', 'p1']);
    expect(k).toEqual({ kind: 'cuts', cuts: newScore('x', [A4, A4]).cuts, aspects: [A4, A4] });
  });
  it('gives the saved cuts when it has them', () => {
    expect(knownFrom('x', four.score, [A4, A4, A4, A4], true)).toEqual({ kind: 'cuts', cuts: four.score.cuts, aspects: [A4, A4, A4, A4] });
  });
  it('is gone with no file and no shapes, and has no layout with a file', () => {
    expect(knownFrom('x', undefined, undefined, false)).toEqual({ kind: 'gone' });
    expect(knownFrom('x', undefined, undefined, true)).toEqual({ kind: 'none' });
  });
});

describe('canBeContinuous', () => {
  const s: Setlist = addEntries(newSetlist('s'), [{ scoreId: 'a' }, { scoreId: 'b' }]);
  it('is false with one entry that has no layout, and true with one that is gone', () => {
    expect(canBeContinuous(s, (id) => (id === 'b' ? { kind: 'none' } : cuts))).toBe(false);
    expect(canBeContinuous(s, (id) => (id === 'b' ? { kind: 'gone' } : cuts))).toBe(true);
  });
  it('is read continuously only when set so and it can be', () => {
    expect(readContinuously(s, () => cuts)).toBe(false);
    expect(readContinuously(setContinuous(s, true), () => cuts)).toBe(true);
    expect(readContinuously(setContinuous(s, true), () => ({ kind: 'none' }))).toBe(false);
  });
});
