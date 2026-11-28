import { describe, expect, it } from 'vitest';
import { locate, runLength, runOf, stripIndex } from './_run';

describe('a run of items on one strip', () => {
  const r = runOf([3, 1, 2]);
  it('starts each item after the one before', () => {
    expect(r.starts).toEqual([0, 3, 4]);
    expect(runLength(r)).toBe(6);
  });
  it('finds a frame\'s item and its own frame', () => {
    expect([0, 2, 3, 4, 5].map((i) => locate(r, i))).toEqual([{ k: 0, f: 0 }, { k: 0, f: 2 }, { k: 1, f: 0 }, { k: 2, f: 0 }, { k: 2, f: 1 }]);
  });
  it('clamps a frame past either end', () => {
    expect(locate(r, -1)).toEqual({ k: 0, f: 0 });
    expect(locate(r, 6)).toEqual({ k: 2, f: 1 });
  });
  it('finds a frame on the strip from its item', () => {
    expect(stripIndex(r, 2, 1)).toBe(5);
  });
  it('round-trips every frame', () => {
    for (let i = 0; i < runLength(r); i++) {
      const { k, f } = locate(r, i);
      expect(stripIndex(r, k, f)).toBe(i);
    }
  });
  it('skips an item with no frames', () => {
    const z = runOf([2, 0, 1]);
    expect(locate(z, 2)).toEqual({ k: 2, f: 0 });
  });
});
