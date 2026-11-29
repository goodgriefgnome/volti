import { describe, expect, it, vi } from 'vitest';
import { setName } from '../scores/excerpts';
import { cut, state } from '../scores/testing';
import { LiveSetlists } from '../setlists/live';
import { newEntry, newSetlist, type Setlist } from '../setlists/model';
import type { SourceFile } from '../originals/types';
import { Reading, setlistItems } from './_reading';

vi.mock('../setlists/store', () => ({ saveChanged: vi.fn().mockResolvedValue(undefined) }));
const live = (s: Setlist[] = []) => new LiveSetlists(s, () => {});

/** Three whole pages, the Kyrie being the first two. */
const mass = () => {
  const s = state([cut(0), cut(1), cut(2)]);
  const [a, b] = s.score.cuts;
  return { s: { ...s, score: setName(s.score, { last: b.id }, 'Kyrie') }, a, b };
};
const item = { scoreId: 'p', title: 'Mass' };

describe('Reading', () => {
  it('plays a setlist entry\'s excerpt, and the whole score for a score', () => {
    const { s, b } = mass();
    const e = { ...newEntry('p'), last: b.id };
    const set: Setlist = { ...newSetlist('Spring'), entries: [e] };
    const r = new Reading([{ ...item, entryId: e.id }], { kind: 'setlist', id: set.id }, live([set]));
    expect(r.playedCuts(0, s.score.cuts)).toHaveLength(2);
    expect(r.excerptName(0, s.score)).toBe('Kyrie');
    expect(new Reading([item], { kind: 'score' }, live()).playedCuts(0, s.score.cuts)).toHaveLength(3);
  });

  it('lists a setlist\'s entries again in place, keeping a score found missing; an entry with no original is fileGone, not missing', () => {
    const a = newEntry('p'), b = newEntry('q');
    const set: Setlist = { ...newSetlist('Spring'), entries: [a, b] };
    const originals = new Map([['p', { id: 'p', path: 'Mass.pdf' } as SourceFile]]);
    const items = setlistItems(set, originals, { q: 'Requiem' });
    expect(items.map((it) => [it.title, !!it.missing, !!it.fileGone])).toEqual([['Mass', false, false], ['Requiem', false, true]]);
    const r = new Reading(items, { kind: 'setlist', id: set.id }, live([set]));
    const shared = r.items;
    items[0].missing = true; // it couldn't be opened
    r.relist(setlistItems({ ...set, entries: [b, a, a] }, originals, {}));
    expect(r.items).toBe(shared);
    expect(r.items.map((it) => [it.title, !!it.missing])).toEqual([['Missing score', false], ['Mass', true], ['Mass', true]]);
  });

  it('turns to another score only in a score\'s own reader', () => {
    const r = new Reading([item], { kind: 'score' }, live());
    r.turnTo({ scoreId: 'q', title: 'Requiem' });
    expect(r.items.map((x) => x.title)).toEqual(['Requiem']);
    const x = new Reading([item], { kind: 'excerpt', excerpt: {} }, live());
    x.turnTo({ scoreId: 'q', title: 'Requiem' });
    expect(x.items.map((it) => it.title)).toEqual(['Mass']);
  });

  it('reads the whole score again after an excerpt', () => {
    const { b } = mass();
    const r = new Reading([item], { kind: 'score' }, live());
    r.play(0, { last: b.id });
    expect(r.what.kind).toBe('excerpt');
    r.readWhole();
    expect(r.what.kind).toBe('score');
    expect(r.excerpt(0)).toBeUndefined();
  });

  it('plays another excerpt: the entry, in a setlist; the excerpt read, otherwise', () => {
    const { b } = mass();
    const e = newEntry('p'), set: Setlist = { ...newSetlist('Spring'), entries: [e] };
    const r = new Reading([{ ...item, entryId: e.id }], { kind: 'setlist', id: set.id }, live([set]));
    r.play(0, { last: b.id });
    expect(r.entry(0)).toEqual({ id: e.id, scoreId: 'p', last: b.id });
    const x = new Reading([item], { kind: 'excerpt', excerpt: {} }, live());
    x.play(0, { first: b.id, name: 'not kept' } as never);
    expect(x.what).toEqual({ kind: 'excerpt', excerpt: { first: b.id } });
  });

  it('adds what it reads to a setlist, new or not', () => {
    const { b } = mass();
    const r = new Reading([item], { kind: 'excerpt', excerpt: { last: b.id } }, live());
    const fresh = newSetlist('New');
    r.addTo(fresh);
    expect(r.live.all).toHaveLength(1);
    expect(r.live.all[0].entries.map(({ id: _, ...e }) => e)).toEqual([{ scoreId: 'p', last: b.id }]);
  });
});
