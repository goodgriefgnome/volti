# How Volti's code is put together

Read this before changing `src/`. It names the things the code talks about, says which directory
holds what and what each may use, and lists the files to touch for the changes made most often.
Every module also starts with a comment saying what belongs in it; give a new module one too.

## Words

The code uses these words, always in these senses.

| Word | Means | Type |
| --- | --- | --- |
| **source file** | A PDF, or an image, that Volti can read as music: at its path in the library's **root** (the linked scores folder, or the app's own folder in OPFS while none is linked), or held outside it (coming in, or left in the app's folder). Its id is the SHA-256 of its contents, so renaming or moving it keeps everything made from it. There is one for each id in the root. A file in the root lives in a **score filesystem**: the device one (the linked folder) or the internal one (Volti's own folder), whichever is the root. | `SourceFile` (`originals/types.ts`) |
| **original** | A source file Volti has read: its pages to draw (a PDF's by pdf.js, an image's from its bitmap) and its music as a PDF (a `MusicPdf`), for export. Reading a PDF asks for its password the first time it needs one. | `Original` (`originals/types.ts`) |
| **original page** | One page of an original. 0-based in the code (`cut.page`), 1-based to pdf.js and to the user. | |
| **aspects** | Each original page's shape, height / width. Lengths on a page are in page widths. | `Aspects` (`scores/model.ts`) |
| **score** | What is shown of an original: its cuts in played order, its ink and its named excerpts. Its id is its file's. It stays when its file is gone. | `Score` |
| **cut** | A horizontal band of one original page (`y0`..`y1`, fractions of its height), and which pass of its page it plays. A score is its cuts, stacked in the order they are played. | `Cut` |
| **pass** | Which time a page's music is played: each cut has one, from 1, and a marking may be limited to one. | `Cut.pass`, `passOf` |
| **ink**, **marking** | A marking is one thing drawn on the music (pen and highlighter strokes, and symbols and text placed whole); a score's ink is its markings by page of the original; a marking may belong to one pass. A cut shows the markings of its page whose anchor it holds, of its pass or of none. | `Marking`, `ScoreInk` |
| **state** | The data a thing holds: a score and its ink, which every edit keeps in step (`State`); what the detector remembers (`DetectorState`). Not an enumeration: that is a **status**. | `State` |
| **status** | An enumeration saying how a thing is now: `FolderStatus` (ready, locked, …), `CameraStatus`, `OfflineStatus`, `FaceButtonStatus`. | |
| **frame** | One of the score's own pages: cuts stacked down it until it is full, shaped like the original page of its first cut. What the user calls a score's "pages" are its frames. A camera frame (`FaceFrame`) is another thing, and is always qualified. | `Frame` (`scores/frames.ts`) |
| **strip** | A document's frames end to end (a continuous setlist's strip is all its entries'). A **strip layout** is the strip laid out on a stage, each frame at its fitted size, centred across, 6 px apart: left to right on a landscape stage, top to bottom on a portrait one. | `StripLayout` (`render/strip.ts`) |
| **reader document** | What the reader reads, as one strip of frames, and everything about it the rest of the reader asks, by frame index: a score, a named excerpt, one entry of a setlist read by score, or a whole setlist read continuously. Turning past its start or end goes to the document before or after it, made when asked for. | `ReaderDocument` (`reader/_document.ts`; `reader/_documents/`) |
| **continuous** | A setlist read as one long score: every entry's frames on one strip, a screen running from the end of one score into the start of the next; otherwise it is read by score, each entry on a strip of its own. Stored on the setlist, and switched by the reader's toolbar. | `Setlist.continuous` (`setlists/model.ts`) |
| **current entry** | Prose only: the entry of the screen's first frame. The title, the score card and the page info follow it. No type or field holds it. | |
| **score card** | The note naming a setlist's entry ("2 OF 5 Gymnopédie No. 1") that shows for a moment when the current entry changes. | `ScoreCard` (`reader/_setlist.ts`) |
| **fitted size** | A frame's size on the strip: its full size (as large as fits the stage whole), shrunk to fill the largest share 1/n of the stage along it can reach without going below the **smallest scale** of its full size; never larger than full. | `_fitted` (`render/strip.ts`) |
| **screen** | The stretch of the strip that fills the stage along, starting at the leading edge of a frame, its first, which is always whole. The reader is always on one of a document's list of screens, which depends only on the frames, the stage, the smallest scale and Advance. The reader's element for it is `screenEl`. | `StripScreen`, `screenStarts` (`render/strip.ts`) |
| **whole**, **part** | A frame is whole on a screen when all of it is on it; after the whole frames, a screen shows as much of the next as fits, cut off at the stage's edge: a part. Past the document's last frame, a screen is empty (in a setlist read by score it holds the next entry's title). | `StripScreen` |
| **smallest scale** | How far a frame may shrink from its full size to fit more on a screen, 10% to 100%, 90% by default; the device's own, set in Page turning…. | `smallestScale` (`settings/turning.ts`) |
| **Advance** | The device's setting for what a turn moves by: **Page** (the next screen starts at the next frame) or **Screen** (at the first frame not whole on this one); set on the reader's toolbar. | `Advance` (`settings/turning.ts`) |
| **slot** | A frame on the reader's screen, with its canvases. | `FrameSlot` (`reader/_slots.ts`) |
| **excerpt** | Which of a score's cuts are played, as the ids of the first and last; a missing end is the score's start or end, so no ends is the whole score. Excerpts follow edits to the cuts. A **named excerpt** ("Kyrie") is an excerpt with a name, kept on the score | `Excerpt`, `NamedExcerpt` (`scores/excerpts.ts`) |
| **setlist**, **entry** | A setlist is a list of entries, read as one continuous score; each entry plays an excerpt of a score. | `Setlist`, `Entry` (`setlists/model.ts`) |
| **pin** | To keep the pages (or, in a Drive folder, the files) that setlists play saved for good, whatever else is let go. | `pinSetlistPages` (`offline/pages.ts`), `pinPages` (`page-cache/cache.ts`), `pinOriginals` (`originals/drive/score-fs.ts`) |
| **close-up** | The sharp drawing over the frames while zoomed in. | `CloseUp` (`reader/_close-up.ts`) |
| **thumbnail** | A small picture of a frame or page, in a strip or a grid in a dialog. | `ThumbnailStrip` (`dialogs/thumbnail-strip.ts`) |
| **Paint** | A fill or a stroke, as a path is drawn with: a graphics term for a different thing from drawing. | `Paint` (`markings/draw.ts`) |
| **page cache** | The one cache of drawn original pages for the app: pages held in memory under a budget, and saved in OPFS (the pages setlists play, pinned; other pages worth saving, least recently used first). | `page-cache/` |

## Layers

Each directory of `src/` is in a layer, and imports only from its own files and from lower layers.
`src/layers.test.ts` holds the table and fails on an import that goes sideways or up, so a change
that needs one is a sign the code belongs somewhere else.

There are no index files that re-export a directory: other directories import from the file that
defines a name (`'../originals/path-utils'`). A name starting with an underscore is internal: a file
`_foo.ts` is imported only by files of its own directory (the test fails on one that isn't), so is a
subdirectory `_foo/` (`reader/_tools/`; one that another directory imports from has no underscore,
`originals/drive/`), and an export `_foo` is used only by its own directory's files. So the files
without an underscore are what a directory offers the rest of the app, and a name that has to be
used from another directory loses its underscore (and its file moves out of the `_` ones). Tests may
reach into another directory for test helpers (`scores/testing.ts`). `package.json` says only the
CSS does anything when loaded (`sideEffects`), so the build leaves out a module nothing uses (the
service worker takes `putInbox` without pdf.js): keep it true, and do any start-up work from
`main.ts`.

| Layer | Directory | What it holds |
| --- | --- | --- |
| 9 | `src/*.ts` | Start-up (`main.ts`), taking new versions (`updates.ts`), bringing the stored data up to the app's version (`stored-data.ts`), the service worker (`sw.ts`) |
| 8 | `library/` | The Library screen; the folder picker for linking a Google Drive folder (`_drive-folders`) |
| 7 | `reader/` | The score screen: reading a score, an excerpt or a setlist, writing on it, editing its cuts. The cut editor is in `reader/_cuts/`; the tools and their own interface (panels, swatches, the symbol library's editor and its glyph picker) are in `reader/_tools/` |
| 6 | `dialogs/` | Dialogs both screens open: picking an excerpt (over a strip of a score's frames, `thumbnail-strip`), the named excerpt dialogs, adding scores to a setlist, renaming and filing a score's file, exporting, setlist names and menus, a PDF's password; and `face-gestures`, which opens the Face gestures dialog (`face/dialog.ts`) with Play from (`_face-play-from`), the page a recording plays over, which face/ is below the library to reach |
| 5 | `export/` | Exporting PDFs (with pdf-lib) |
| 5 | `offline/` | Pinning the pages setlists play (`pages`), and how much of each is saved for offline (`status`) |
| 4 | `render/` | What is on a screen: laying frames out on it as a strip layout and the screens onto it (`layout`, `strip`, `screen`), zoom maths (`zoom`), drawing a frame on a canvas (`draw`) |
| 3 | `setlists/` | Setlists and their entries (`model`), the frames an entry plays and whether a setlist can be read continuously (`layout`), and every setlist in memory for the reader (`live`: an edit to a score makes the setlists and named excerpts follow it and gives its undo and redo; `_saver`: saving changed scores and setlists together) |
| 2 | `face/` | Face gestures the person defines: a gesture and its settings (`gestures`), its template fitted from its trials, with the channel changes made by hand, and a frame's strength (`_template`, `_fit`, `_recording`, `_settling`), watching the front camera with MediaPipe (`watcher`), the button that shows it (`face-button`), and the dialog that defines gestures (`dialog`, its list; `_details`, `_channel-row`, `_trials` and `_meter`, a gesture's details; `_recording-screen`, recording over a page; `_dialog-helpers`, what it works out), opened through `dialogs/face-gestures` |
| 2 | `scores/`, `originals/` | A score: its data (`model`), edits (`edits`), frames (`frames`), excerpts of its cuts and named excerpts (`excerpts`), which cut a marking is on and which cuts show it (`ownership`), storage (`store`). Originals, in twenty-six files in three subdirectories, described below the table |
| 1 | `settings/` | How the reader lays out and turns pages on this device: Advance and the smallest page scale, held in memory (`turning`) and kept in the kv store (`store`) |
| 1 | `fonts/` | The bundled fonts, reading them and shaping text into glyphs (fontkit), SMuFL's glyph names (`smufl`); nothing about markings |
| 1 | `page-cache/`, `markings/`, `ui/` | The page cache: pages drawn in memory under a budget and saved in OPFS under an epoch, the scheduling of draws (two at once, `now` before `ahead` before `later`, a draw shared by its requesters), and stand-ins for progressive drawing; it knows nothing about files, and is given a `PageSource` to draw from (`cache`, with `_match`, `_budget`, `_memory`, `_scheduler` and `_disk`). What can be drawn on the music, and how (`draw`); generic pieces of the interface: elements (`dom`), menus and dialogs one at a time (`overlay`), asking for a line of text (`ask-text`), toasts |
| 0 | `storage/`, `types/` | The IndexedDB key-value store, with every key in `keys.ts`, all described in `STORAGE.md`; missing DOM types |

**`originals/`** has twenty-six files, each importing only from those before it in `ORDER` in
`originals/order.test.ts`, which holds the order. Two stand-ins that only tests import are
`handles/_fake` (for the handle API) and `drive/_fake` (for Google Drive). The files at the top, in
that order: file names, folders, titles and what happens to files arriving at paths (`path-utils`),
general helpers for walking and writing folders and hashing (`_filesystem-utils`), the public types
(`types`) and those private to the directory (`_types`), what is recorded about each original and
every rule about where its bytes are (`_record-model`, pure), the records in IndexedDB with a copy in
memory (`_record-store`), the bytes of Recently removed, and the removals listed there, files in a
root's own bin included (`removed-fs`), the bookkeeping of one scan of the linked folder with its
duplicate rules (`_folder-scan`, pure; both kinds of root use it), the link under `folder`, on the
device or in Drive, read by the service worker too (`_folder-link`), the linked folder of either kind
(linking, unlinking, its state and root) (`linked-folder`), the bytes of the inbox, which the service
worker fills (`inbox-fs`), pointed to by a record, the library's root and its files, scanning the
linked folder into the records, the library's files worked out from the records, Exports and
start-up tidying (`library-files`), and files held outside the library (`incoming-files`).

**`originals/handles/`** holds the roots that are folders of handles, Volti's own and the linked
one: the stand-in for the handle API (`_fake`), the roots with the file operations on them and the
linked one's scan (`_roots`), the device folder (picking it, asking for access, its root)
(`device-score-fs`) and Volti's own folder in OPFS (`internal-score-fs`).

**`originals/drive/`** holds Google Drive: the Google client given at build time (`_config`), signing
in with PKCE and its tokens (`_auth`), the API requests (`_api`), copies of Drive files' bytes in
OPFS (`_byte-cache`), the stand-in for Drive (`_fake`), the root over a Drive folder, listed by
checksums (`_root`), and the Drive folder (signing in, the picker's folders, its root, the copies
kept) (`score-fs`).

**`originals/read/`** holds reading a source file: everything only about PDFs (`_pdf`: pdf.js,
passwords, decryption, a PDF's music for export) and only about images (`_image`), the open pages of
each original, one set per id for the whole app (`_sources`), and a source file read into an
original that draws through the page cache (`original`).

`styles/` holds the CSS, one file per directory of `src/` whose modules make the elements it styles (`ui.css`, `library.css`, `dialogs.css`, `reader.css` with `reader/_cuts/` and `reader/_tools/`, `face.css`), and `base.css` for the tokens, the resets and whatever two or more directories share; `main.ts` imports them in that order. How to style something, and the tokens and shared parts to use, are in `STYLES.md`: read it before writing CSS.

Other rules, the first also tested:

- A concept has one spelling, in identifiers, file names, CSS classes, comments, docs and the words
  on screen alike; an abbreviation is a second spelling (`thumb` for thumbnail), so there are none.
  `src/vocabulary.test.ts` keeps the spellings the code has retired.
- Prose and labels are British (colour, licence); identifiers and CSS are American (`color`),
  because CSS is. That is one word in two dialects, not two words.
- A browser or library API keeps its own names (`getDirectory`, `FileSystemDirectoryHandle`,
  `pointerType === 'touch'`, Drive's `trashed`, pdf-lib's calls); Volti's own names for the same
  things follow this list.
- Tools are named in prose by their names in the code: the hand, the pen, the highlighter, the
  eraser, text, symbols. Their button labels (Hand, Pen, Highlight, Erase, Text, Symbols) stay,
  since `ToolName` is a key in stored tool settings.
- **Delete** destroys a thing for good (a setlist, a named excerpt, a symbol or its group, a
  gesture and its trials). **Remove** takes a thing out of a list or into Recently removed, where it
  still exists (an entry from a setlist, a cut from the played order, a score's file from the
  library). Labels and identifiers both follow this.

- Only the `store.ts` files, `originals/` and `stored-data.ts` use the kv store, and `storage/keys.ts` names the
  module that reads and writes each key.
- Files that say **Pure** at the top use no DOM and no storage, and are unit tested next to them
  (`*.test.ts`). Most of the rules of the app (`scores/edits.ts`, `scores/excerpts.ts`,
  `setlists/model.ts`, `setlists/layout.ts`) are pure; keep them so.
- A dialog that only one screen opens lives with that screen (`reader/_cuts/_insert-picker.ts`);
  one both open goes in `dialogs/` (`dialogs/add-scores.ts`, `dialogs/score-files.ts`). A feature directory that is
  below both screens may hold its own settings dialog (`face/dialog.ts`).

## The two screens

**The reader** (`reader/reader.ts`) shows the frames and turns them, and takes edits. Around it:

- `_document.ts`, `_documents/`: *what* is read. `ReaderDocument` is what the reader holds: its frames as one strip, and everything about them the rest of the reader asks by frame index (the score of a frame, the frames its cuts are edited among, the excerpt it plays, title, page info, what follows the last frame, where to save and find a place read, the documents before and after, the title menu's rows and the ⋯ menu's items, export). It has four implementations: `ScoreDocument`, `ExcerptDocument`, `EntryDocument` (one entry of a setlist read by score) and `ContinuousDocument` (a whole setlist). They read the setlists from `setlists/live.ts` each time they lay out, and what is known of each score (open, else as last saved) from `_known.ts`, so no document asks what kind of thing is read. What they answer is pure (tested in `_documents/_documents.test.ts`); their menus (`_documents/_menus.ts`) open dialogs.
- `_view.ts`: `ReaderView`, the reader as every part sees it (a slot's score and the frames its cuts are edited among, the slots, the zoom), each read afresh. Every action names the slot of the frame it acts on. The cut editor
  (`_cuts/_host.ts`), the tools (`_tools/_tool.ts`), pointer input (`_input.ts`) and the close-up
  (`_close-up.ts`) each get the view plus the few things they may ask the reader to do.
- The reader (`reader.ts`) joins the parts below and owns the DOM root, the theme before, the wake lock, resizing, opening and closing, the toolbar's state (`syncBar`, which gives the toolbar one view built from the document), the score card, and showing and hiding the toolbar. Each part is a class in `reader/` that owns the state listed, with a host (`<Part>Host`, in its file) listing only what it asks of the reader. The parts form rows: a part holds parts in a lower row and calls what they offer, and reaches any other only through its host. Rows, high to low: `Reader`; `Changes`, `FolderAccess`; `Pager`; `Screen`; `StageZoom`, `ToolDesk`. There is no working score: each tool, the cut editor, the close-up and the loupe ask for the score of the slot they act on. No part reads or writes another's fields.
  - `StageZoom` (`_stage-zoom.ts`): the zoom and the smallest zoom, the view below the toolbar, placing a new screen.
  - `ToolDesk` (`_tool-desk.ts`): the tools, the lend stack, telling tools when they are equipped, unequipped or the selection changes, the selection (found in the ink by identity, ended when its marking is gone), a chrome layer for each tool in each frame (only the active tool shows it), the tools' settings, the tools' buttons' faces, and each tool's host.
  - `Screen` (`_screen.ts`): the frames on the screen as slots, drawn from their pages (stand-ins first, then sharp), the screen of a score that can't be shown, drawing ahead (the screens before and after in the list), the slide a turn makes between screens, and a screen's sequence number, so a newer screen supersedes an older one. A part is a slot like any other, cut off at the stage's edge, but the cut editor decorates whole frames only.
  - `Pager` (`_pager.ts`): the document read and the first frame index on the screen, going to a document and a screen (`go`: it opens the scores on the first screen first, asking for passwords), turning along the document's list of screens (a turn always goes to the next or the previous one, so back undoes forward; going to a frame without turning lands on the screen that starts there), past an end on into the next or previous document (`doc.next()`, `previous()`; a score read on its own goes on to the library's), keeping the scores near the screen open and drawing the next document's first screen ahead, where to go after an edit (`relayout`), and giving the screen its plan (`ScreenPlan`: the frames, their strip layout, the first frame, each frame's open score or why it has none, what fills the empty stretch, the page info). `_landing.ts` (pure, tested) works out whether an edit moved the music and which screen then shows. A screen may hold frames of several scores, each drawn, written on and cut in its own.
  - `Changes` (`_changes.ts`): taking an edit made on a slot's frame (`Changes.commit(slot, state, focus)`: its undo step from `LiveSetlists.editScore`, saving, showing it), the eraser's sweep as one undo step, and undo and redo, each entry holding the place the edit was made.
  - `FolderAccess` (`_access.ts`): whether what is read can be read from its files, and asking for access to the scores folder from a tap.
  A tool (`_tools/_tool.ts`, `Tool`) has its button's face and panel, which markings are its own (`ownsMarking`), what a press does on the music, its chrome (`drawChrome`, `isChromeAt`) and its own state: Text its typing field and ghost, Symbols the library and current symbols. `makeTools` (`_tools/_tools.ts`) makes them for one reader, each with a host of its own (its layers, its button's face). A tool never asks whether a press is a finger or the stylus: only `Input` does, for palm rejection and the stylus's eraser button.
- `Input` decides who gets a press in this order: an open menu is only closed; chrome marked `data-own-presses` (the delete button, the typing field) keeps its presses; a tool that suppresses `allPresses` (Text while typing) takes them; palm rejection; a second finger pinches, unless the tool suppresses `pinching` (it holds a marking); cut tabs; page turns at the sides, with every tool and the stylus (`turnFor`); with the toolbar hidden only a tap in the middle; the stylus's eraser button lends Erase for the press; selecting, unless the tool suppresses `selecting` (Pen, Highlight, Erase): the active tool's chrome (`isChromeAt`), else the nearest marking some tool owns within 12 px (`markingAt`, by `hitDistance` from `markings/model.ts`), selected, which lends its owner, else a selection only ends; then the tool's `start`, and the hand tool's when it declines. `_route` (tested) is the order once the pointer is known to be a single press.
- The hand tool (`_tools/_hand.ts`) is the tool when no other is equipped by its button, and has no button: a press pans, a tap hides or shows the toolbar, a long press opens the cut menu while Cuts is on.
- Lending (`_lending.ts`, `LendStack`): the tool equipped by its button is at the bottom; selecting a marking lends its owner, and the eraser button lends Erase for its press. The toolbar lights the active tool, the one on top of the stack. A tool is equipped when it goes on the stack and unequipped when it leaves it (`onEquipped`, `onUnequipped`); being covered by a lend is neither.
- The toolbar is one row or two, decided in code (`barRows` in `_bar-rows.ts`, from what `Toolbar.fit` measures) and set as `one-row` on `.bar`: one when everything fits or the screen is short, else two; the back arrow and ⋯ stay at the ends of the first, and the tools scroll sideways when they must. The reader sets `--bar-h` from the toolbar's size as it changes.
- The pages sit under the toolbar and are moved only by `drag` and `pinch` (`render/zoom.ts`), which keep or increase how much of the screen is in the view below the toolbar; a new screen is placed by `placeFresh`.
- The reader sets `data-theme="light"` on the document while it is open and puts the app's theme back when it closes, so every colour token takes its light value.
- Each tool's settings for new markings (colours, text's font and background) are one `ToolSettings` (`markings/tool-settings.ts`), kept in the kv store under `tool-settings`; the `ToolDesk` holds them, and tools read and change them through `host.settings()` and `host.setSettings`.
- A tool sets its button's face (`host.setButtonFace`, a `ButtonFace` from `_tools/_faces.ts`), and the toolbar draws it again only when its `key` changes. Text and Symbols show a `Look`: the selected marking's, else the settings'; each applies a choice from its panel to the selected marking, the settings and (for symbols' background) the library symbol.
- The Symbols panel (`reader/_tools/_symbol-panel.ts`) is the library (tap to pick, drag to arrange through `moveSymbol` in `markings/symbol-library.ts`) beside the symbols' settings; the Symbols tool (`_tools/_symbol.ts`), which owns the library, keeps each group's current symbol and the tool's symbol in place across a move (`moveSymbolTo`).
- A placing tool (`reader/_tools/_placing.ts`) shows a `ghost` under a pressed finger that has moved on empty music, on whichever slot is under it (`slotUnder`, `reader/_slots.ts`), and places on lifting over a slot. Text's ghost is "Ag", shaped ahead by Text (`prepareGhost`, `_tools/_text.ts`), which also owns its typing field (`_tools/_typing.ts`, moving the music through `host.lift`).
- `reader/_loupe.ts` draws the loupe from the slots' canvases; `_placing.ts` shows it on every drag (placing, move, resize), given the finger's screen point that `Input` passes to `ToolPointer.move`. The loupe asks `draw` for the music around the finger at its own magnification (one region per slot at a time, up to 2048 px across) and draws the ink sharp itself.
- A long press on a tool's button (`ui/long-press.ts`) opens that tool's panel when it has one (`showPanel`; `reader/_tools/_tool-panels.ts`, with rows from `reader/_tools/_swatches.ts`); a tap still picks the tool.
- Every page turn, from a tap, a key, a pedal or a face gesture, goes through `act` and the 100 ms gate (`_turn-gate.ts`, `gateTurn`). With the toolbar hidden, a button at the top right (`face/face-button.ts`) watches the front camera (`face/watcher.ts`) for the gestures defined in the Face gestures dialog (`face/dialog.ts`, opened through `dialogs/face-gestures.ts`), where each is recorded and fitted; `_face-watch.ts` decides when watching is on, and `face/button-status.ts` what the button shows.
- `_toolbar.ts` builds the toolbar, which shows what `sync(view)` gives it (the title in parts, the page info, the ⋯ label, the continuous button's state) and is made before the tool desk; `_toolbar-menus.ts` shows the document's menus below its buttons; `_title-menu.ts` shows the title menu's rows, with the controls that change a setlist's entries and a score's named excerpts; what those do is in `_documents/_menus.ts`.
- `_open-scores.ts` opens each score (by id) when it is near the one read and drops it when far, and says how it stands (`status`); `_known.ts` is what documents know of scores not open; `_history.ts` keeps undo. Saving scores and setlists together (a change stays to be saved until a write of it succeeds) is `setlists/_saver.ts`.
- An edit is a function from `State` to `State` (`scores/edits.ts`); whatever makes it calls
  `Changes.commit(slot, state, focus)`, which records undo, carries the edit through `LiveSetlists`,
  saves and redraws.

**The library** (`library/library.ts`) holds what it has read (the folder, its files, setlists,
saved scores) and opens the reader. It follows `libraryFiles`, which works its files out from the
records, so every change Volti makes shows without a scan; it scans (`scanRoot`) only where the
folder may have changed outside Volti, or the root changed: opening, coming back after a while,
Check for new scores, linking, unlocking, unlinking and access allowed. It is the `LibraryHost` (`_host.ts`) for the parts that show
it: `_folder-banner.ts`, `_setlists-section.ts` and `_scores-section.ts`, which only show the data and
ask the Library to change it (`change`, `update`, `refresh`).

## Pages and screens

How the reader lays frames out and turns them (`render/strip.ts`, the pager and the screen):

- A frame is shown at its **fitted size**: it may shrink from its full size to fill a share 1/n of
  the stage along (gaps included), n no more than the document's number of frames and no frame
  shrinking below the smallest scale. Each frame decides its own size from its own shape, so a page of
  a two-frame document never shrinks to a third, a document of one frame is at full size, and frames
  never grow to fill a share. Frames sit centred across, 6 px apart along (`GAP`, `render/screen.ts`).
- When every frame fits at once the strip is centred along too and the document has one screen;
  otherwise each screen's first frame is flush with the stage's leading edge and what is left shows
  the next frame's part.
- A document has one **list of screens**, worked out from its frames, the stage's size, the smallest
  scale and Advance alone; nothing else (the screens shown before, how the reader got there) decides
  where a screen starts. It starts at the first frame. With Advance Page the next starts at the next
  frame; with Advance Screen at the first frame that isn't whole on this one. The list stops at the
  first screen on which the last frame is whole, so the last screen may be partly empty.
- Turning goes to the next or previous screen in the list, so back always undoes forward. Past the
  list's ends it goes to the next or previous document (`ReaderDocument.next()`), or nowhere.
  Every way of turning goes through the turn gate.
- Going to a frame without turning (opening, resuming, the title menu, after an edit that moves the
  music, a resize, changing Advance or the smallest scale) shows the screen that starts at that
  frame, else the last screen that starts before it, and lands on the first frame the reader was
  showing. None of these slides.
- A turn **slides** the strip along over the slide time (`slide-ms`, 0 to 1,000 ms; 0 and reduced
  motion don't slide). A turn while a slide moves finishes it at once and starts its own. The turn
  is taken when it starts, not when the slide ends.
- A continuous setlist is one document whose strip holds every entry's frames: its list of
  screens, turning, landing and drawing ahead work on the whole strip, and the title, the score
  card and the page info follow the current entry (the page info counts only that entry's whole
  frames on the screen). Every frame belongs to its entry's score, and everything done to a frame
  (markings, the eraser, selections, the cut editor) is done in that score; undo and redo take back
  edits in the order made, whichever scores they were in. An entry whose layout isn't known yet
  (a password never given, a locked folder) makes the mode unavailable until it is.
- The mode is `Setlist.continuous`, stored with the setlist, kept by Duplicate, and not an undo step.
  The toolbar's button beside Advance ("Play as one score") is the only place it is set; exporting
  a setlist doesn't depend on it. Pages kept offline (`offline/pages.ts`) are drawn at the widths the
  strip gives in the setlist's mode, and depend on the smallest scale, not on Advance.

## Recipes

**A new kind of marking** (a post-it, say): add it to the `Marking` union in
`markings/model.ts` and pick it out in `behaviour()`; give its `_KindBehaviour` in a file of its own
beside `stroke.ts` and `placed.ts`; add a tool to make it (below). Which cuts show it, the eraser, drawing and exporting then
work for it, through `markings/model.ts`.

**A new tool**: a file in `reader/_tools/` exporting a function from its host to a `Tool` (its name in
`ToolName` and `TOOL_LABELS` in `_tools/_tool.ts`, its button's face through `host.setButtonFace`, and
what `start` does for a press, from going down to lifting), a line in `makeTools` in `_tools/_tools.ts`,
and its place in `TOOLBAR`: its button then appears in the toolbar. A tool that places markings
whole is `placingTool(host, spec)` (`_placing.ts`), given what it places, its ghost, what a second tap
does and what a resize sets (`_symbol.ts`, `_text.ts`). A tool changes the score by calling
`host.commit` with a new state.

**A new edit to the cuts**: a pure function from `State` to `State` in `scores/edits.ts`, with a
test in `edits.test.ts`; then a menu item that calls `host.commit` with it, in `reader/_cuts/_menus.ts`.
Excerpts and named excerpts follow it by themselves, but check `followEdit`'s cases in `scores/excerpts.ts` if it
moves cuts in a new way.

**Something another directory needs**: drop the underscore from its name (and from its file's, if
the file is `_`-prefixed), and import it from the file where it is defined.

**Something new to store**: a key in `storage/keys.ts`, saying what it holds and which module uses
it, and the loading and saving in that module's `store.ts` (or in `originals/`); and in `STORAGE.md`.
A change to what is already stored adds a step: raise `DATA_VERSION` in `src/stored-data.ts` and add
the step from the version before to `STEPS`, a function that brings the whole store up (run again
after failing partway, it finishes what is left). The steps run at start-up, on the start screen,
before anything else reads the store; after them, the code reads only the new form.

**A toolbar button** that isn't a tool's: a button in `reader/_toolbar.ts` (and its state in `sync`),
an action in `ToolbarActions`, and what it does in `reader/reader.ts` or the part it is about (`ToolDesk`, `Changes`, `Pager`, …) or, for a menu or dialog,
`reader/_toolbar-menus.ts`.

**An item in a library menu**: a setlist's `⋯` menu is `setlistMenuItems` in `dialogs/setlists.ts`
(used by both screens), its entries' `⋯` menus are in `library/_setlists-section.ts`, and scores'
and named excerpts' `⋯` menus are in `library/_scores-section.ts` (and `reader/_documents/_menus.ts`,
`scoreItems`, for what the reader reads; both get "Add to …" from `addToSetlistItems` in `dialogs/setlists.ts`).

**A dialog**: `ui/ask-text.ts` for one that asks for a line of text; otherwise `showDialog` from
`ui/overlay.ts`, filled with `el`, `button`, `icon` (and the icon paths beside it) and `buttonRow` from `ui/dom.ts` and `ui/overlay.ts`.
It goes with the screen that opens it, or in `dialogs/` when both do.

**Styling a new element**: reuse a shared part from `styles/base.css` (a button, a toggle with
`aria-pressed`, a field, a chip, an icon), then the tokens for spacing, text, corners and
colours; add CSS of its own only for where it sits, in its directory's style file. `STYLES.md`
says which part and which token is for what.

## Checking a change

`npm test` runs the unit tests and `layers.test.ts`; `npm run build` type-checks and builds. `npm test` also checks the
styles against the tokens (`styles/styles.test.ts`). Then
try the change in the app (`npm run dev`), on a tablet where it matters: the manual checks waiting
to be done are in `TODO.md`.
