# The reader document: spec

What the reader is built on once this work is done. The reader holds one **reader document**: the
frames it reads, as one strip, and everything about what is read that the rest of the reader asks
for. Nothing outside the document asks what kind of thing is read. Turning past a document's start or
end goes to the document before or after it. How to get there is in `reader-document-plan.md`; where the two disagree,
this file wins.

The words strip, screen, whole, part, fitted size and Advance are `page-turning-spec.md`'s. Its
"strip", the frames laid out on a stage, is called a **strip layout** here, and the type is
`StripLayout`.

## Why

What is read is spread over the reader, which keeps asking what it is reading:

- The pager handles a setlist read by score and a continuous setlist in two ways, side by side.
  `this.run` is checked 24 times (`reader/_pager.ts`), so most of its methods do the same thing
  twice.
- The screen pulls the pager's state through a 26-member host. It even sets the pager's first
  frame (`ScreenHost`, `reader/_screen.ts`).
- The toolbar is told the kind of reading. The reader writes the title and page info into the
  toolbar's elements from five places. The menus check the kind in about a dozen places.
- An **item** (`Item`, `k`), a **run** (`Run`) and a **working item** (`Pager.work`) are three
  concepts that exist only to tie these together.
- The reader keeps every setlist in step with an edit (`Reading.edited`, `reader/_reading.ts`).
  That rule is about the library's data, not about reading.

## What the user sees change

Everything stays as it is except:

1. **Past a score's end.** Turning past the end of a score read on its own goes straight into the
   library's next score, from its first screen. Turning back past its start goes to the previous
   score, from its last screen. There is no "Tap again for …" offer. At the library's first and
   last scores, the reader says "This is the first score." or "This is the last score.", as now.
   (This may come back later. Nothing here should make that hard.)
2. **Scores never opened.** A setlist entry whose score has never been opened, but whose page
   shapes are known, has its real frames on a continuous strip. It is laid out as its score would
   open: every page whole. Today it is one blank frame until opened.
3. **Resuming an unedited score.** Where you were in a score you've read but never edited is found
   again. Today its cut ids change each time it opens, so it starts from the beginning.
4. **Entries with no layout.** A continuous setlist with an entry that has **no layout** is read by
   score (see "Continuous or by score"). The toolbar's continuous button shows as unavailable.

## Words

- **Reader document.** What the reader reads, as one strip of frames: a score, a named excerpt, one
  entry of a setlist read by score, or a whole setlist read continuously. It is `ReaderDocument`,
  an interface with one implementation for each.
- **Frame index.** A frame's place in its document's frames, from 0. It is the only number for a
  frame outside the document.
- **No layout.** An entry has no layout when its pages' shapes have never been measured but its file
  might be readable later: a PDF that needs a password and has never been opened, or a file in a
  locked folder. An entry whose file is gone, and whose shapes aren't known, isn't counted as
  having no layout. It takes one frame, which says "Can't find", as now.
- **Current entry.** Prose only: the entry of the screen's first frame. No type or field holds it.
- **Score card.** The note naming a setlist's entry ("2 OF 5 Gymnopédie No. 1") that shows for a
  moment when the current entry changes (`ScoreCard`, `reader/_setlist.ts`).

Retired: **item** (`Item`, `k`, `items`), **run** (`Run`, `reader/_run.ts`), **working item**
(`work`, `working`, `setWork`) and the class `Reading` (`reader/_reading.ts`). `vocabulary.test.ts`
gets `Item`, `Run` and `setWork` as retired spellings.

## The reader document

### Kinds

| Document | Its frames | Its adjacent documents |
| --- | --- | --- |
| A score | the score's, every cut | the library's previous and next scores, in the library's order |
| A named excerpt | the excerpt's cuts | none |
| A setlist entry, the setlist read by score | the entry's excerpt's cuts | the previous and next entries' documents |
| A setlist, read continuously | every entry's, in order | none |

Two entries playing the same thing are two documents by score, and two stretches of one document
read continuously. The document tells them apart. Nothing outside it needs to.

### What it answers

Everything is asked by frame index. The document resolves the score and the entry behind it.

- **Its frames:** `frames(): readonly Frame[]`, laid out as below.
- **A frame's score:** `scoreAt(i): string`. This is what drawing, opening ahead and every edit
  need.
