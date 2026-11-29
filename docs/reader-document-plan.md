# The reader document: plan

How to get from the reader as it is to what `reader-document-spec.md` describes. Where this plan
and the spec disagree, the spec wins: stop and say so rather than following the plan.

Read the spec first, then `ARCHITECTURE.md` ("Layers", "The two screens") and
`continuous-setlist-spec.md`. The stages are in order. Each stage is one commit, or a few, and every
commit leaves `npm test` and `npm run build` passing. Run both before each push.

Data: no stored record changes shape, and nothing is migrated. One thing is lost. A `last-read`
saved for a score that was read but never edited names a random cut id that no longer exists once
fresh ids come from pages (stage 1), so that one score opens at its start once. Nothing else is
dropped.

## Stage 1: a fresh score's cut ids come from its pages

`scores/model.ts`:

- In `newScore`, give each cut the id `p${page}` (`p0`, `p1`, …) in place of `_newCutId()`.
  `_newCutId` stays, for cuts made by edits (`scores/edits.ts`).
- Change the comment on `newScore` to say that a fresh score's ids come from its pages, so it is
  the same every time it is made, and that ids need to be unique only within a score.

Tests (`scores/model.test.ts`, or the file that tests `newScore`):

- `newScore('x', [1.4, 1.4, 0.7])` gives the cut ids `p0`, `p1` and `p2`, with pages 0 to 2, whole.
- Two calls give equal scores (`toEqual`).
- A cut that `scores/edits.ts` splits off a fresh score's cut gets an id that isn't `p` and a
  number (check it isn't any of the fresh ids).

Check that no test relies on fresh ids being UUIDs. Search for `randomUUID` in tests.

## Stage 2: opening a score is one function

`reader/_open-scores.ts`:

- Add `export async function openScore(id: string, original: SourceFile | undefined, ask: boolean, askAccess = false): Promise<OpenScore>`.
  It does what is written three times now: `openPages`, then `loadScore(id, aspects)`, closing the
  pages when `loadScore` throws, and returns the `OpenScore`.
- `OpenScores.open` calls it. Keep its check of `this.closed` and the "opened by another meanwhile"
  case: call `openScore` only when the score isn't already in `scores`. Otherwise call
  `openPages` as now.
- `openReader` (`reader/reader.ts:65-68`) and `Pager.turnToScore` (`reader/_pager.ts:376-384`)
  call `openScore`.

No new tests. `npm test` covers the callers' pure parts, and the manual check covers the rest.

## Stage 3: turning past a score's end goes straight to the next

- `reader/_turning.ts`: delete `Offer` and `offerScore`. `turnFrom` stays as it is.
- `reader/_pager.ts`: delete `OFFER_MS`, the `offered` field and `offerScore`. In `turn`, a
  `{ to: 'score', dir }` turn finds the library's next score (`dir` 1) or previous one (-1), as
  `offerScore` does. When there is none it says "This is the last score." or "This is the first
  score.". Otherwise it calls `turnToScore(o, dir)` at once.
- `reader/_turning.test.ts`: delete the tests of `offerScore`.
- `TODO.manual.md`: change any check that mentions "Tap again".

## Stage 4: `Strip` becomes `StripLayout`

`render/strip.ts`: rename the type `Strip` to `StripLayout`, and change every use
(`reader/_pager.ts`, `reader/_screen.ts`, tests). The functions keep their names. Their comments
say "strip layout" where they mean the laid-out frames. Change `ARCHITECTURE.md`'s **strip** row to
name `StripLayout`. Its word "strip" now means the frames end to end, and "strip layout" is the
frames laid out on a stage, each at its fitted size.

## Stage 5: one layout of a setlist's frames, for the reader and the offline job

A new pure module, `setlists/layout.ts`. Start it with a comment saying what belongs in it:
"Laying out what each entry of a setlist plays as frames, and whether the setlist can be read
continuously. Pure: the reader and the offline job give it what is loaded." It may import from
`scores/` (layer 2), which `setlists/` (layer 3) may.

```ts
/** What is known of a score, to lay out what entries play of it. */
export type Known =
  /** Its cuts (open, or saved, or fresh from its page shapes) and its pages' shapes. */
  | { kind: 'cuts'; cuts: readonly Cut[]; aspects: Aspects }
  /** Its file is gone and its shapes aren't known: one frame saying so. */
  | { kind: 'gone' }
  /** Its shapes have never been measured, but its file may be read later: no layout. */
  | { kind: 'none' };

/** The frames entry `e` plays: its excerpt's cuts packed; one placeholder for 'gone' and 'none'. */
export function entryFrames(e: Entry, known: Known): Frame[];

/** Whether the setlist can be read continuously: none of its entries' scores is 'none'. */
export function canBeContinuous(s: Setlist, known: (scoreId: string) => Known): boolean;

/** Whether the setlist is read continuously now: set so, and it can be. */
export const readContinuously = (s: Setlist, known: (scoreId: string) => Known) => !!s.continuous && canBeContinuous(s, known);
```

It also gets `knownFrom(saved: Score | undefined, aspects: Aspects | undefined, fileThere: boolean): Known`.
That is `cuts` from `saved` when there is a saved score with aspects. Otherwise it is `cuts` from
`newScore(id, aspects).cuts` when only the aspects are known (a fresh layout, as stage 1 makes
stable). Otherwise it is `gone` when the file isn't there, and `none` when it is.

Use it in two places:

- `offline/pages.ts`, `make`. Build the `Known` of each score from what the loop at
  `pages.ts:86-98` loads, using `knownFrom`. Replace `pack(excerptCuts(l.cuts, e), l.aspects)`
  (`pages.ts:103`) with `entryFrames`. Pass `readContinuously(s, known)` to `setlistPageWidths`
  in place of `!!s.continuous`. In `render/screen.ts`, `setlistPageWidths`'s
  `Math.max(1, f.length)` stays, as `entryFrames` never gives an empty list for an entry.
- `reader/_pager.ts`. `loadKnown` loads, for each score not open, its saved score and its
  aspects, and whether its file is there (`it.original`). It keeps a `Known` per score from
  `knownFrom`. `knownFrames` becomes `entryFrames(entry, known)`, with an open score's state used
  as `cuts`. A continuous setlist is laid out only when `readContinuously` says so. Otherwise it is
  read by score, and the toolbar's button shows unavailable (stage 10 makes that its own state).
  Until then, keep it hidden when the setlist can't be continuous.

Tests:

- `setlists/layout.test.ts`:
  - `entryFrames` packs only the excerpt's cuts.
  - It gives one placeholder for `gone` and for `none`.
  - `knownFrom` gives fresh cuts `p0`… when only the aspects are known, `gone` with no file, and
    `none` with a file.
  - `canBeContinuous` is false with one `none` entry and true with a `gone` one.
- `offline/` or `render/screen.test.ts`. This is the test the spec asks for. For a continuous
  setlist of three entries, the strip layout of every entry's frames together (`layStrip`), and
  each screen in its list (`screenStarts`, `stripScreen`), the widths `pageWidths` gives for that
  screen's frames (as `Screen.show` asks for them) are among the widths `setlistPageWidths(...,
  true, ...)` gives for those pages. Do the same by score, with each entry's own layout.

## Stage 6: the setlists and saving move to `setlists/`

### `setlists/live.ts` (new)

Header comment: "The setlists while the reader is open: held in memory, changed by the reader's
edits and menus, and written with the scores they agree with."

```ts
/** An edit that can be taken back: `undo` puts back what it changed and gives what redoes it. */
export interface Undo { undo(): Redo }
export interface Redo { redo(): Undo }

