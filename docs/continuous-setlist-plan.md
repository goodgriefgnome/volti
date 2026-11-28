# Continuous setlists: plan

How to get to what `continuous-setlist-spec.md` describes. Read the spec first, and
`page-turning-spec.md` for the words it uses; where this plan and the spec disagree, the spec wins.
Each stage is one commit, or a few, and every commit leaves `npm test` and `npm run build` passing.
Before each push, also try the stage in the running app (`npm run dev`) with the checks it lists.
Commit and push each stage before starting the next.

The tests run in Node, without a DOM. Logic worth testing goes in pure functions
(`setlists/model.ts`, the new `reader/_run.ts`, `reader/_landing.ts`, `render/strip.ts`), and the
tests call those. Find methods by name; line numbers drift.

Code style: match what is there. Each new module starts with a comment saying what belongs in it.
Comments say what something is or why, in the same tone as the code around them.

## How it fits together

- The reader's **items** stay one per setlist entry (`Reading.items`). What changes is the
  **strip** the `Pager` turns along: by score, the current item's frames, as now; continuous, every
  item's frames end to end. A **run** (`reader/_run.ts`) maps a frame on that strip to its item and
  its frame within the item, and back.
- `Pager.frame` stays the first frame of the screen, now an index on the strip. `Pager.k` stays the
  **current entry**: by score the item read, continuous the item of the screen's first frame.
- Each `FrameSlot` says which item it is from (`k`) and which of that item's frames it is
  (`index`, as now). By score every slot has the same `k`.
- The tools and the cut editor see one score at a time through `ReaderView`, as now. That score is
  the **working item**'s: by score always the current entry; continuous, the item of the slot a
  pointer last went down on. So every frame on the screen can be written on and cut, in its own
  score, without the tools learning about more than one score.

## Stage 1: the mode on the setlist

`src/setlists/model.ts`:

```ts
/** A list of excerpts: read by score, each starting on a screen of its own, or (`continuous`) as one long score. */
export interface Setlist {
  id: string;
  title: string;
  archived: boolean;
  /** Read as one long score: every entry's frames on one strip. Missing: read by score. */
  continuous?: true;
  entries: Entry[];
}

/** The setlist read continuously (`on`) or by score: `continuous` set to true, or taken away. */
export function setContinuous(s: Setlist, on: boolean): Setlist;
```

`setContinuous` never writes `continuous: false`: off is the field missing. `newSetlist` doesn't
set it. `duplicate` keeps it (it spreads nothing today: add it explicitly).

`STORAGE.md`, `setlists` and `setlist:<id>`: the interface gets `continuous?: true`, and a sentence
under it: "`continuous` (only ever `true`): read as one long score; without it, by score."

Tests (`setlists/model.test.ts`):

- `setContinuous(s, true)` has `continuous: true`; `setContinuous` of that with `false` has no
  `continuous` key at all (`'continuous' in x` is false); the rest of the setlist is unchanged.
- `duplicate` of a continuous setlist is continuous; of one without the field has none.
- `newSetlist` has no `continuous` key.

Check in the app: nothing changes.

## Stage 2: the run

A new pure module, `src/reader/_run.ts`:

```ts
// Where each item's frames lie on a strip made of several items' frames end to end (a continuous
// setlist's): from a frame on the strip to its item and the item's own frame, and back. Pure.

/** Each item's first frame on the strip, and its number of frames; items in order. */
export interface Run { starts: number[]; counts: number[] }

/** The run of items with these numbers of frames. */
export function runOf(counts: readonly number[]): Run;
/** The strip's number of frames. */
export function runLength(r: Run): number;
/** Frame `i` of the strip: its item `k` and its frame `f` within the item. `i` past either end is clamped. */
export function locate(r: Run, i: number): { k: number; f: number };
/** Frame `f` of item `k` on the strip. */
export function stripIndex(r: Run, k: number, f: number): number;
```

Every item has at least one frame on a continuous strip (a placeholder when it can't be shown:
stage 4), so `counts` are all ≥ 1; `runOf` doesn't need to handle 0, but `locate` must not loop
forever if one is 0 (skip it).

Tests (`reader/_run.test.ts`): `runOf([3, 1, 2])` has starts `[0, 3, 4]`; `locate` of 0, 2, 3, 4, 5
gives (0,0), (0,2), (1,0), (2,0), (2,1); `locate` of -1 and 6 clamp to (0,0) and (2,1);
`stripIndex(r, 2, 1)` is 5; `locate(stripIndex(r, k, f))` round-trips for every frame.

## Stage 3: slots know their item

No change in behaviour; this makes room for screens holding frames of several scores.

