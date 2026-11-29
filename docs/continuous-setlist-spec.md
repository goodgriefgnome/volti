# Continuous setlists: spec

What reading a setlist is once this work is done: a setlist is read either **by score**, as now,
each entry on its own strip and starting on a screen of its own, or **continuous**, all its
entries' frames on one strip, so a screen runs from the end of one score into the start of the
next with nothing between them. Which one is stored on the setlist, and switched by a button on
the reader's toolbar beside Advance. How to get there is in `continuous-setlist-plan.md`; where the
two disagree, this file wins.

The words (strip, screen, whole, part, fitted size, Advance) are `page-turning-spec.md`'s.

## Why

A setlist played as a set (a service, a concert half) is one piece of music to the player: the
last page of one score and the first of the next belong on the same screen, and a turn should go
straight on. Now each entry is a strip of its own (`Pager.framesFor`, `reader/_pager.ts`), so a
score's last screen is padded with a box naming the next entry (`blankBox`, `reader/_setlist.ts`),
and the next entry starts on a fresh screen.

## Words

- A setlist is **continuous** or read **by score**. It is the setlist's **mode**.
- In a continuous setlist the **document** read is the whole setlist: its strip is every entry's
  frames, in the order of the entries, each entry playing its excerpt as now.
- The **current entry** is the entry of the screen's first frame.

## The strip of a continuous setlist

The frames of all the entries lie on one strip, laid out as `page-turning-spec.md` says for a
document's frames, the setlist being the document:

- Each frame takes its fitted size, its count (the cap on its share) being the setlist's number of
  frames, not its entry's.
- Frames of consecutive entries are 6 px apart, like any two frames. Nothing else lies between
  them: no box naming the next entry, no larger gap.
- The same score played by two entries gives its frames twice, once for each.
- An entry that can't be shown (missing, needing access to the scores folder, not saved for this
  screen) takes one A4 frame on the strip, holding the box that says why, as the screen of such an
  entry shows now (`showUnread`, `reader/_screen.ts`). Turns pass over it like any frame.
- An entry whose score has never been opened, so whose cuts and pages aren't known, also takes one
  A4 frame, blank, until it is opened. Opening it lays the strip again.

The setlist has one list of screens, made from this strip as `page-turning-spec.md` says, and the
rules there for when the whole document fits apply to the whole setlist. The last screen's empty part
says "End of the setlist", as now. Nowhere else is anything empty.

## Reading a continuous setlist

- **Turning** goes to the next or previous screen of the setlist's list. Past its ends, nothing,
  as at a setlist's ends now.
- **Landing** (opening, resuming, the title menu, going to an entry, after an edit, a resize,
  changing Advance or the smallest scale) follows `page-turning-spec.md`'s rule on the setlist's
  list. Going to an entry from the title menu lands on its first frame.
- **Where it was read** is kept as now (`last-read`): the current entry and the cut of the screen's
  first frame.
- **The title** shows the current entry ("2/5 Gymnopédie No. 1"), and the title menu marks it. The
  **score card** shows when the current entry changes, as when the reader turns into an entry now.
- **The page info** counts in the current entry: "Page 4 of 4", or "Pages 3–4 of 4" for the whole
  frames of that entry on the screen. Frames of the next entry on the same screen aren't counted.
- **Drawing ahead** draws the next and previous screens in the list, whichever entries their frames
  are from. The scores of the entries on those screens, and of the entries either side of the
  current one, are opened ahead, without asking for a password, as the next entry's is now
  (`keepNear`, `reader/_open-scores.ts`). A password is asked for when a frame of its score comes
  on the screen.

## Writing and cutting

Every frame on the screen belongs to its entry's score, and everything done to a frame is done in
that score, whichever entry is current: markings, the eraser, selections, the cut editor's tabs and
its menus. Undo and redo take back the edits in the order made, whichever scores they were in, as
they do across entries now. An edit that changes an entry's frames lays the strip again, and the
reader lands as after an edit now (`afterEdit`, `reader/_landing.ts`).

A stroke or a drag that starts on one frame stays in that frame's score, as it stays on its frame
now.

## Reading by score

Unchanged: each entry is a strip of its own, its last screen's empty part names the next entry,
and a turn past an entry's end goes to the next entry's first screen.

## The mode

- It is stored on the setlist, in a new field: `continuous?: true`. Without it, the setlist is read
  by score. So every setlist there is now is read by score, and a new one is too.
- **Duplicate** keeps it.
- It is part of the setlist's record, so it syncs with the setlist, as its title and `archived` do:
  under the sync spec (`settings-sync-spec.md`), one more register on the `setlist:<id>` element.
  Two devices that set it differently at once resolve as two titles set at once do.
- Changing it isn't an undo step, as Advance isn't.
- Exporting a setlist as a PDF doesn't depend on it.

## The button

- On the reader's toolbar, beside **Advance**, in its style: an icon alone (pages joined end to
  end), shown pressed while the setlist is continuous. Its label (for screen readers and the
  tooltip) is "Play as one score". `aria-pressed` says whether it is on.
- It shows only when reading a setlist, never for a score or an excerpt read on its own. It is
  always enabled there.
- A tap switches the mode, saves the setlist, and makes a new list of screens: the reader lands on
  the first frame it was showing, in the entry it was in.
- It is the only place the mode is set.

## What else follows

- **Pages kept offline** (`offline/pages.ts`) are drawn at the widths the setlist's strip gives in
  its mode. Switching the mode works them out again.
- `STORAGE.md`'s `Setlist` gains `continuous?: true`. `ARCHITECTURE.md`'s words take
  **continuous** and **current entry**, and **strip**'s entry says a continuous setlist's strip is
  all its entries'.
- `TODO.manual.md` gets the checks.

Nothing stored is dropped.

## Decisions not discussed

- The mode is the setlist's, and synced; Advance, the smallest scale and the slide time stay the
  device's.
- New setlists, and every setlist there is now, are read by score.
- Nothing marks where one entry ends and the next starts on a continuous strip; the score card and
  the title say which entry is current.
- The current entry is the first frame's, so the title changes when the next score's first frame
  leads the screen, not when it first appears at the right.
- The page info counts only the current entry's frames.
- In a continuous setlist, frames are sized by the setlist's number of frames, so a two-page entry
  shrinks as the rest do, where read by score it stays larger (`page-turning-spec.md`, "a short
  excerpt's pages may show larger").
- Every frame on the screen can be written on and cut, in its own score, not only the current
  entry's. This is most of the work.
- An entry that can't be shown, or hasn't been opened yet, takes one A4 frame on the strip.
- Changing the mode isn't an undo step.
- The button is an icon alone, as asked; Advance keeps its word beside its icon.
