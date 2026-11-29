// Where each item's frames lie on a strip made of several items' frames end to end (a continuous
// setlist's): from a frame on the strip to its item and the item's own frame, and back. Pure.

/** Each item's first frame on the strip, and its number of frames; items in order. */
export interface Run { starts: number[]; counts: number[] }

/** The run of items with these numbers of frames. */
export function runOf(counts: readonly number[]): Run {
  const starts: number[] = [];
  let at = 0;
  for (const c of counts) { starts.push(at); at += c; }
  return { starts, counts: [...counts] };
}

/** The strip's number of frames. */
export function runLength(r: Run): number {
  const n = r.counts.length;
  return n ? r.starts[n - 1] + r.counts[n - 1] : 0;
}

/** Frame `i` of the strip: its item `k` and its frame `f` within the item. `i` past either end is clamped. */
export function locate(r: Run, i: number): { k: number; f: number } {
  const n = runLength(r);
  const at = Math.max(0, Math.min(i, n - 1));
  // The last item with frames that starts at or before `at` (an item with none is skipped).
  for (let k = r.counts.length - 1; k >= 0; k--) {
    if (r.counts[k] > 0 && r.starts[k] <= at) return { k, f: at - r.starts[k] };
  }
  return { k: 0, f: 0 };
}

/** Frame `f` of item `k` on the strip. */
export function stripIndex(r: Run, k: number, f: number): number {
  return (r.starts[k] ?? 0) + f;
}
