import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { namedExcerptOf, setName } from '../scores/excerpts';
import { insertPages, remove } from '../scores/edits';
import { cut, state } from '../scores/testing';
import { LiveSetlists } from './live';
import { newEntry, newSetlist, withSetlist, type Setlist } from './model';
import type { State } from '../scores/model';

const saveChanged = vi.hoisted(() => vi.fn<(all: readonly Setlist[], before: readonly Setlist[], also: [string, unknown][]) => Promise<void>>());
vi.mock('./store', () => ({ saveChanged }));

/** Three whole pages, the Kyrie being the first two. */
const mass = () => {
  const s = state([cut(0), cut(1), cut(2)]);
  const [a, b] = s.score.cuts;
  return { s: { ...s, score: setName(s.score, { last: b.id }, 'Kyrie') }, a, b };
};
const open = (s: State) => ({ id: 'p', state: s });

describe('LiveSetlists', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    saveChanged.mockReset();
    saveChanged.mockResolvedValue(undefined);
  });
  afterEach(() => vi.useRealTimers());

  it('carries an edit to the score\'s names and every setlist\'s entries of it', () => {
    const { s, b } = mass();
    const set: Setlist = { ...newSetlist('Autumn'), entries: [{ ...newEntry('p'), last: b.id }] };
    const live = new LiveSetlists([set], () => {}), score = open(s);
    // A page inserted after the Kyrie, while reading it, joins it.
    const { state: after } = insertPages(s, { id: b.id, after: true }, 2, 2, 1);
    live.editScore(score, s.score.cuts, after, { last: b.id });
    const last = after.score.cuts[2].id;
    expect(namedExcerptOf(score.state.score, { last })?.name).toBe('Kyrie');
    expect(live.all[0].entries[0].last).toBe(last);
  });

  it('moves an entry\'s end when the cut it names is removed, and undo gives back the exact setlists and state', () => {
    const { s, a, b } = mass();
    const set: Setlist = { ...newSetlist('Spring'), entries: [{ ...newEntry('p'), last: b.id }] };
    const live = new LiveSetlists([set], () => {}), score = open(s);
    const undo = live.editScore(score, s.score.cuts, remove(s, b.id));
    expect(live.all[0].entries[0].last).toBe(a.id);
    const redo = undo.undo();
    expect(live.all).toEqual([set]);
    expect(score.state).toBe(s);
    redo.redo();
    expect(live.all[0].entries[0].last).toBe(a.id);
    expect(score.state.score.cuts.map((c) => c.id)).not.toContain(b.id);
  });

  it('undo leaves a change made to another setlist since', () => {
    const { s, b } = mass();
    const one: Setlist = { ...newSetlist('One'), entries: [{ ...newEntry('p'), last: b.id }] }, two = newSetlist('Two');
    const live = new LiveSetlists([one, two], () => {}), score = open(s);
    const undo = live.editScore(score, s.score.cuts, remove(s, b.id));
    live.change(withSetlist(live.all, { ...two, title: 'Renamed' }));
    undo.undo();
    expect(live.all.map((x) => x.title)).toEqual(['One', 'Renamed']);
    expect(live.all[0]).toBe(one);
  });

  it('writes the score and the setlists in one write, half a second after', async () => {
    const { s, b } = mass();
    const set: Setlist = { ...newSetlist('Spring'), entries: [{ ...newEntry('p'), last: b.id }] };
    const live = new LiveSetlists([set], () => {});
    live.editScore(open(s), s.score.cuts, remove(s, b.id));
    await vi.advanceTimersByTimeAsync(500);
    expect(saveChanged).toHaveBeenCalledTimes(1);
    const [all, , also] = saveChanged.mock.calls[0];
    expect(all[0].entries[0].last).not.toBe(b.id);
    expect(also.some(([k]) => k === 'score:p')).toBe(true);
  });

  it('takes a menu\'s change back and forward', () => {
    const live = new LiveSetlists([], () => {});
    const undo = live.change([newSetlist('New')]);
    expect(live.all).toHaveLength(1);
    const redo = undo.undo();
    expect(live.all).toHaveLength(0);
    redo.redo();
    expect(live.all).toHaveLength(1);
  });

  it('takes a state change back and forward (an eraser sweep)', () => {
    const { s } = mass();
    const score = open(s), live = new LiveSetlists([], () => {});
    const after = remove(s, s.score.cuts[0].id);
    score.state = after;
    const redo = live.stateStep(score, s).undo();
    expect(score.state).toBe(s);
    redo.redo();
    expect(score.state).toBe(after);
  });
});