- `FrameSlot` (`reader/_slots.ts`) gets `k: number`: the item the frame is from. `index` stays the
  frame's index within that item. `placeSlots` takes `k` per frame: change its signature to

  ```ts
  /** Slots for `frames`, the i-th being frame `at[i].f` of item `at[i].k`, placed at `rects`; the last is a part when `part`. */
  export function placeSlots(frames: Frame[], at: readonly { k: number; f: number }[], rects: readonly ScreenBox[], part = false): FrameSlot[];
  ```

- `Screen` (`reader/_screen.ts`) keeps its page canvases by score as well as page:
  `pages: Map<string, Map<number, HTMLCanvasElement>>` keyed by score id. `draw`, `drawInk`,
  `sharpen` and `drawSlot`'s caller pick the slot's score: add to `ScreenHost`

  ```ts
  /** Item k's score, once open. */
  scoreOf(k: number): OpenScore | undefined;
  ```

  and use `host.scoreOf(slot.k)` wherever a slot is drawn (`draw`, `drawInk`, `reframe`,
  `redraw`, the loop in `sharpen`). `current()` stays for what is about the current entry.
- `Screen.show` passes `{ k: host.k(), f: frame + i }` for each slot for now (add `k(): number`
  to `ScreenHost`).

Tests: `_slots.test.ts` if it builds slots: update it for the new signature.

Check in the app: a score, an excerpt and a setlist read, write and cut as before.

## Stage 4: reading a continuous setlist

Turning, landing and showing over the whole setlist. Writing and cutting work on the current
entry's frames only in this stage; the next makes them work on every frame.

### The Pager

`reader/_pager.ts`:

- `PagerHost` gets `continuous(): boolean`: reading a setlist whose setlist has `continuous`.
- New state: `run: Run | null` (null by score) and `itemFrames: Frame[][]` (each item's frames).
- `framesFor(k)` stays: item k's frames from its open score. Add

  ```ts
  /** Item k's frames: from its open score; else from its saved record and known aspects; else one placeholder frame. */
  private async knownFrames(k: number): Promise<Frame[]>;
  ```

  Not open: `loadSavedScore(scoreId)` (`scores/store.ts`) and `knownAspects(scoreId)`
  (`originals/read/original.ts`); with both, `pack(reading.playedCuts(k, score.cuts), aspects)`.
  Otherwise, or when packing gives no frames, `[placeholder()]`, where

  ```ts
  /** A frame standing for an item that can't be shown, or isn't known yet: one A4 page, nothing on it. */
  export const placeholder = (): Frame => ({ items: [], fill: 0, aspect: A4 });
  ```

  goes in `scores/frames.ts`. A missing item (`it.missing`, `it.needsAccess`) is a placeholder too.
- `lay()`: continuous, fills `itemFrames` with `knownFrames` for every item, sets
  `run = runOf(itemFrames.map((f) => f.length))` and `list = itemFrames.flat()`. By score, as now.
  Call it from `goTo` (continuous: once, the first time, and again from `relisted`, `replay`,
  `relayout` and when a score finishes opening, below), so `list` is always the strip.
- `get k()`: continuous, `locate(run, first).k`; by score, `index` as now. Keep `index` for by
  score.
- `goTo(k, at, turned)`: continuous, `ensure(k, true)` as now, then `lay()`, then
  `first = stripIndex(run, k, f)` where f is the item's frame as now (`'first'` 0, `'last'` its last,
  a cut its frame), then `land()`. `'last'` is only used by turning by score; continuous never
  turns to an item.
- `turn(dir)`: continuous, the place is `{ k: 0, items: 1, screen, screens }`, so `turnFrom` with
  kind `'setlist'` turns along the list and gives `'none'` at the ends.
- `saveSpot`: continuous, the entry is `items[this.k]` and the cut is the first frame's first cut
  (a placeholder has none: save nothing).
- `relayout(s, focus)`: continuous, `afterEdit` works on the edited item's frames: take the
  working item (stage 5; here the current entry) `w`, its frames before and after, and the screen's
  first and last frames converted with `locate` into that item (clamped to it). Convert the answer's
  frame back with `stripIndex` after `lay()`, then `land()`.
- `keepNear`: continuous, keep the scores of every item with a frame on the current screen or the
  screens before and after it, and of `k - 1` and `k + 1`. Change `OpenScores.keepNear(k)` to
  `keepNear(ks: readonly number[])`: keep those items' scores, open ahead the ones of `ks` not open.
  By score, pass `[k, k + 1]` as now (it keeps `k - 1` too: pass `[k - 1, k, k + 1]` and keep
  opening ahead only `k + 1`; read the method and keep its behaviour).