/** Something to save with the setlists: a score's state, read when the write happens. */
export interface Saved { readonly id: string; readonly state: State }

export class LiveSetlists {
  constructor(setlists: readonly Setlist[], failed: (e: unknown) => void);
  get all(): readonly Setlist[];
  get(id: string): Setlist | undefined;
  /**
   * A score's cuts changed from `before` to `s.score.cuts`: its named excerpts and every setlist's
   * entries of it follow; `grow`, the excerpt read, takes pages inserted at its edges. Sets
   * `score.state` to the result, saves it with the setlists, and returns what takes it back.
   */
  editScore(score: { id: string; state: State }, before: readonly Cut[], s: State, grow?: Excerpt): Undo;
  /** A change to setlists (a menu's): replaces them, saved soon; returns what takes it back. */
  change(next: readonly Setlist[]): Undo;
  /** A score's state changed without moving its cuts (ink, named excerpts): save it soon. */
  saveScore(score: Saved): void;
  /** As Saver's flush and stop. */
  flush(): Promise<void>;
  stop(): void;
}
```

- `editScore` does what `Reading.edited` (`reader/_reading.ts:67-74`) and `Changes.setState` do
  now: `followExcerpts` on the score's named excerpts, then `followScore` on all the setlists. Its
  `Undo` keeps the score's state before and the setlists before. `undo()` puts both back exactly
  (and saves them), and returns a `Redo` that puts back the states after.
- Move `reader/_saver.ts` to `setlists/_saver.ts`, with its test. It works on `Saved` in place of
  `OpenScore`, so it no longer imports from `reader/`. `LiveSetlists` holds one.
- Check the layer test: `setlists/` may import `scores/` but not `reader/`.

### The reader uses it

- `reader/reader.ts`: make one `LiveSetlists` from the setlists loaded in `openReader`, and pass it
  to the parts that took `setlists` or `saver`.
- `reader/_reading.ts`: `Reading` loses `setlists`, `edited`, `snapshot` and `restore`. Its
  `setlist` getter reads `live.get(id)`. `play`, `setMode` and `addTo` call `live.change(...)` and
  return its `Undo`. `ReadingKind` and the excerpt read stay here until stage 9. A named excerpt
  read follows an edit through a new `Reading.followEdit(before, after)`, which `Changes` calls.
- `reader/_changes.ts`: the `Undo` interface there becomes `{ step: Undo; spot?: LastRead }`.
  For now, keep `k` and `focus` beside it, until stage 8 replaces them with `spot`. `commit` calls
  `live.editScore`. `undo` calls `step.undo()` and keeps the `Redo`. `redo` calls `redo()` and
  keeps the `Undo`. `History<U>` stays generic; its entries are these.
- `reader/_title-menu.ts` and `reader/_toolbar-menus.ts`: every `reading.setlists = …` followed by
  `h.saver.soon()` becomes `live.change(…)`. Every `h.saver.soon(cur)` becomes
  `live.saveScore(cur)`.

Tests:

- `setlists/live.test.ts`, with the kv store's test stand-in, as `_saver.test.ts` uses:
  - `editScore` moves a setlist's entry's ends when the cut they name is removed.
  - It moves the score's named excerpts.
  - `undo()` gives back the exact setlists and state before.
  - `redo()` gives back the states after.
  - The score and the setlists are written in one `setMany`.
- Move `_reading.test.ts`'s tests of `edited` to `live.test.ts`.

## Stage 7: the reader document

Add the interface and its implementations, unit tested, without wiring them in yet.

### `reader/_document.ts` (new)

Header comment: "What the reader reads, as one strip of frames, and everything about it the rest
of the reader asks: by frame index. reader-document-spec.md says what each answer is."

```ts
export type Continuous = 'none' | 'off' | 'on' | 'unavailable';
export interface TitleParts { position?: { n: number; of: number }; excerpt?: string; title: string }

