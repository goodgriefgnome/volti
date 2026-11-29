import { describe, expect, it, vi } from 'vitest';
import { setName } from '../../scores/excerpts';
import { remove } from '../../scores/edits';
import { newScore } from '../../scores/model';
import { A4 } from '../../scores/testing';
import { setContinuous } from '../../setlists/model';
import type { ReaderDocument } from '../_document';
import { ContinuousDocument } from './_continuous';
import { EntryDocument } from './_entry';
import { ExcerptDocument } from './_excerpt';
import { ScoreDocument } from './_score';
import { context, file, setlistOf } from './_testing';

vi.mock('../../setlists/store', () => ({ saveChanged: vi.fn().mockResolvedValue(undefined) }));

const aspects = [A4, A4, A4, A4];
const mass = () => {
  const score = newScore('a', aspects);
  return setName(score, { last: 'p1' }, 'Kyrie');
};

describe('a score', () => {
  const ctx = context({ scores: { a: mass() }, files: [file('z', 'Alpha'), file('a', 'Mass'), file('b', 'Nocturne')], aspects });
  const doc = new ScoreDocument(ctx, ctx.library[1]);
  it('has every frame, in its own score, titled, with no afterText', () => {
    expect(doc.frames()).toHaveLength(4);
    expect(doc.scoreAt(2)).toBe('a');
    expect(doc.title(0)).toEqual({ title: 'Mass' });
    expect(doc.afterText()).toBeNull();
    expect(doc.continuous).toBe('none');
    expect(doc.pageInfo(2, 3)).toBe('Pages 3–4 of 4');
    expect(doc.pageInfo(3, 3)).toBe('Page 4 of 4');
  });
  it('has the library\'s scores either side, made when asked for', async () => {
    const before = await doc.previous(), after = await doc.next();
    expect(before?.title(0).title).toBe('Alpha');
    expect(after?.title(0).title).toBe('Nocturne');
    expect(await before!.previous()).toBeNull();
  });
  it('is its own replacement', async () => {
    expect(await doc.replacement(undefined, true)).toBe(doc);
  });
});

describe('a named excerpt', () => {
  const ctx = context({ scores: { a: mass() }, files: [file('a', 'Mass')], aspects });
  const doc = new ExcerptDocument(ctx, ctx.library[0], { last: 'p1' });
  it('has the excerpt\'s frames, titled with its name, and nothing adjacent', async () => {
    expect(doc.frames()).toHaveLength(2);
    expect(doc.title(0)).toEqual({ title: 'Mass', excerpt: 'Kyrie' });
    expect(doc.excerptAt(0)).toEqual({ last: 'p1' });
    expect(await doc.next()).toBeNull();
    expect(await doc.previous()).toBeNull();
  });
});

describe('a setlist', () => {
  const set = setlistOf('Evening', 'a', 'b', 'a');
  const ctx = context({ scores: {}, setlists: [set], files: [file('a', 'Aria'), file('b', 'Ballade')], aspects: [A4, A4] });
  const e = (k: number) => new EntryDocument(ctx, set.id, set.entries[k].id);
  const all = () => new ContinuousDocument(ctx, set.id);
  it('read by score, an entry has its frames, its place in the title, and what follows it', () => {
    const doc = e(1);
    expect(doc.frames()).toHaveLength(2);
    expect(doc.scoreAt(0)).toBe('b');
    expect(doc.title(0)).toEqual({ position: { n: 2, of: 3 }, title: 'Ballade' });
    expect(doc.afterText()).toBe('Next\nAria');
    expect(e(2).afterText()).toBe('End of the setlist');
    expect(doc.continuous).toBe('off');
  });
  it('read by score, has the entries before and after as documents', async () => {
    const before = await e(1).previous(), after = await e(1).next();
    expect(before?.title(0).position).toEqual({ n: 1, of: 3 });
    expect(after?.title(0).position).toEqual({ n: 3, of: 3 });
    expect(await e(0).previous()).toBeNull();
    expect(await e(2).next()).toBeNull();
  });
  it('read continuously, has every entry\'s frames end to end, and each frame\'s own score', () => {
    const doc = all();
    expect(doc.frames()).toHaveLength(6);
    expect([0, 1, 2, 3, 4, 5].map((i) => doc.scoreAt(i))).toEqual(['a', 'a', 'b', 'b', 'a', 'a']);
    expect(doc.title(2)).toEqual({ position: { n: 2, of: 3 }, title: 'Ballade' });
    expect(doc.afterText()).toBe('End of the setlist');
    expect(doc.continuous).toBe('on');
  });
  it('read continuously, counts only the first frame\'s entry in the page info', () => {
    const doc = all();
    expect(doc.pageInfo(0, 1)).toBe('Pages 1–2 of 2');
    expect(doc.pageInfo(1, 3)).toBe('Page 2 of 2');
    expect(doc.pageInfo(3, 4)).toBe('Page 2 of 2');
  });
  it('read continuously, edits the frames of one entry', () => {
    expect(all().editedFrames(3)).toMatchObject({ from: 2 });
    expect(all().editedFrames(3).frames).toHaveLength(2);
  });
});

