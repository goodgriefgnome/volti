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
    change: (next, openId) => { current = next; if (openId) opened.push(openId); },
    addedTo: (id) => added.push(id),
    deleted: (s) => { current = current.filter((x) => x.id !== s.id); },
    say: (t, action) => said.push([t, action]),
  };
  return { h, get setlists() { return current; }, said, opened, added };
}

describe('addToSetlistItems', () => {
  it('wires the quick-add item to the host, last-added store, and callback, or omits it with no active setlist', () => {
    expect(addToSetlistItems(host([]).h, {} as Element, 's1', 'Mass').map((i) => i.label)).toEqual(['Add to setlist…']);
    const a = newSetlist('Morning'), b = newSetlist('Evening');
    const t = host([a, b]), onAdded = vi.fn();
    const items = addToSetlistItems(t.h, {} as Element, 's1', 'Kyrie', b.id, { first: 'p0' }, onAdded);
    expect(items.map((i) => i.label)).toEqual(['Add to “Evening”', 'Add to setlist…']);
    items[0].run();
    expect(t.added).toEqual([b.id]);
    expect(t.opened).toEqual([b.id]);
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
    t.h.change([{ ...t.setlists[0], entries: [ea] }]);
    t.said[0][1]![1]();
    expect(t.setlists[0].entries).toEqual([ea, ec]);
  });

  it('offers Undo on the last entry in the library, and omits it when emptyLeaves closes the reader', () => {
    const s = addEntries(newSetlist('Solo'), [{ scoreId: 'a' }]);
    const lib = host([s]);
    expect(removeSetlistEntry(lib.h, s.id, s.entries[0].id, 'Aria')).toBe(true);
    expect(lib.said[0][1]?.[0]).toBe('Undo');
    const reader = host([s]);
    expect(removeSetlistEntry(reader.h, s.id, s.entries[0].id, 'Aria', true)).toBe(false);
    expect(reader.said).toEqual([]);
  });
});

describe('setlistMenuItems', () => {
  it('shows conditional items, archives in place, and opens a duplicate at the top', () => {
    const empty = newSetlist('Empty'), full = addEntries(newSetlist('Full'), [{ scoreId: 'a' }]);
    const t = host([empty, full]);
    expect(setlistMenuItems(t.h, empty, { exportPdf: () => {} }).map((i) => i.label)).toEqual(['Rename…', 'Duplicate', 'Archive']);
    expect(setlistMenuItems(t.h, full, { addScores: () => {}, exportPdf: () => {} }).map((i) => i.label)).toEqual([
      'Add scores…', 'Rename…', 'Duplicate', 'Export PDF…', 'Archive',
    ]);
    setlistMenuItems(t.h, full, { exportPdf: () => {} }).find((i) => i.label === 'Archive')!.run();
    expect(setlistMenuItems(t.h, t.setlists[1], { exportPdf: () => {} }).map((i) => i.label)).toEqual([
      'Rename…', 'Duplicate', 'Export PDF…', 'Unarchive', 'Delete…',
    ]);
    setlistMenuItems(t.h, full, { exportPdf: () => {} }).find((i) => i.label === 'Duplicate')!.run();
    expect(t.opened).toEqual([t.setlists[0].id]);
  });
});