export interface ReaderDocument {
  frames(): readonly Frame[];
  scoreAt(i: number): string;
  editedFrames(i: number): { from: number; frames: readonly Frame[] };
  /** The excerpt frame i plays, which an edit there grows at its edges; undefined for a whole score read on its own. */
  excerptAt(i: number): Excerpt | undefined;
  title(i: number): TitleParts;
  pageInfo(first: number, last: number): string;
  afterText(): string | null;
  /** Undefined on a frame with no cut (a placeholder). */
  spot(i: number): LastRead | undefined;
  find(spot: LastRead): number | undefined;
  previous(): Promise<ReaderDocument | null>;
  next(): Promise<ReaderDocument | null>;
  readonly continuous: Continuous;
  replacement(spot: LastRead | undefined, continuous: boolean): Promise<ReaderDocument>;
  /** Lay its frames out again from the scores and setlists as they are now: after an edit. */
  relay(): void;
  titleRows(h: DocumentHost): TitleRow[];
  moreItems(anchor: HTMLElement, h: DocumentHost): Promise<MenuItem[]>;
  exportParts(): { title: string; parts: ExportPart[]; missing: string[] };
}

/** What a document's menus may ask the reader to do. */
export interface DocumentHost {
  /** Read `doc` instead, landing on `spot` (its first frame when none). */
  go(doc: ReaderDocument, spot?: LastRead): void;
  /** Lay out and show this document again where it is. */
  shown(): void;
  leave(): void;
  say(text: string, action?: [label: string, run: () => void]): void;
  /** Access to the scores folder, asked for from this tap; false when not allowed. */
  access(): Promise<boolean>;
  /** A score opened, asking for its password if need be; null when it can't be. */
  open(scoreId: string): Promise<OpenScore | null>;
  /** The undo step a menu's change makes. */
  record(step: Undo): void;
  live: LiveSetlists;
  library: readonly SourceFile[];
}
```

`TitleRow` moves from `_title-menu.ts` to `_document.ts`. `_title-menu.ts` keeps only showing the
menu from rows, plus its dialogs' helpers, which the documents call.

### What a document is made from

```ts
/** What documents read scores and setlists from. */
export interface DocumentContext {
  live: LiveSetlists;
  /** The library's scores, in its order. */
  library: readonly SourceFile[];
  /** Every score's title as last seen, for scores whose file is gone. */
  titles: Readonly<Record<string, string>>;
  /** A score as open, else as saved, else fresh; or what is known of it (setlists/layout.ts). */
  known(scoreId: string): Known;
  /** Load what `known` needs for these scores, once each. */
  load(scoreIds: readonly string[]): Promise<void>;
}
```

The pager builds the `DocumentContext` from `OpenScores` and the loading that `Pager.loadKnown`
does now. Move that loading into a small class, `KnownScores`, in `reader/_known.ts`.

### The four implementations (`reader/_documents/`)

One file each. Each starts with a comment saying what it is.

- `_score.ts`: `ScoreDocument(ctx, original)`.
  - Its frames are all of the score's cuts.
  - Its `previous` and `next` are the library's adjacent scores (by `ctx.library` order), made with
    `ScoreDocument`.
  - `title(i)` is `{ title }`. `continuous` is `'none'`. `afterText()` is null.
  - `spot(i)` is `{ kind: 'excerpt', id, cut }`.
  - Its title rows are Whole score and the named excerpts, as `_titleRows` makes them now
    (`_title-menu.ts:61-75`). Picking a named excerpt is `h.go(new ExcerptDocument(…))`.
  - Its ⋯ items are as `ReaderMenus.more` makes them for a score (`_toolbar-menus.ts:89-94`).
- `_excerpt.ts`: `ExcerptDocument(ctx, original, excerpt)`.
  - Its frames are the excerpt's cuts, with no adjacent documents.
  - `title(i)` has `excerpt` (`excerptName`).
  - It follows edits to its excerpt (`followEdit`, as `Reading.edited` does now), and `relay` uses
    that.
  - Its title rows: Whole score is `h.go(new ScoreDocument(…))`.
  - Its ⋯ items are as `more` makes them for an excerpt.
- `_setlist.ts`: shared helpers for the two setlist documents. These are the entries' titles
  (`setlistItems`'s rule), the title rows of entries, the setlist's ⋯ menu (`setlistMenu`,
  `confirmDelete`, from `_toolbar-menus.ts`) and its export parts. Entry rows' buttons call the
  existing dialog code (`changeEntry`, `confirmRemove`, `removeEntry`, `addScores` in
  `_title-menu.ts`), changed to take a `DocumentHost` and the setlist id.
- `_entry.ts`: `EntryDocument(ctx, setlistId, entryId)`, one entry of a setlist read by score.
  - Its frames are `entryFrames(entry, ctx.known(entry.scoreId))`.
  - Its `previous` and `next` are the adjacent entries' `EntryDocument`s, made when asked for,
    from `ctx.live.get(setlistId)` as it is then.
  - `title(i).position` is the entry's place.
  - `afterText()` is "Next" and the next entry's `title(0).title`, or "End of the setlist". This
    keeps `blankBox`'s look (`_setlist.ts` in `reader/`), and the screen draws it.
  - `continuous` is `'off'`, or `'unavailable'` when the setlist is set continuous and
    `readContinuously` is false.
  - `replacement(spot, true)` gives a `ContinuousDocument` when it can.
- `_continuous.ts`: `ContinuousDocument(ctx, setlistId)`.
  - Its frames are every entry's frames, end to end. It keeps, privately, each entry's first index
    as an array of ends (`ends[k]` is one past entry `k`'s last frame), in place of `Run`.
  - `scoreAt`, `editedFrames`, `title`, `pageInfo` and `spot` find frame `i`'s entry from those
    ends.
  - `find(spot)` looks only in the spot's entry.
  - `afterText()` is "End of the setlist". `continuous` is `'on'`.
  - `replacement(spot, false)` gives the spot's entry's `EntryDocument`.

`replacement` stores the mode with `ctx.live.change(withSetlist(all, setContinuous(s, on)))`. Its
`Undo` is dropped, because the mode isn't an undo step.

`pageInfo(first, last)` is "Page b of n" or "Pages a–b of n", with `a` and `b` the numbers of frames
`first` to `last` within frame `first`'s entry, counting only that entry's frames.

### Tests (`reader/_documents/*.test.ts`)

Use a `DocumentContext` stand-in with fixed scores and setlists, made with `scores/testing.ts` and a
`LiveSetlists` over the kv stand-in. Check:

- Each kind's `frames`, `scoreAt`, `title`, `afterText` and `continuous`.
- `pageInfo` across an entry's boundary in a continuous document counts only the first frame's
  entry.
- `spot` then `find` returns the same index, for every frame with a cut, in every kind. Two
  entries playing the same score each find their own frame.
- `EntryDocument.next()` after an edit that moved the next entry's ends gives the new frames.
  Adjacent documents aren't kept.
- `ContinuousDocument` with an entry whose score is `none` can't be made continuous:
  `EntryDocument.continuous` is `'unavailable'`, and `replacement(spot, true)` gives an
  `EntryDocument`.
- `replacement` keeps the spot. `find(spot)` in the new document gives the frame with the same cut.
- Port `_run.test.ts`'s cases to `ContinuousDocument` (entries with no frames are skipped) before
  `_run.ts` goes in stage 8.

## Stage 8: the pager reads a document, and gives the screen a plan

Split into commits as it goes, each passing. This is the largest stage.

### The pager

`reader/_pager.ts`:

- It holds `doc: ReaderDocument` and `first: number`, plus its other existing fields (opening, the
  sequence number). Delete `index`, `list`, `run`, `perItem`, `workAt`, `known`, `k`, `work`,
  `working`, `current`, `framesFor`, `knownFrames`, `loadKnown`, `lay`, `signature` handling by
  item, `locate` and `itemFrames`.
- `go(doc: ReaderDocument, spot?: LastRead | 'last', turned = false)` replaces `goTo`. It sets
  `doc`, opens the scores of the frames that will be on the first screen (`OpenScores.ensure` by
  score id, asking for passwords), lands on `doc.find(spot)` (or the last screen for `'last'`, or
  0), and shows.
- `turn(dir)`: within `doc`'s list of screens as now. Past an end, it calls `await doc.next()` or
  `doc.previous()`. With a document, it calls `go(it, dir > 0 ? undefined : 'last', true)`. With
  none, reading a score, it says "This is the last score." or "This is the first score.". Otherwise
  it does nothing.
- After an edit, `relayout(spot?)` calls `doc.relay()` and then works as now, with `afterEdit` on
  `doc.editedFrames(i)` (the slot's frame), landing with `find`.
- `saveSpot` saves `doc.spot(first)`.
- Keeping scores open near the screen: the score ids of the frames from the previous screen's first
  to the next screen's last (`scoreAt`), and, on the document's last screen, the next document's
  first screen's scores (`await doc.next()`). Call `OpenScores.keepNear(ids, ids)`.
- The setlist changing from a menu: the document's `relay()`, then show where it was
  (`find(spot)`). A removed entry being read: the menu gives a document to `go` to.

### Open scores by score id

`reader/_open-scores.ts`:

- `OpenScores` is keyed by score id only. `ensure(scoreId, ask)` and `keepNear(keep:
  readonly string[], ahead: readonly string[])` take score ids.
- Delete `Item`. A score's state of reading becomes `status(scoreId): 'open' | 'opening' |
  'missing' | 'needsAccess' | 'fileGone' | undefined`, kept in `OpenScores`, set where
  `ensure` sets `missing` and `needsAccess` now (`_open-scores.ts:128-132`), and `fileGone` from
  the document context.

### The screen is given a plan

`reader/_screen.ts`:

```ts
/** What the pager asks the screen to show. */
export interface ScreenPlan {
  frames: readonly Frame[];
  layout: StripLayout;
  /** The first frame on the screen, a start of a screen of `layout`'s list. */
  first: number;
  /** Frame i's score, open, or why it can't be shown. */
  scoreAt(i: number): { score: OpenScore } | { why: Unread };
  /** The first frames of the screens before and after, to draw ahead. */
  around: readonly number[];
  /** What fills the empty stretch past the last frame. */
  afterText: string | null;
  /** The page info for the whole frames from `first` to the last whole one. */
  pageInfo(first: number, last: number): string;
}
```

- `show(plan, options)` replaces `show(options)`. It doesn't call the host for frames, the first
  frame, the strip, `locate`, `count`, `k`, `current`, `scoreOf`, `next` or `loading`, and it never
  sets the first frame.
- The pager builds the plan, clamping and landing `first` before it calls `show`.
- Drawing the next document's first screen ahead comes from the pager. It builds a second plan for
  `await doc.next()` and calls `screen.predraw(plan)`, made public.
- `ScreenHost` keeps: `stage`, `screen`, `toast`, `ensure(scoreId)`, `reflow()`, `title()`,
  `showed(spot, info)`, `showedUnread(info)` and `allowAccess()`.
- Split `show` into private steps: `openOnScreen` (the continuous `ensure` of the scores on screen),
  `firstDraws`, `placeBoxes` (the slots, the boxes saying why, and `afterText`'s box) and `finish`
  (page info, drawing ahead, sharpening).
  - Use `placeBoxes` from `_slots.ts` for every box (`_screen.ts:244, 258` place them by hand
    now).
  - Make the access toast one private `askForAccess(turned)` (`_screen.ts:249-253` and `310-314`
    are the same now).
- `FrameSlot` (`_slots.ts`): `k` and `index` become `i`, the frame's index in the document. A slot
  of the screen's frames finds its frame again by `i` (`reframe`, `redraw`). `Changes.endSweep`
  calls `screen.reframe` in place of writing `slot.frame` (`_changes.ts:76`).

Delete `reader/_run.ts` and `_run.test.ts`. `_landing.ts`'s `relistTarget` goes too, since
documents find their spot.

Tests: `_landing.test.ts` loses `relistTarget`'s cases. `_turning.test.ts` stays. The documents'
tests cover what the pager now asks for.

## Stage 9: every action names its frame

- `reader/_view.ts`: `ReaderView` loses `aspects()`, `draw()`, `drawProgressive()`, `state()` and
  `frames()`. It gains these:

  ```ts
  /** The open score of a slot's frame. */
  scoreOf(slot: FrameSlot): OpenScore;
  /** The frames a slot's frame's cuts are edited among, and the first one's index. */
  editedFrames(slot: FrameSlot): { from: number; frames: readonly Frame[] };
  ```

  `slots()` gives every slot on the screen.
- `ToolHost`, `HandHost` (`_tools/_tool.ts`) and `EditorHost` (`_cuts/_host.ts`): `commit(slot, s,
  focus?)`, `show(slot, s)`, `undoTo(slot, before)`. Delete `work`.
- The tools (`_tools/_pen.ts`, `_eraser.ts`, `_text.ts`, `_symbol.ts`, `_placing.ts`), the cut
  editor (`_cuts/_editor.ts`, `_menus.ts`, `_insert-picker.ts`, `_thumbnails.ts`), `_close-up.ts`,
  `_loupe.ts`, `_input.ts` and `_tool-desk.ts`:
  - Each call of `host.state()`, `aspects()`, `draw()` or `drawProgressive()` becomes
    `host.scoreOf(slot)…` for the slot it acts on. There are about 60.
  - A selection keeps its slot. Text being typed keeps its slot. The cut editor's menus keep the
    slot of the tab they came from.
  - Find each call with `grep -rn "\.state()\|\.aspects()\|\.draw()\|\.drawProgressive()\|\.frames()" src/reader`.
- `reader/reader.ts`: delete `setWork`, `current`, `state`, `aspects`, `draw` and
  `drawProgressive`. Selecting on another score's frame ends the selection, as `setWork` does now:
  `ToolDesk.select` compares the slot's score with the selection's.
- `Changes.commit(slot, s, focus)` takes the score from the slot (`scoreAt(slot.i)`) and the
  excerpt to grow from `doc.excerptAt(slot.i)`. An undo entry keeps `doc.spot` of the slot's frame,
  or of the frame holding `focus`. Delete `k` and `focus` from it.
- The toolbar's `open` is whether any slot's score is open.

Tests: `_input.test.ts`, `_loupe.test.ts`, `_tools/*.test.ts` and `_cuts/*.test.ts`, updated to
the per-slot hosts. Their stand-ins give `scoreOf(slot)`.

## Stage 10: menus from the document, the toolbar from one view

- `reader/_toolbar-menus.ts`: `ReaderMenus` shows `doc.titleRows(h)` (with `_title-menu.ts`'s
  `showTitleMenu(rows, heading, add)`) and `doc.moreItems(anchor, h)`. Its export uses
  `doc.exportParts()`. `MenusHost` becomes the reader's `DocumentHost`.
- Delete `reader/_reading.ts` and `_reading.test.ts`. Move what is left of them into the documents
  (`_documents/`) and `setlists/live.ts`. That includes `setlistItems`'s title rule, in
  `_documents/_setlist.ts`. `ReadingKind` goes. `openReader` makes the first document from `ToRead`:
  - a score: `ScoreDocument`
  - an excerpt: `ExcerptDocument`
  - a setlist: `ContinuousDocument` when `readContinuously`, else the starting entry's
    `EntryDocument`

  It lands on the start entry or the resumed spot (`resumeAt`, `_last-read.ts`).
- `reader/_toolbar.ts`:
  - `Toolbar`'s constructor loses `reading`.
  - `ToolbarView` gains `title: TitleParts`, `info: string`, `moreLabel: string` and `continuous:
    Continuous`. `continuous?: boolean` goes.
  - `sync` sets the title ("2/5 " in bold, then the excerpt and the title joined by " · ", as now),
    the info, the ⋯ button's label, and the continuous button: hidden for `'none'`, disabled for
    `'unavailable'`, pressed for `'on'`.
  - `title` and `info` become private.
  - Use `iconButton` for the back and continuous buttons too.
- `reader/_setlist.ts`: delete `showSetlistTitle`. `ScoreCard.show(position, title)` takes
  `TitleParts`. The reader shows it when `title(first).position` changes. `blankBox` stays, used
  with `afterText`.
- `reader/reader.ts`:
  - Make the `Toolbar` before the `ToolDesk`, and pass the desk the toolbar itself. Delete
    `showFaces` and the faces the desk keeps for later (`_tool-desk.ts:149-150`).
  - `syncBar` builds the whole view from `doc` and `first`: title, info, the more label from the
    document kind, and `continuous`.
  - Delete every write of `toolbar.title` and `toolbar.info`.
  - Pressing the continuous button: `go(await doc.replacement(doc.spot(first), doc.continuous !==
    'on'), spot)`.
- `src/vocabulary.test.ts`: add `Item`, `Run`, `setWork` and `runOf` to the retired spellings.
  Add `Reading` as a type name too, if the test checks identifiers.

## Stage 11: the docs

- `ARCHITECTURE.md`:
  - Words: add **reader document** and **strip layout**, and change **strip**, **current
    entry** and **score card** as the spec says. Delete **item**.
  - "The two screens": the reader's parts. The pager holds a document. The screen is given a plan.
    There is no `Reading`. Add `_document.ts`, `_documents/` and `_known.ts`. Remove `_reading.ts`.
  - `setlists/`'s row: `layout`, `live` and `_saver`.
- `continuous-setlist-spec.md` and `page-turning-spec.md`: "item" becomes "document" or "entry" as
  fits, and "strip" follows the new words. Their behaviour doesn't change.
- `TODO.manual.md`: a group of its own with the manual checks below.
- Delete `docs/reader-document-spec.md` and this plan. `ARCHITECTURE.md` now says it all.

## Manual checks in the app

Run these on the tablet (or a narrow Chrome window) after stage 10. Do the earlier ones after their
stage too.

1. **Lone score.** Open a score from the library and turn to its end. One more turn opens the
   library's next score at its first screen, with no "Tap again". Turn back past its start: the
   previous score opens at its last screen. At the library's last score: "This is the last score."
2. **Named excerpt.** Open a named excerpt. Its title shows "Kyrie · Title". Turning stops at its
   ends. From the title menu, Whole score reads the whole score.
3. **Setlist by score.** On an entry's last screen, the empty stretch says "Next" and the next
   entry's title. Turning goes into the next entry, and the score card shows "2 OF 5". The title
   says "2/5 Title". The page info counts that entry's frames.
4. **Continuous.** Turn a setlist continuous. Frames of two entries share a screen. The title and
   card follow the screen's first frame, and the page info counts only its entry. Write on the
   second entry's frame: the ink goes into that score, and Undo takes it back. Edit cuts on the
   second entry's frame with Cuts on.
5. **Never opened.** Add a score that has never been opened (with no password) to a continuous
   setlist. It shows its real frames at once, not one blank frame.
6. **No layout.** Add a password-protected PDF that has never been opened to a setlist, and set it
   continuous. On opening, it reads by score, and the continuous button shows disabled. Give the
   password on reaching that entry: the mode doesn't change until you press the button again.
7. **Toggling.** Toggle continuous on a frame in the middle of the third entry: the same frame
   shows after the switch, both ways.
8. **Resuming.** Read a score you've never edited to page 3, go back, and open it again: it opens
   on page 3. Do the same for a setlist entry and for a named excerpt.
9. **Edits reach other setlists.** Put the same excerpt of a score in two setlists. Read one and
   remove the excerpt's first cut. Go back and open the other setlist: its entry starts at the
   next cut. Undo in the first (reading it again) puts the cut back in both.
10. **Menus.** The ⋯ menu shows a score's, an excerpt's or a setlist's items, as before. In a
    setlist, move, remove (with Undo) and add an entry from the title menu, and rename, duplicate,
    archive and delete the setlist.
11. **Offline.** With a continuous setlist, let the offline ring finish. Go offline and read it
    through: every page is sharp, with no stand-ins left.