/** Every kind of document, over the same scores. */
const kinds = (): [string, ReaderDocument][] => {
  const set = setlistOf('Evening', 'a', 'b', 'a');
  const ctx = context({ scores: { a: mass() }, setlists: [set], files: [file('a', 'Mass'), file('b', 'Other')], aspects });
  return [
    ['a score', new ScoreDocument(ctx, ctx.library[0])],
    ['an excerpt', new ExcerptDocument(ctx, ctx.library[0], { last: 'p1' })],
    ['an entry', new EntryDocument(ctx, set.id, set.entries[2].id)],
    ['a continuous setlist', new ContinuousDocument(ctx, set.id)],
  ];
};

describe('spot and find', () => {
  for (const [name, doc] of kinds()) {
    it(`give back every frame with a cut, in ${name}`, () => {
      doc.frames().forEach((_, i) => {
        const spot = doc.spot(i);
        expect(spot).toBeDefined();
        expect(doc.find(spot!)).toBe(i);
      });
    });
  }
  it('find each of two entries playing the same score at its own frame', () => {
    const set = setlistOf('Twice', 'a', 'a');
    const ctx = context({ scores: { a: mass() }, setlists: [set], aspects });
    const doc = new ContinuousDocument(ctx, set.id);
    expect(doc.find({ kind: 'setlist', id: set.id, entry: set.entries[1].id, cut: 'p2' })).toBe(4 + 2);
    expect(doc.find({ kind: 'setlist', id: set.id, entry: set.entries[0].id, cut: 'p2' })).toBe(2);
    expect(doc.find({ kind: 'setlist', id: set.id, entry: 'gone', cut: 'p2' })).toBeUndefined();
  });
  it('have no spot on a placeholder, and find nothing for a cut that is not there', () => {
    const ctx = context({ known: { a: { kind: 'none' } }, aspects });
    const doc = new ScoreDocument(ctx, file('a'));
    expect(doc.frames()).toHaveLength(1);
    expect(doc.spot(0)).toBeUndefined();
    expect(new ScoreDocument(context({ scores: { a: mass() } }), file('a')).find({ kind: 'excerpt', id: 'a', cut: 'nope' })).toBeUndefined();
  });
});

describe('adjacent entries after an edit', () => {
  it('lay out from the setlists as they are then, and are not kept', async () => {
    const set = setlistOf('Evening', 'a', 'a');
    const score = newScore('a', aspects);
    const ctx = context({ scores: { a: score }, setlists: [{ ...set, entries: [set.entries[0], { ...set.entries[1], first: 'p2' }] }], aspects });
    const doc = new EntryDocument(ctx, set.id, set.entries[0].id);
    expect((await doc.next())!.frames()).toHaveLength(2);
    // The next entry's excerpt moves when the cut it names is removed.
    const s = { score, ink: {} };
    ctx.live.editScore({ id: 'a', state: s }, score.cuts, remove(s, 'p2'));
    expect(ctx.live.all[0].entries[1].first).toBe('p3');
    expect((await doc.next())!.frames()).toHaveLength(1);
  });
});