- When a score opened ahead finishes opening, its frames may differ from what `knownFrames` guessed:
  have `OpenScores` take an `opened(scoreId)` callback, and the Pager, continuous, `lay()`s again,
  keeps the first frame's item and frame (converted through the old run, then the new), and shows
  with `place: 'keep'` when the list changed.

### The Screen

`reader/_screen.ts`, `show()`:

- The frames on the screen are `host.frames()` (the strip) at `sc.whole` and `sc.part`. For each,
  `host.locate(i)` (new on `ScreenHost`; by score `{ k: host.k(), f: i }`) gives its item.
- Before drawing, continuous: `await host.ensure(k)` (new: `scores.ensure(k, true)`) for each item
  on the screen, so a password is asked for when its score comes on the screen.
- Each page is drawn from its slot's score: `widths` becomes per score. Group the frames on the
  screen by score id and run the existing drawing per group; the `Promise.all` over first draws
  covers every group.
- A placeholder frame (no items) becomes a box from `blankBox(undefined, { title, why })` placed at
  its rect, like `showUnread` does for a whole screen, `why` from its item as `show` works it out
  now (`needsAccess` → `'access'`, else `'missing'`); an item not known yet gets an empty
  `el('div', 'page blank')`. Not a slot: tools never see it.
- The empty stretch after the last frame: continuous, only on the setlist's last screen, and
  `blankBox(undefined)` ("End of the setlist"). `host.nextTitle()` isn't used continuous.
- The page info counts in the current entry: of the whole frames on the screen, those of item
  `host.k()`, by their `f`: "Page f+1 of n" or "Pages a–b of n", n being the item's frames.
- `showed(first, info)`: `first` is the first slot's first cut, as now.
- `predraw`: the neighbours' frames are on the strip too; draw each from its item's score (skip
  items not open). The "next score's first screen" step is only by score.

`reader.ts`: wire `continuous`, `scoreOf`, `locate`, `ensure`, `k` into the hosts.
`showTitle` and `showCard` already use `pager.k`: with `k` derived they follow the current entry.

Tests:

- `render/strip.test.ts`: a strip of 3 + 1 + 2 A4 frames laid as one (6 frames) gives every frame
  the fitted size a 6-frame item gives; nothing new to test in `layStrip` itself.
- `reader/_landing.test.ts`: if you add a pure helper for converting `afterEdit`'s inputs and answer
  through a run, test it: an edit in item 1 whose answer is its frame 0 lands on strip index
  `starts[1]`.

