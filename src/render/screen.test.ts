import { describe, expect, it } from 'vitest';
import { pack } from '../scores/frames';
import { aspects, cut, sarabande } from '../scores/testing';
import { offlinePageWidths, pageWidths, setlistPageWidths } from './screen';
import { layStrip, screenStarts, stripPageWidths, stripScreen } from './strip';

describe('pageWidths', () => {
  it('gives each page the widest of the slots it is drawn into', () => {
    const frames = pack([cut(0, 0, 1), cut(1, 0, 1)], aspects);
    expect(pageWidths(frames, [500, 600])).toEqual(new Map([[0, 500], [1, 600]]));
  });
});

describe('offlinePageWidths', () => {
  const frames = pack(sarabande().score.cuts, aspects);
  it('on a square screen is the strip\'s', () => {
    expect(offlinePageWidths(frames, 1000, 1000, 1, 0.9)).toEqual(stripPageWidths(frames, 1000, 1000, 1, 0.9));
  });
  it('holds the widths of both orientations, and nothing else', () => {
    const both = offlinePageWidths(frames, 1280, 800, 1, 0.9);
    const a = stripPageWidths(frames, 1280, 800, 1, 0.9), b = stripPageWidths(frames, 800, 1280, 1, 0.9);
    for (const p of new Set([...a.keys(), ...b.keys()])) {
      expect([...both.get(p)!].sort()).toEqual([...new Set([...(a.get(p) ?? []), ...(b.get(p) ?? [])])].sort());
    }
    expect([...both.keys()].sort()).toEqual([...new Set([...a.keys(), ...b.keys()])].sort());
  });
  it('gives only the pages an excerpt plays', () => {
    const widths = offlinePageWidths(pack([cut(0, 0, 1), cut(2, 0, 1)], aspects), 800, 1280, 1, 0.9);
    expect([...widths.keys()]).toEqual([0, 2]);
  });
  it('gives more widths where a lower smallest scale fits more frames', () => {
    const tall = pack([cut(0), cut(1), cut(2)], aspects);
    const at90 = offlinePageWidths(tall, 1280, 800, 1, 0.9), at60 = offlinePageWidths(tall, 1280, 800, 1, 0.6);
    expect(Math.min(...[...at60.get(0)!])).toBeLessThan(Math.min(...[...at90.get(0)!]));
  });
});

describe('setlistPageWidths', () => {
  const two = pack([cut(0, 0, 1), cut(1, 0, 1)], aspects), four = pack([cut(0, 0, 1), cut(1, 0, 1), cut(2, 0, 1), cut(0, 0, 1)], aspects);
  it('by score, sizes each entry by its own frames', () => {
    const [a] = setlistPageWidths([two, four], false, 1280, 800, 1, 0.6);
    expect(a).toEqual(offlinePageWidths(two, 1280, 800, 1, 0.6));
  });
  it('continuous, gives a two-frame entry the widths of the whole setlist\'s strip', () => {
    const [a] = setlistPageWidths([two, four], true, 1280, 800, 1, 0.6);
    expect(a).toEqual(offlinePageWidths(two, 1280, 800, 1, 0.6, 6));
    expect(Math.min(...[...a.get(0)!])).toBeLessThan(Math.min(...[...offlinePageWidths(two, 1280, 800, 1, 0.6).get(0)!]));
  });
  it('counts an entry with no frames as one', () => {
    const [a] = setlistPageWidths([two, []], true, 1280, 800, 1, 0.6);
    expect(a).toEqual(offlinePageWidths(two, 1280, 800, 1, 0.6, 3));
  });
});

describe('what the strip layouts show is what is pinned offline', () => {
  const entries = [pack([cut(0), cut(1), cut(2)], aspects), pack([cut(1)], aspects), pack([cut(0), cut(2), cut(1), cut(0)], aspects)];
  const W = 1280, H = 800, smallest = 0.6;
  /** The widths of every page on every screen of a layout of `frames`, whichever Advance. */
  const shown = (frames: ReturnType<typeof pack>, count?: number) => {
    const layout = layStrip(frames.map((f) => f.aspect), W, H, 1, smallest, count);
    const out: [number, number][] = [];
    for (const advance of ['page', 'screen'] as const) {
      for (const start of screenStarts(layout, advance)) {
        const sc = stripScreen(layout, start);
        const on = [...sc.whole, ...(sc.part === undefined ? [] : [sc.part])];
        for (const [p, w] of pageWidths(on.map((i) => frames[i]), sc.boxes.map((b) => b.w))) out.push([p, w]);
      }
    }
    return out;
  };
  it('by score, for each entry', () => {
    const pinned = setlistPageWidths(entries, false, W, H, 1, smallest);
    entries.forEach((frames, e) => {
      for (const [p, w] of shown(frames)) expect(pinned[e].get(p)?.has(w), `entry ${e} page ${p} at ${w}`).toBe(true);
    });
  });
  it('continuous, the whole setlist on one strip', () => {
    const pinned = setlistPageWidths(entries, true, W, H, 1, smallest);
    const all = entries.flat();
    for (const [p, w] of shown(all, all.length)) {
      expect(pinned.some((m) => m.get(p)?.has(w)), `page ${p} at ${w}`).toBe(true);
    }
  });
});