describe('the mode', () => {
  const set = setContinuous(setlistOf('Evening', 'a', 'b'), true);
  it('is unavailable by score when an entry has no layout, and replacement then gives the entry\'s document', async () => {
    const ctx = context({ known: { b: { kind: 'none' } }, setlists: [set], files: [file('a'), file('b')], aspects: [A4] });
    const doc = new EntryDocument(ctx, set.id, set.entries[0].id);
    expect(doc.continuous).toBe('unavailable');
    const to = await doc.replacement(doc.spot(0), true);
    expect(to).toBeInstanceOf(EntryDocument);
    expect(to.continuous).toBe('unavailable');
  });
  it('is available with an entry that is gone', () => {
    const ctx = context({ known: { b: { kind: 'gone' } }, setlists: [set], aspects: [A4] });
    expect(new EntryDocument(ctx, set.id, set.entries[0].id).continuous).toBe('off');
  });
  it('is kept in the replacement: the same cut is found in the new document', async () => {
    const plain = setlistOf('Evening', 'a', 'b');
    const ctx = context({ setlists: [plain], files: [file('a'), file('b')], aspects: [A4, A4] });
    const entry = new EntryDocument(ctx, plain.entries[1].id ? plain.id : '', plain.entries[1].id);
    const spot = entry.spot(1)!;
    const on = await entry.replacement(spot, true);
    expect(on).toBeInstanceOf(ContinuousDocument);
    expect(ctx.live.get(plain.id)?.continuous).toBe(true);
    expect(on.find(spot)).toBe(2 + 1);
    const back = await on.replacement(spot, false);
    expect(back).toBeInstanceOf(EntryDocument);
    expect(back.find(spot)).toBe(1);
    expect(ctx.live.get(plain.id)?.continuous).toBeUndefined();
  });
});

describe('the title menu', () => {
  const go = () => ({ go: vi.fn() }) as never;

  it('lists a score as Whole score and its named excerpts, the one read marked', () => {
    const o = file('a'), score = setName(newScore('a', [A4, A4, A4]), { first: 'p1', last: 'p2' }, 'Verse');
    const ctx = context({ scores: { a: score }, files: [o] });
    const rows = new ExcerptDocument(ctx, o, { first: 'p1', last: 'p2' }).titleRows(go(), 0);
    expect(rows.map((r) => [r.label, r.current])).toEqual([['Whole score', false], ['Verse', true]]);
  });

  it('lists a setlist\'s entries, marking the one at the screen in a continuous document', () => {
    const a = file('a'), b = file('b'), s = setlistOf('Gig', 'a', 'b');
    const ctx = context({ scores: { a: newScore('a', [A4]), b: newScore('b', [A4]) }, files: [a, b], setlists: [s] });
    const doc = new ContinuousDocument(ctx, s.id);
    expect(doc.titleRows(go(), 1).map((r) => r.current)).toEqual([false, true]);
    expect(doc.titleHeading()).toBe('Gig');
  });
});

describe('an entry removed while read', () => {
  it('is replaced by the entry now at its place, else the last', async () => {
    const a = file('a'), b = file('b'), c = file('c'), s = setlistOf('Gig', 'a', 'b', 'c');
    const ctx = context({ files: [a, b, c], setlists: [s] });
    const doc = new EntryDocument(ctx, s.id, s.entries[1].id);
    ctx.live.change([{ ...s, entries: [s.entries[0], s.entries[2]] }]);
    doc.relay();
    expect(doc.frames()).toHaveLength(0);
    const to = await doc.replacement(undefined, false);
    expect((to as EntryDocument).entryId).toBe(s.entries[2].id);
    const last = new EntryDocument(ctx, s.id, s.entries[2].id);
    ctx.live.change([{ ...s, entries: [s.entries[0]] }]);
    last.relay();
    expect(((await last.replacement(undefined, false)) as EntryDocument).entryId).toBe(s.entries[0].id);
  });
});
