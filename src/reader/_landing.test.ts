import { describe, expect, it } from 'vitest';
import { A4, cut } from '../scores/testing';
import { pack } from '../scores/frames';
import { afterEdit, sameLayout } from './_landing';

const aspects = [A4, A4, A4, A4];
const framesOf = (cuts: ReturnType<typeof cut>[]) => pack(cuts, aspects);
const playedOf = (frames: ReturnType<typeof framesOf>) => frames.flatMap((f) => f.items.map((p) => p.cut));

describe('sameLayout', () => {
  const a = [cut(0), cut(1)];
  it('is true for the same cuts, and when only a pass differs', () => {
    expect(sameLayout(a, [...a])).toBe(true);
    expect(sameLayout(a, [a[0], { ...a[1], pass: 2 }])).toBe(true);
  });
  it('is false when a y1, page or pad differs, when ids differ, and when lengths differ', () => {
    expect(sameLayout(a, [a[0], { ...a[1], y1: 0.5 }])).toBe(false);
    expect(sameLayout(a, [a[0], { ...a[1], page: 2 }])).toBe(false);
    expect(sameLayout(a, [a[0], { ...a[1], pad: 0.2 }])).toBe(false);
    expect(sameLayout(a, [a[0], { ...a[1], id: 'other' }])).toBe(false);
    expect(sameLayout(a, [a[0]])).toBe(false);
  });
});

describe('afterEdit', () => {
  const cuts = [cut(0), cut(1), cut(2), cut(3)];
  const frames = framesOf(cuts);
  const before = playedOf(frames);
  it('repaints only the ink for an edit that moved nothing, with no focus or a focus on the screen', () => {
    expect(afterEdit(before, frames, 1, 1)).toEqual({ kind: 'redraw' });
    expect(afterEdit(before, frames, 1, 1, cuts[1].id)).toEqual({ kind: 'redraw' });
  });
  it('counts a part as on the screen: a focus on it repaints only the ink', () => {
    expect(afterEdit(before, frames, 0, 2, cuts[2].id)).toEqual({ kind: 'redraw' });
  });
  it('shows the screen at a focus after it, placed fresh', () => {
    expect(afterEdit(before, frames, 0, 1, cuts[3].id)).toEqual({ kind: 'show', frame: 3, place: 'fresh' });
  });
  it('shows the same screen, kept, when the layout moved', () => {
    const after = framesOf([cuts[0], cuts[2], cuts[3]]);
    expect(afterEdit(before, after, 1, 1)).toEqual({ kind: 'show', frame: 1, place: 'keep' });
  });
  it('brings a frame past the new end back to the last', () => {
    const after = framesOf([cuts[0], cuts[1]]);
    expect(afterEdit(before, after, 3, 3)).toEqual({ kind: 'show', frame: 1, place: 'keep' });
  });
});