Check in the app: make a setlist of three short scores, set `continuous: true` on it by hand (in the
browser's devtools, the kv record `setlist:<id>`) and reload. Pages flow from score to score with
no Next box; the title and score card change when the next score's page leads the screen; Advance
Page and Screen both turn along the whole setlist; back undoes forward across a score's boundary;
the last screen says "End of the setlist"; resuming opens where you were; the title menu goes to
an entry's first page. A setlist without the field reads as before.

## Stage 5: writing and cutting every frame

- `Pager` gets `work: number` (an item) and `setWork(k: number)`. By score it is always `k`.
  Continuous, it starts as `k`, follows `k` on every turn and landing, and `setWork` changes it.
- What the tools see becomes the working item's: in `reader.ts`, `current`, `state`, `aspects`,
  `draw` and `drawProgressive` read `pager.working` (the working item's `OpenScore`), and
  `view.frames()` returns `pager.itemFrames[pager.work]` (by score, `pager.frames` as now). Keep
  `pager.current` for the title and the page info.
- `ReaderView.slots()`: continuous, the working item's slots only (`slot.k === work`), so every
  tool that walks the slots or maps `slot.index` into `frames()` stays within one score. Read each
  use of `slots()` in `_tools/` and `_cuts/` to confirm none needs slots of other items.
- Where a pointer goes down (`Input`, `reader/_input.ts`, and the hand's tap, `_tools/_hand.ts`),
  find the slot under it among **all** the screen's slots (`screen.slots`), and if its `k` isn't
  the working item, `setWork(slot.k)` first. Add `work(k: number)` to the input's host. Do this
  before the tool sees the event, so the stroke, the tap on a tab or the selection is in that
  score from the start.
- Changing the working item deselects (`desk.deselect()`), as turning does.
- The cut editor decorates every slot: `CutEditor.decorate(slots, frames, dragging)` becomes
  `decorate(slots, framesOf: (k: number) => Frame[], dragging)`, using `framesOf(slot.k)` where it
  uses `frames` (`frames[slot.index]`, `roomBefore(frames, slot.index)`). Callers pass
  `(k) => pager.itemFrames[k]` (by score, `() => pager.frames`).
- `Changes.commit`, `showSweep`, `endSweep`: use the working item (`pager.working`, `pager.work`)
  in place of `pager.current` and `pager.k`. Undo's `k` is the working item; `restore` goes back to
  it with `setWork(e.k)` and, continuous, shows its frame holding `focus` through `goTo`.
- `Pager.relayout` uses `work` as stage 4 described.

Tests: `_landing.test.ts` for any helper added; the existing tool tests must still pass.

Check in the app (continuous setlist): write with the pen on the second score's first page while
the first score's last page leads the screen; it goes in the second score (open that score alone:
the mark is there). Erase it; undo; redo. Turn on Cuts: both scores' frames have tabs; split a cut
in the second score; the screen stays where it was. Select a marking in one score, then tap the
other: the selection goes.

## Stage 6: the button

- `reader/_toolbar.ts`: a new icon button `continuous`, after `advance` in the tools group, class
  `continuous-button`, an icon alone. The icon: two pages end to end with a line joining them, in
  the style of `PAGES`:

  ```ts
  /** Two pages end to end, joined: the setlist read as one score. */
  const JOINED = 'M2 6h9v12H2zM13 6h9v12h-9zM11 12h2';
  ```

  Label and tooltip "Play as one score". `ToolbarActions` gets `continuous(): void`; `ToolbarView`
  gets `continuous?: boolean` (undefined: not a setlist, button hidden). `sync` sets
  `aria-pressed` and `hidden`. Style its pressed state as other pressed toolbar buttons are
  (`STYLES.md`; look at how a tool's active button is shown and use the same tokens).
- `reader.ts`, the action: remember the first frame's item and frame (`locate`), change the
  setlist with `setContinuous` through `Reading` (add `setMode(on: boolean)` beside `play`, which
  replaces the setlist with `withSetlist`), save as the title menu's Rename does (`change` in
  `_toolbar-menus.ts`: find what it calls and use the same), lay the strip again, land on the
  remembered frame (by score: `goTo(item, its cut)`; continuous: `stripIndex`), `syncBar()`, and
  show. Not an undo step: don't record it in `Changes`.
- `syncBar` passes `continuous: reading.setlistId ? !!reading.setlist?.continuous : undefined`.
- Pages kept offline (`offline/pages.ts`): the widths for an entry of a continuous setlist come
  from a strip as long as the setlist. Add an optional `count` to `layStrip`, `stripPageWidths`
  and `offlinePageWidths` (`render/strip.ts`, `render/screen.ts`), the cap on a frame's share,
  default `aspects.length`. In `make`, first pack every entry's frames (as now), then for each
  live setlist and each of its entries compute the widths with `count` = the setlist's total
  frames when it is continuous, else the entry's own. An entry in several setlists collects the
  widths of each. The setlist changing (its mode included) already reruns the job: confirm it.

Tests: `render/strip.test.ts`: `layStrip` of two A4 frames with `count` 6 gives each the size
a 6-frame strip gives; without `count`, as now. If `make`'s widths logic is pulled into a pure
function, test that a continuous setlist's two-frame entry gets the widths of the whole setlist's
strip.

Check in the app: the button shows only in a setlist's reader, beside Page; tapping it switches
the mode and the reader stays on the page it showed; reload: the mode is kept; Duplicate keeps it;
a score read on its own has no button.

## Stage 7: the docs and the checks

- `ARCHITECTURE.md`, Words: add **continuous** ("A setlist read as one long score: every entry's
  frames on one strip; otherwise by score.") and **current entry** ("The entry of the screen's
  first frame."), and extend **strip**: "a continuous setlist's strip is all its entries'."
  Mention `reader/_run.ts` where the reader's parts are listed.
- `TODO.manual.md`: a group "Continuous setlists" with the checks of stages 4 to 6, phrased for
  the tablet (both orientations; a score needing a password in the middle of a continuous
  setlist: asked for when its page comes on the screen; a missing score shows its box as one page
  and turns pass it).

## Manual checks, all together

1. A setlist reads by score exactly as before; its button is off.
2. Turn it on: pages run from score to score with no Next box; title, score card and page info
   follow the score whose page leads the screen.
3. Advance Page and Screen both turn along the whole setlist, and back undoes forward across a
   boundary; the last screen says "End of the setlist".
4. Write, erase, select and cut on a page of the next score while it shares the screen: the change
   is in that score; undo and redo work across both.
5. Rotate, and change the smallest scale: the reader stays on the page it showed.
6. Close and reopen: it resumes where it was, in continuous mode. Duplicate the setlist: the copy
   is continuous.
7. A missing score, and one whose folder needs access, each show as one page with their box.
8. Pages kept offline: with the folder unreachable, a continuous setlist's pages all show.

Nothing stored is dropped: setlists without `continuous` read as before.
