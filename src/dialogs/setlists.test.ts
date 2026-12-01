import { describe, expect, it, vi } from 'vitest';
import { addEntries, newSetlist, type Setlist } from '../setlists/model';
import { saveLastAddedTo } from '../setlists/store';
import { addToSetlistItems, removeSetlistEntry, setlistMenuItems, type SetlistHost } from './setlists';

vi.mock('../setlists/store', () => ({
  saveLastAddedTo: vi.fn().mockResolvedValue(undefined),
  deleteSetlist: vi.fn().mockResolvedValue(undefined),
}));

function host(initial: Setlist[]) {
  let current = initial;
  const said: [string, [string, () => void]?][] = [];
  const opened: string[] = [];
  const added: string[] = [];
  const h: SetlistHost = {
    setlists: () => current,
    change: (next) => { current = next; },
    openRow: (id) => opened.push(id),
    addedTo: (id) => added.push(id),
    deleted: (s) => { current = current.filter((x) => x.id !== s.id); },
    say: (t, action) => said.push([t, action]),
  };
  return { h, get setlists() { return current; }, said, opened, added };
}

describe('addToSetlistItems', () => {
  it('offers only Add to setlist… when there is no active setlist', () => {
    const archived = { ...newSetlist('Old'), archived: true };
    const { h } = host([archived]);
    const items = addToSetlistItems(h, {} as Element, 's1', 'Mass', archived.id);
    expect(items.map((i) => i.label)).toEqual(['Add to setlist…']);
  });

  it('adds the score or excerpt to the default setlist and notes it as last added to', () => {
    const a = newSetlist('Morning'), b = newSetlist('Evening');
    const t = host([a, b]);
    const onAdded = vi.fn();
    const items = addToSetlistItems(t.h, {} as Element, 's1', 'Kyrie', b.id, { first: 'p0', last: 'p1' }, onAdded);
    expect(items.map((i) => i.label)).toEqual(['Add to “Evening”', 'Add to setlist…']);
    items[0].run();
    expect(t.setlists[1].entries).toMatchObject([{ scoreId: 's1', first: 'p0', last: 'p1' }]);
    expect(t.added).toEqual([b.id]);
    expect(saveLastAddedTo).toHaveBeenCalledWith(b.id);
    expect(t.said[0][0]).toBe('Added “Kyrie” to “Evening”.');
    expect(onAdded).toHaveBeenCalledOnce();
  });
});

describe('removeSetlistEntry', () => {
  it('removes the entry and puts it back in place on Undo, clamped if others went too', () => {
    const s = addEntries(newSetlist('Gig'), [{ scoreId: 'a' }, { scoreId: 'b' }, { scoreId: 'c' }]);
    const [ea, eb, ec] = s.entries;
    const t = host([s]);
    expect(removeSetlistEntry(t.h, s.id, ec.id, 'Coda')).toBe(true);
    expect(t.setlists[0].entries).toEqual([ea, eb]);
    // Another entry is removed before Undo is tapped: Undo clamps to the end.
    t.h.change([{ ...t.setlists[0], entries: [ea] }]);
    const [, undo] = t.said[0];
    undo![1]();
    expect(t.setlists[0].entries).toEqual([ea, ec]);
  });

  it('tells the reader when the last entry is removed, without offering Undo on a closing screen', () => {
    const s = addEntries(newSetlist('Solo'), [{ scoreId: 'a' }]);
    const t = host([s]);
    expect(removeSetlistEntry(t.h, s.id, s.entries[0].id, 'Aria', true)).toBe(false);
    expect(t.setlists[0].entries).toEqual([]);
    expect(t.said).toEqual([]);
  });

  it('still offers Undo in the library when the last entry is removed', () => {
    const s = addEntries(newSetlist('Solo'), [{ scoreId: 'a' }]);
    const t = host([s]);
    expect(removeSetlistEntry(t.h, s.id, s.entries[0].id, 'Aria')).toBe(true);
    expect(t.said[0][1]?.[0]).toBe('Undo');
    t.said[0][1]![1]();
    expect(t.setlists[0].entries).toHaveLength(1);
  });
});

describe('setlistMenuItems', () => {
  it('includes Add scores and Export PDF only when applicable, and Delete only when archived', () => {
    const empty = newSetlist('Empty');
    const full = addEntries(newSetlist('Full'), [{ scoreId: 'a' }]);
    const t = host([empty, full]);
    expect(setlistMenuItems(t.h, empty, { exportPdf: () => {} }).map((i) => i.label)).toEqual([
      'Rename…', 'Duplicate', 'Archive',
    ]);
    expect(setlistMenuItems(t.h, full, { addScores: () => {}, exportPdf: () => {} }).map((i) => i.label)).toEqual([
      'Add scores…', 'Rename…', 'Duplicate', 'Export PDF…', 'Archive',
    ]);
    // Archive it, then check the archived menu's items.
    setlistMenuItems(t.h, full, { exportPdf: () => {} }).find((i) => i.label === 'Archive')!.run();
    expect(t.setlists[1].archived).toBe(true);
    expect(setlistMenuItems(t.h, t.setlists[1], { exportPdf: () => {} }).map((i) => i.label)).toEqual([
      'Rename…', 'Duplicate', 'Export PDF…', 'Unarchive', 'Delete…',
    ]);
  });

  it('duplicates a setlist to the top and opens its row', () => {
    const full = addEntries(newSetlist('Spring'), [{ scoreId: 'a', excerpt: { first: 'p1' } }]);
    const t = host([full]);
    setlistMenuItems(t.h, full, { exportPdf: () => {} }).find((i) => i.label === 'Duplicate')!.run();
    expect(t.setlists).toHaveLength(2);
    expect(t.setlists[0].title).toBe('Spring (copy)');
    expect(t.setlists[0].entries[0]).toMatchObject({ scoreId: 'a', first: 'p1' });
    expect(t.opened).toEqual([t.setlists[0].id]);
    expect(t.said[0][0]).toBe('Made “Spring (copy)”.');
  });
});