- **The frames a frame's cuts are edited among:** `editedFrames(i): { from: number; frames: readonly
  Frame[] }`. These are the frames of frame `i`'s excerpt, and `from` is the first one's index. The
  cut editor edits the played order of one excerpt. In a continuous document that is only part of
  the frames.
- **The title for a screen starting at `i`:** `title(i): { position?: { n: number; of: number };
  excerpt?: string; title: string }`. For example entry 2 of 5 and "Gymnopédie No. 1", or "Kyrie"
  and "Mass in B minor". `position` is there only in a setlist. The toolbar shows it as "2/5", and
  the score card as "2 OF 5". The reader shows the score card when the position changes, as when the
  current entry changes now.
- **The page info for the whole frames `first`..`last`:** `pageInfo(first, last): string`. This is
  "Page 4 of 4", or "Pages 3–4 of 4", counted among the frames of frame `first`'s excerpt only, as
  `continuous-setlist-spec.md` says.
- **What fills the empty stretch past the last frame:** `afterText(): string | null`. Reading a setlist
  by score, that is "Next" and the next entry's title (its `title(0)`), or "End of the setlist". Read continuously,
  "End of the setlist". Otherwise null.
- **Where you are, to save:** `spot(i): LastRead`. That is the setlist and entry, or the score and
  excerpt ends, with frame `i`'s first cut. `last-read` is stored as now.
- **Where to land:** `find(spot: LastRead): number | undefined`. This is the index of the frame
  holding the spot's cut, in the spot's entry or excerpt. It is undefined when no frame holds it,
  and the reader then lands on the document's first frame. Resuming, undoing, changing the mode
  and coming back after a change all land this way.
- **Adjacent documents:** `previous(): Promise<ReaderDocument | null>` and `next(): Promise<ReaderDocument |
  null>`. They are made when asked for, from the setlists and the library as they are then, and never
  kept. An edit here can change what an adjacent entry plays.
- **Continuous:** `continuous: 'none' | 'off' | 'on' | 'unavailable'`. It is `'none'` outside a
  setlist, and `'unavailable'` when the setlist is set continuous but an entry has no layout.
  `replacement(spot: LastRead, continuous: boolean): ReaderDocument` stores the new mode on the
  setlist, not as an undo step, and gives the document to read instead. That is a continuous one
  when `continuous` is true and the setlist can be read continuously, and otherwise the by-score
  document of the spot's entry. The reader lands in it with `find(spot)`.
- **The title menu:** `titleRows(): TitleRow[]`. These are a setlist's entries, or Whole score and
  the score's named excerpts, with what each row's buttons do, as `reader/_title-menu.ts` makes
  them now.
- **The ⋯ menu:** `moreItems(anchor): MenuItem[]`, as `ReaderMenus.more` makes them now.
- **Export:** `exportParts(): { title: string; parts: ExportPart[]; missing: string[] }`.

A menu row or item that changes what is read (another entry, Whole score, another excerpt) or its
setlist (an entry moved, removed or added, the setlist renamed) gives the reader a document and an
index to land on, or nothing, when the screen stays as it is. When a setlist's last entry is
removed, it gives nothing and the reader goes back to the library, as now.

### Changing

The document the reader holds is mutable. After an edit, its frames are laid out again from the
scores and setlists as they are then, and the reader asks again. A named excerpt document's own
excerpt follows the edit, as the excerpt read does now. Nothing else in the reader keeps a copy of
the frames.

## Laying out frames

A document's frames are the frames (`pack`, `scores/frames.ts`) of the cuts each of its excerpts
plays (`excerptCuts`). The cuts come from:

1. the score open in the reader, if it is open
2. otherwise its saved record
3. otherwise a fresh score made from its page shapes, every page whole (`newScore`), as it would
   open.

A fresh score's cuts take their ids from their pages: `p0`, `p1` and so on. So laying it out or
opening it fresh gives the same ids every time, without saving anything. Cut ids need to be unique
only within their score, since every lookup by cut id is scoped to one score. Cuts made later, by
splitting or inserting, keep their random ids (`_newCutId`), which can't clash with these. A score
whose cuts are all removed starts again from its pages with `p0`… again, so an excerpt end naming
an old `p2` names the new one. That is acceptable. Saved scores keep the ids they have.

An entry with no layout takes one placeholder frame. This happens only reading by score, where it
is the document's only frame until its score opens.

One pure function lays out a setlist's entries' frames, and the offline job uses it too
(`offline/pages.ts`). So the frames, the continuous rule and the cap on a frame's share are the
same for both. A test checks that the page widths each screen of a document's strip layout shows
are among those the offline job pins for it.

## Continuous or by score

A setlist set continuous is read continuously only when none of its entries has no layout.
Otherwise it is read by score, and `continuous` is `'unavailable'`. This is decided when the setlist
is opened and when the toolbar's button is pressed, never in between. Giving a password while
reading doesn't switch the mode. The setting stored on the setlist doesn't change. The offline job
applies the same rule, pinning by-score widths for such a setlist.

## Edits and the setlists

Keeping the setlists in step with a score's edits moves out of the reader into `setlists/`.

- `setlists/` holds every setlist in memory for the reader's use, loaded once when the reader
  opens.
- It offers one operation for an edit to a score. It takes the score's new state, its cuts before,
  and the excerpt read where pages inserted at its edges join it (`grow`, as `Reading.edited` takes
  now). It makes the score's named excerpts and every setlist's entries of the score follow the
  edit (`followExcerpts`, `followScore`), and returns `undo(): Redo`, where `Redo` is `{ redo():
  Undo }`. Undoing puts back the score's state and every setlist it changed, exactly. It doesn't
  redo the follow backwards.
- Changes to a setlist from the reader's menus (move, remove or add an entry, rename, archive,
  duplicate, delete, the mode) go through `setlists/` too.
- Saving moves with it. The changed scores and setlists are written together, in one write, half a
  second after a change, and tried again every 5 s until a write succeeds, as `Saver`
  (`reader/_saver.ts`) does now. The reader flushes it on going back, and stays open saying so when
  that fails, as now.
- A setlist document reads its setlist from `setlists/` each time it lays out, so it sees what an
  edit did.

The reader's undo history holds these closures, each with the `spot` of the frame the edit was made
on. Undoing lands on that spot (`find`) in the document the reader holds. If the document doesn't
hold it, the reader goes to the document that does, as it goes to the edit's entry now.

## Every action names its frame

There is no working item. Everything that reads or changes a score names the frame it acts on, and
the reader resolves its score through `scoreAt`.

- `ReaderView`, `ToolHost`, `HandHost` and `EditorHost` lose `state()`, `aspects()`, `draw()`,
  `drawProgressive()` and `frames()`, which mean "the score" today. In their place come per-slot
  calls: a slot's score's state, aspects and pages, and `editedFrames` for the slot's frame.
  `commit` names the slot.
- The selection is a marking on a slot's frame. Selecting on another frame ends it, as now. Text
  being typed belongs to its slot. The cut editor's menus and dialogs belong to the tab's slot.
- The toolbar's tools are enabled when any frame on the screen can be written on, which means its
  score is open.

## The pager and the screen

- The **pager** holds the document and the screen's first frame index. It turns, lands, and goes to
  the adjacent documents. No other part reads or writes them.
- The pager hands the **screen** what to show: the frames, their strip layout, the first frame
  index, the page info, what fills the empty stretch, and each frame's open score or why it has
  none. The screen doesn't read or set the pager's state. Its host keeps the DOM, the toast,
  opening a score, asking for access, and being told a screen showed.
- **Opening a score** is one function in `reader/_open-scores.ts`. The reader's first score, the
  library's next score and the scores opened ahead all use it.

## The toolbar

- `Toolbar` is made from its actions and the tools only. Nothing tells it what is read.
- Everything it shows comes through `sync(view)`. `ToolbarView` gains `title` (as `title(i)`
  gives it), `info` (the page info), `moreLabel` ("More", or "More for this setlist") and
  `continuous` (as the document's `continuous`). The button is hidden for `'none'` and disabled for
  `'unavailable'`. No code outside `_toolbar.ts` writes into its elements, so `showSetlistTitle` goes.
- The toolbar is made before the tool desk, so the desk sets the tools' faces directly.

## Files

- `reader/_document.ts` holds `ReaderDocument`. Its four implementations are files of their own
  under `reader/_documents/`, with the setlist ones sharing what they share.
- `reader/_run.ts`, `reader/_reading.ts` and their tests go. What of `_reading.ts` is about the
  setlists moves to `setlists/`. What is about what is read moves to the documents.
- `reader/_saver.ts` moves to `setlists/`.
- `render/strip.ts`'s `Strip` becomes `StripLayout`.
- `ARCHITECTURE.md` says all of this: the words, the reader's parts and their rows, and `render/`.
  `continuous-setlist-spec.md` and `page-turning-spec.md` keep their behaviour, with their words
  brought in line (item, the strip).

## Decisions made here that weren't discussed

1. The four kinds are four implementations of one interface. A named excerpt doesn't reuse the
   score's, because its adjacent documents, title and menus differ.
2. `setlists/` holds every setlist in memory while the reader is open, and the library loads them
   again on coming back, as now. One copy for the whole app is a separate piece of work.
3. Undo puts back exactly what the edit changed, rather than following the edit backwards.
4. A fresh score's cut ids come from its pages (`p0`, `p1`, …) rather than being saved on first
   layout. (Agreed with LJ in discussion; listed here so it isn't missed.)
5. An entry whose file is gone keeps its "Can't find" frame on a continuous strip. It doesn't make
   continuous unavailable.
6. The page info and `afterText` are strings the document gives. The title is parts, with the
   position as numbers, which the toolbar and the score card each format. (The card's own query was
   dropped in discussion.)
7. `Frame.items` (the placed cuts on a frame, `scores/frames.ts`) keeps its name here, though it is
   another general word.

## Not in this

- What a refused password shows (today "Can't find").
- The critique's other findings (`docs/code-critique-2026-11-29.md` in the project files): face
  gestures in the reader, the library's folder part, small helpers, `render/layout.ts`, and stale
  comments. Those are to be discussed separately.
