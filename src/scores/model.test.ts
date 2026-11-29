import { describe, expect, it } from 'vitest';
import { A4, _forPages, newScore } from './model';
import { split } from '../scores/edits';
import { aspects } from './testing';

const fresh = () => ({ score: newScore('s', [A4, A4, A4]), ink: {} });

describe('newScore', () => {
  it('has every page once, in order', () => {
    const p = newScore('p', aspects);
    expect(p.cuts.map((c) => [c.page, c.y0, c.y1])).toEqual([[0, 0, 1], [1, 0, 1], [2, 0, 1]]);
    expect(new Set(p.cuts.map((c) => c.id)).size).toBe(3);
  });
  it('takes the cut ids from the pages, the same every time', () => {
    const p = newScore('x', [1.4, 1.4, 0.7]);
    expect(p.cuts.map((c) => [c.id, c.page])).toEqual([['p0', 0], ['p1', 1], ['p2', 2]]);
    expect(newScore('x', [1.4, 1.4, 0.7])).toEqual(p);
  });
  it('leaves a cut made by an edit with an id that is none of the pages\'', () => {
    const state = { score: newScore('x', [A4, A4]), ink: {} };
    const ids = split(state, state.score.cuts[0].id, 0.5).state.score.cuts.map((c) => c.id);
    expect(ids.filter((id) => !/^p\d+$/.test(id))).toHaveLength(1);
  });
});

describe('forPages', () => {
  it('drops cuts of pages the original no longer has', () => {
    expect(_forPages(fresh(), [A4, A4]).score.cuts.map((c) => c.page)).toEqual([0, 1]);
  });
  it('starts again from the pages when nothing is left', () => {
    const state = fresh();
    const s = { ...state, score: { ...state.score, cuts: state.score.cuts.slice(2) } };
    expect(_forPages(s, [A4]).score.cuts.map((c) => c.page)).toEqual([0]);
  });
});
