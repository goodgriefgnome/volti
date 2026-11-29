# Manual checks

Things to try on the tablet, grouped so each group can be done in one go. Some groups need
DevTools (Application → IndexedDB → `volti-scores` → `kv`) to watch the records.

- **The reader document** (a tablet, or a narrow Chrome window):
  - **Lone score.** Open a score from the library and turn to its end. One more turn opens the
    library's next score at its first screen, with no "Tap again". Turn back past its start: the
    previous score opens at its last screen. At the library's last score: "This is the last score."
  - **Named excerpt.** Open a named excerpt. Its title shows "Kyrie · Title". Turning stops at its
    ends. From the title menu, Whole score reads the whole score.
  - **Setlist by score.** On an entry's last screen, the empty stretch says "Next" and the next
    entry's title. Turning goes into the next entry, and the score card shows "2 OF 5". The title
    says "2/5 Title". The page info counts that entry's frames.
  - **Continuous.** Turn a setlist continuous. Frames of two entries share a screen. The title and
    card follow the screen's first frame, and the page info counts only its entry. Write on the
    second entry's frame: the ink goes into that score, and Undo takes it back. Edit cuts on the
    second entry's frame with Cuts on.
  - **Never opened.** Add a score that has never been opened (with no password) to a continuous
    setlist. It shows its real frames at once, not one blank frame.
  - **No layout.** Add a password-protected PDF that has never been opened to a setlist, and set it
    continuous. On opening, it reads by score, and the continuous button shows disabled. Give the
    password on reaching that entry: the mode doesn't change until you press the button again.
  - **Toggling.** Toggle continuous on a frame in the middle of the third entry: the same frame
    shows after the switch, both ways.
  - **Resuming.** Read a score you've never edited to page 3, go back, and open it again: it opens
    on page 3. Do the same for a setlist entry and for a named excerpt.
  - **Edits reach other setlists.** Put the same excerpt of a score in two setlists. Read one and
    remove the excerpt's first cut. Go back and open the other setlist: its entry starts at the
    next cut. Undo in the first (reading it again) puts the cut back in both.
  - **Menus.** The ⋯ menu shows a score's, an excerpt's or a setlist's items, as before. In a
    setlist, move, remove (with Undo) and add an entry from the title menu, and rename, duplicate,
    archive and delete the setlist.
  - **Offline.** With a continuous setlist, let the offline ring finish. Go offline and read it
    through: every page is sharp, with no stand-ins left.
- **Ink on the page and passes:**
  - Open the app for the first time after updating: "Updating your scores…" shows briefly, then the
    library. Each score's markings are where they were; on a page played twice, markings drawn on
    only one of its cuts now show on both.
  - Pages inserted earlier with their markings copied show each marking once, not twice.
  - Drag a cut's bottom edge up past a symbol: it disappears; drag it back: it is there again. Do
    it with two cuts of one page (shrink one, grow the next): the symbol shows on the other cut.
  - Remove a cut with markings: no "archived" message; insert the page again: the markings are
    there.
  - Insert a page that is already played: the pass row offers 1 and 2 (new), 2 picked. With Cuts
    on, both cuts' top tabs say their pass; with Cuts off, nothing does.
  - Change a cut's pass with Pass…: the tab and the markings it shows change.
  - Select a symbol on a page played twice: "This time only" shows, off. Turn it on: the symbol
    goes from the other pass's cut. Undo: it is back. On a page played once it does not show.
  - Move a "this time only" symbol onto a cut of the other pass: it now belongs to that pass.
  - Export the score as a PDF: each cut has the markings it shows on screen.
- **Picking a symbol in the Symbols panel with a symbol selected:**
  - Select a placed fermata while the tool's symbol is something else, and open the panel: the
    fermata is lit, as on the button.
  - Pick another symbol: the selected one becomes it, at the same place, the same size relative to
    its symbol, its own colour and background, still selected; the tool's symbol is now it.
  - Add one through + with the symbol selected: the selected one becomes the new glyphs.
  - Undo: the fermata comes back. With nothing selected, picking only changes the tool's symbol.
- **Highlights and backgrounds multiply over the music:**
  - A highlight over notes leaves them black: in the reader, zoomed in (after the sharp close-up
    comes), in the loupe while dragging a marking, and in the Excerpt picker's thumbnails.
  - A box behind text shows the staff lines through it.
  - A red pen line over a note is red, not darkened; the white edge round a placed glyph stays white.
  - Draw a highlight live: the notes stay black under it as it is drawn.
  - The exported PDF looks the same as the screen.
- **The loupe shows at the press, and doesn't stall** (on a scanned score and a vector one):
  - With Symbols, press on a placed symbol, and on empty music with nothing selected: the loupe is
    there as soon as the finger touches (the ghost in it, for empty music), before any move.
  - With a marking selected, press on empty music: no loupe until the finger moves.
  - Lift after a tap: the loupe goes. Drag: it follows the finger smoothly, with no stalls.
  - Stop the finger: the music in the loupe turns sharp shortly after (about 150 ms, and the
    drawing). Move again: it follows at once, softer, and sharpens again when you stop.
- **A picked button stands out** (in the reader, light theme):
  - In Pen's colours, the Text panel and the Symbols panel, the picked colour, shape and symbol
    are white with a 2 px blue ring, plain to see at a glance; the others show the menu's
    off-white, and nothing else looks picked. The Font dropdown stays a white field.
  - On the toolbar, the active tool and Cuts (when on) have the same blue ring, and their icons
    keep their colour.
- **The loupe's magnification from the score's symbol size:** placing a staccato dot, a fingering,
  *pp* and text on a whole screen, the loupe shows the staff at the same size each time (about
  half the loupe's height), with the marking on it at its size relative to the staff. Zoomed in, a
  marking shows no bigger relative to the staff than before, and the loupe is never smaller than
  the screen.
- **The loupe centres on the middle of the marking:** drag a long word and *cresc.*: the loupe
  shows the marking's middle (where the finger holds it), not its left end. New text ("Ag") still
  starts at the finger.
- **Menus on the bar's off-white** (in the reader, light theme):
  - The Symbols panel, the Text panel, Pen's colours, the title menu and ⋯ all have the same
    off-white background as the bar. Hovering or focusing a button there is a faint grey.
  - In the Symbols panel, each symbol in a group is a separate tile with a thin border.
  - A dialog (Edit library…, the glyph picker) is still white.
- **A long press makes the tool the tool:**
  - With no tool, long-press Pen, Highlight, Text, then Symbols in turn: each becomes the tool
    (lit; for Symbols, the last symbol picked) and its panel opens.
  - Long-press the button of the tool already active: its panel opens, and it stays the tool (it
    is not put away).
  - Select a symbol under Symbols, long-press Text: it is the tool, the symbol is deselected, and
    the panel shows the settings for new text. Choosing a setting in a panel doesn't change the
    tool.
- **Reordering groups in the Symbols panel** (a grip at each group's left edge, not on Recent):
  - Drag a group by its grip up or down: a line shows where it would go; let go: it is there.
    A press on a symbol still picks or drags the symbol, not the group.
  - With Symbols as the tool, move the tool's group, and groups around it: the tool's symbol stays
    lit and the button shows the same symbol. Pick a non-first symbol in a group, move that group:
    the long press on the Symbols button, and the next tap on it, still give that symbol.
  - Edit library… shows the new order.
- **The Symbols panel stays open on a pick:**
  - Tap a symbol in the panel: it is the tool and is lit, and the panel stays open; tap another:
    that one is lit instead. The settings beside the library follow the symbol picked.
  - Tap outside the panel: it closes. **+** and **Edit library…** still close it.
- **Selecting with no tool** (toolbar showing, no tool lit):
  - Tap a placed symbol or text: it is selected. Tap it again: a symbol goes to the next in its
    group, text opens for editing. Tap another marking: that one is selected.
  - Drag a marking, or the selected one's corner: it moves or resizes, with the loupe.
  - With one selected, tap empty music: only deselected, the toolbar stays. Tap again: the toolbar
    hides.
  - Press on empty music and drag: the screen pans, and the selection stays.
  - Choose a tool (and back to none): the selection ends. Pen, Highlight and Erase still draw or
    erase on a tap.
- **Selecting another marking** (with Text or Symbols as the tool):
  - Select a symbol, then tap another marking: that one is selected, not deselected.
  - With one selected, tap empty music: only deselected, nothing placed.
  - Tap the selected one: a symbol goes to the next in its group, text opens for editing.
- **The loupe** (marking tools, stage 8):
  - Placing, moving and resizing a symbol: a round loupe above the finger, the staff about 64 px
    tall in it, centred on the symbol; near the toolbar it moves beside the finger.
  - Zoomed far in, the loupe shows the symbol at its size on screen, not smaller.
  - (Stage 9) The music in the loupe is sharp after a moment, and stays so as the finger moves
    on, also across to the facing page; the ink in it (the symbol being dragged) is sharp at once.
- **Placing by dragging** (marking tools, stage 7):
  - Press on empty music with Symbols: the symbol shows under the finger; drag it onto the facing
    page and let go: placed there. Drag it off the pages (onto the grey stage) and let go: nothing.
  - With Text: "Ag" follows the finger in a bluish tint; let go: the typing field opens there,
    empty.
  - With a marking selected, press and drag on empty music: it is deselected and the ghost follows.
- **Selecting** (marking tools, stage 6):
  - Place a symbol: it isn't selected. Tap it: selected. Tap it again: the next in its group, and
    the next placed is that one too.
  - With a symbol selected, tap empty music: it is deselected and nothing is placed. Tap another
    marking: only deselected.
- **The Symbols panel** (marking tools, stage 5):
  - Long-press Symbols: the groups in boxes, Recent under its heading, only the tool's symbol lit.
    Tap one: it is the tool (see the next group).
  - Drag a symbol within its group: it goes where dropped. Drag one to another group, to Recent,
    and to the dashed box (only there while dragging): a new last group.
  - Drag the last symbol out of a group: the group is gone. Drag a ninth into Recent: the oldest
    goes.
  - Drag the tool's symbol elsewhere: it is still the tool.
  - Add groups in Edit library until the panel is taller than the screen: the library side
    scrolls, the settings stay.
  - There is no second row for any tool.
- **Text and Symbols settings** (marking tools, stage 4):
  - Long-press Text: Font, Colour, Background. Pick a box: Background colour appears. The T on the
    button shows the font, colour and box.
  - Select a text marking: the T shows its look; change its colour in the panel: the marking
    changes, and new text gets that colour too.
  - Select a symbol and give it a box in the Symbols panel: the next time that symbol is placed it
    has the box; another symbol doesn't.
  - The second row shows only with Symbols as the tool, and has no Font, Colour or Background.
- **Pen and Highlight colours** (marking tools, stage 3):
  - Long-press Pen: its swatches, Default first with a dashed ring. Pick red: the bar under Pen is
    red, and Pen draws red. Tap Pen: it's picked or put away as before.
  - The same for Highlight, with Default, yellow, green and pink.
  - Long-press a group button in the second row (still there): its symbols menu opens as before.
- **Tool settings kept** (marking tools, stage 2):
  - Choose red for Pen, close the reader and Volti, open them again: Pen is still red.
  - A new highlight is light blue (Default) and the notes under it stay black. An old yellow
    highlight is now strong yellow.
  - Change the Marking colour in the library: Pen on Default draws in the new colour; old strokes
    keep theirs.
- **The light reader** (marking tools, stage 1):
  - With the app in dark mode, open a score: the reader is light, and so are ⋯ and the title
    menu. Close it: the library is dark again.
  - The toolbar is off-white; a pressed tool is white with a thin ring.
  - The title and the page info are on two lines, starting at the same edge.
  - At about 600 px wide (a small tablet in portrait, or a narrow browser window), the tools are
    on a centred second row and Cuts is only its icon. At 700 px and wider, one row.
  - The side bands, their triangles, the hidden-toolbar back arrow and the cut tabs are all
    visible on the light stage.
- **Adding to a setlist is instant** (Drive folder linked, scores never opened on this tablet):
  - From a score's ⋯ menu, Add to “…”: the score shows in the setlist, with the toast, at once,
    while it downloads.
  - Add scores, several ticked, then Add: the dialog closes at once and they all show in the
    setlist. Tapping Add several times quickly adds them once.
  - Two ticked that both have passwords not known yet: both show in the setlist, then each password
    is asked for in turn.
  - The setlist's ring turns to an empty saving ring at once (tap it: "Getting its scores to save
    for offline."), fills as the new score's pages are saved, then shows the tick. In airplane
    mode afterwards, the score opens from the setlist: its PDF was kept on the tablet.
  - The same from a setlist's reader (title menu › +).
- **A PDF that opens without a password is marked checked by any read:** with a setlist holding a
  PDF not opened since PDFs stopped going through pdf-lib, restart Volti and wait for the setlists'
  pages to finish saving; then open that score from the library: it opens without the first-open
  lag.
- **Reading PDFs without pdf-lib:** open a large unencrypted PDF that isn't saved yet: its first
  page shows noticeably sooner than before.
- **Protected PDFs** (with a password, or encrypted without one):
  - No lock icon anywhere.
  - A PDF with a user password asks for it the first time it is opened, previewed in the incoming
    screen, or added to a setlist (from a score's ⋯ menu or Add scores, just after it shows in the
    setlist; Cancel leaves it in, and the setlists section says it needs its password); a wrong
    one asks again, saying so. Close and open it again, and after a restart: not asked.
  - One encrypted with only an owner password (it opens in Chrome without one; it may only stop
    printing): no password is asked, and it shows.
  - Ones from Acrobat (often AES-128, even when they only stop printing) and ones with a password
    open sharp.
  - A setlist with an encrypted PDF never opened: the setlists section says it needs its password;
    opening the score asks for it, and then its pages are saved.
  - Exporting: password-protected and Acrobat ones export at "Original quality". One whose
    encryption pdf-decrypt doesn't know (if one is at hand) exports with its pages drawn as sharp
    as in the reader, and the dialog says it was rasterized.
- **Exporting:**
  - With no folder linked, it goes to the share sheet. With a folder linked, it goes into Exports,
    and asks for write access when Export is tapped if it isn't allowed yet.
  - Open an export in another PDF app (Acrobat, Xodo, the browser): the pen (thicker where pressed
    harder) and highlighter (notes under it still black) look as in Volti, and the app lists them
    as annotations it can hide or delete.
  - Plain PDFs and photos export at "Original quality" (protected ones: see Protected PDFs). A
    turned JPEG says it was recompressed.
- **Starting with no folder linked** (a fresh install, or after unlinking):
  - Add two PDFs with Add PDFs. The incoming screen shows each file's pages (pinch and drag), its
    name and folder (and one folder for all), and New, Already in the library (left out, saying
    where), or a path taken (another name or folder, or Replace).
  - They go at the top of Volti's own folder, with two `original:` records whose `where.kind` is
    `internal`. Opening one gives its record `aspects`. No Added badge anywhere.
  - Move and rename them.
- **Linking a folder** (straight after the group above):
  - Link a folder holding one of the same PDFs, one new one, and one whose name matches a
    different file in Volti's own folder.
  - The scores in Volti's own folder move into it at their paths (in the Files app too). The one
    the folder already has is dropped: its record becomes `folder`, and its file is gone from OPFS
    `library/`. The one whose name is taken opens the incoming screen. Leave it out: the library's
    ⋯ menu offers "Move the score left in Volti…" to open it again.
  - On a big folder, the library shows at once with the scores already known, and new ones appear
    one by one with "Reading new scores: n left…". Each is hashed once: reload, and nothing is
    hashed again.
  - Rename and move a score from the app: its `path` changes, and nothing is hashed again.
  - Duplicates: copy a PDF in the folder under another name. The library shows it once, and the
    record keeps the old path. Delete the original copy and check the folder: the record moves to
    the copy's path.
  - Add a PDF to the folder in the Files app, and switch back to Volti after half a minute or more:
    it appears without asking.
  - Unlink: the library is empty. Relink the same folder: scores, markings and setlists are back,
    and nothing is hashed again. Link a different folder: the old folder's records become `gone`.
- **Sharing from another app** (Android):
  - Share a PDF while Volti is closed. Its record is `inbox`, with bytes in OPFS `inbox/`. Open
    Volti: the incoming screen shows it. Cancel: it's in Recently removed. Share it again: it's in
    the inbox again, and `removed/` no longer has it.
  - Share a PDF the library has: nothing changes, and no inbox entry appears.
  - With no folder linked, a shared file goes at the top of Volti's own folder. With one linked, it
    goes at the top of the folder (in the Files app too).
- **After a restart, before tapping Allow access** (folder linked):
  - The library lists the folder's scores from their records.
  - Shared files wait, and are added once Allow access is tapped.
  - These each ask for access themselves: opening a score, adding a password-protected one to a
    setlist, opening one for a dialog (Add excerpt), and renaming or moving one. Refusing says so.
    Allowing goes on, and the library reads the folder again.
  - Play a setlist whose pages are saved: it opens without asking. Turn the tablet: its pages show
    soft, from the saved ones. Edit cuts and Export ask for access, and Allow access redraws
    sharp.
  - The storage view shows Setlist pages and Page cache as two parts.
- **A setlist with a score whose file is gone** (delete one score's PDF in the Files app, then
  check the folder): rotate the tablet while playing the setlist. The gone score's pages show
  soft, from the saved ones. "Not saved for this screen" shows only for a page with nothing saved
  at all.
- **Symbol markings** (placing symbols from the starter library), on the tablet with a score open
  and the toolbar showing:
  1. Tap **Symbols**: a second row shows two groups, 1 and *pp*. The toolbar's height grows with
     it and the page-turn bands start below it.
  2. Tap the 1 button: it is pressed. Tap the music: a 1 appears where you tapped, with its box
     and handles. Tap the 1 button again: it shows 2. Tap the music elsewhere: a 2 appears, and
     the 1 loses its box.
  3. Tap the 2 on the music: it turns into 3, then 4, 5, 1. Undo steps back through each.
  4. Long-press the *pp* button: all six dynamics show; choose *mf* and place it. It is bigger
     than the fingerings in proportion to Bravura's own sizes (both at scale 1).
  5. Resize a fingering by a corner, then place another: it comes at the new size. Resize from
     each corner: the opposite one stays put.
  6. Drag a symbol into another cut and to another system; cut edits (split, merge, archive) keep
     it with its music.
  7. Choose the red swatch with a symbol selected: it turns red, and the tool is still the symbol.
  8. Zoom in: symbols are sharp in the close-up, and their halo shows where they cross staff
     lines.
  9. Use the pen: in the side bands it turns the page while a symbol is the tool; with Pen it
     writes as before.
  10. Erase a symbol with the eraser; delete one with its button.
  11. Export the score as a PDF and open it in another PDF app: each symbol is a Stamp annotation,
      looks as it did in Volti, and can be hidden or deleted.
  12. Airplane mode, the app reopened: the Symbols row still works, and placing still works (the
      font and fontkit came from the offline copy).
  13. Hide the groups with **Symbols** while a symbol is the tool: the row still shows (the
      spec's second row), and placing still works.
  14. Plan 2, the library editor and glyph picker: the row now shows the two groups, then **+** and
      **Edit library…**, and no ad-hoc group yet.
  15. Tap **+**: the picker opens on Bravura with every glyph. Scroll to the end: glyphs draw as
      they come into view, without stalling.
  16. Search "fermata": only fermatas show. Tap one: it appears in the characters and the preview,
      and its name shows under the grid. Tap **Place**, then the music: the fermata is placed, and
      the ad-hoc group shows it after the groups.
  17. Place nine different ad-hoc symbols through **+**: the ad-hoc group's long press shows the
      newest eight.
  18. Long-press the ad-hoc group, tap **To group**, choose the fingerings: the symbol moves to the
      end of the fingerings, and is gone from the ad-hoc group.
  19. Through **+**, pick fingering 3 (already in a group): the tool becomes the fingerings' 3, and
      the ad-hoc group doesn't change.
  20. **Edit library…**: the groups show. Add a group, add a symbol to it with **Pick glyphs…**:
      "fingering4", "fingeringSubstitutionDash", "fingering5", then **Use** and **OK**: it is in the
      new group, and the toolbar shows it.
  21. Change that symbol's scale to 0.7: the preview shrinks beside fingering 1; placed ones don't
      change, newly placed ones are smaller.
  22. Move the dynamics group up (the ⋯ button of its row); delete a symbol; delete a group with
      symbols (it asks first). Placed symbols stay, and the deleted ones no longer cycle.
  23. Export a score with fingerings and open it in another PDF app: the stamps' comments read
      "fingering4" and so on, not boxes.
  24. Airplane mode, the app reopened: the picker's search still works (the names came from the
      offline copy), and the editor still makes symbols.
- **Backgrounds and default colours** (plan 4), on the tablet with a score open:
  1. In the library, Volti menu, **Marking colours…**: set the marking colour to dark red. Open a
     score: every symbol and text without a colour of its own is dark red; ones recoloured with a
     swatch, and pen strokes, are not. **Built-in** sets it back.
  2. With a symbol as the tool and a fingering selected, tap the **Default** swatch: it takes the
     default colour, and the Default swatch is pressed. With Pen as the tool, the Default swatch
     doesn't show.
  3. With a fingering selected, tap the box: a light blue box shows behind it, the staff lines
     darkened through it, not covered; the halo still shows round the glyph. Tap tag right: it
     points right, its point shorter than a 45° one. Tap none: it is gone. Undo steps back through
     each.
  4. Tap Text, choose tag left, and type "a tempo": it is placed with a tag pointing left. Type
     another: it has one too. Choose none: the next has none.
  5. Tap a text's tag just beyond its letters: it selects. The selection's box and corners include
     the tag; resizing scales it.
  6. The eraser takes a marking when it touches only its background.
  7. Cycle a fingering with a box: the next one keeps the box.
  8. In the library editor, give the 1 a box with its own yellow colour: the preview shows it. Place
     a 1: it has the yellow box. Change the library's 1 to no background: the placed one keeps its
     box.
  9. In **Marking colours…**, set the background colour to pink: boxes without their own colour are
     pink, the yellow one isn't.
  10. Export a score with backgrounds and open it in another PDF app: the boxes and tags show as in
      Volti, the music darkened through them, and go with their annotations when hidden or deleted.
- **Scanning the linked folder by names first** (folder linked):
  - Restart, allow access, and open a score at once: it opens in about the time it takes once the
    library has settled, not several seconds more.
  - Add three PDFs to the folder in the Files app, and come back to Volti: "Reading new scores"
    counts them down, and they appear.
  - Rename a PDF in the Files app, and come back: it shows under its new name, with its cuts and
    markings.
  - Delete a PDF in the Files app, and come back: it is gone from the library (its setlist entries
    say so).
  - Replace a PDF in the Files app with a different file of the same name, and come back: a moment
    after the library shows, the score changes to the new file's (its old cuts and markings aren't
    on it).
  - Unlink, then link the same folder: everything is back, and nothing is hashed again.
- **The toolbar redesign: the pages under the toolbar:**
  - Open a score; tap the middle: the toolbar shows and the pages don't move.
  - With no tool, drag down: the top of the page comes out from under the toolbar and stops when
    its top meets the toolbar. Drag up: it goes back, and stops at the screen's bottom edge.
  - Pinch out: the pages shrink until they fit below the toolbar, and no further. Pinch in, then
    drag: nothing moves past the screen's edges.
  - Turn the page with a side band: the next page shows whole below the toolbar, centred. Turn
    back: the same.
  - Tap the middle with no tool: the toolbar hides and the page is at full size again.
  - In a setlist, turn past the end of a score: the next score's first page shows whole below the
    toolbar.
  - Rotate the tablet with the toolbar showing: the page shows whole below it.
  - There is no **Fit page** and no hide button.
- **The toolbar redesign: Cuts:**
  - Tap **Cuts**: the tabs show and the pages don't move. Drag down to reach the top tabs; drag one:
    the cut changes. Tap a tab: nothing happens. Press and hold the music with no tool: the cut menu.
  - With Pen on and the cuts showing: drawing works; a press on a tab drags the tab.
  - Remove a cut with markings, then press and hold: **Insert** lists it, and has **Delete archived
    cuts…**. There is no **Archived** on the toolbar.
- **The toolbar redesign: the title menu, for getting around:**
  - In a setlist, tap the title: its entries, the current one highlighted. Tap another: it opens.
  - In a score: **Whole score** highlighted, then its excerpts. Tap one: it reads that excerpt; tap
    the title again: that excerpt is highlighted; **Whole score** goes back to the whole score.
  - There is no **Scores** button.
- **The toolbar redesign: the title menu's controls:**
  - Drag an entry by its grip: it moves; the menu stays open with the new order.
  - Swap on another entry: the excerpt picker for it; pick cuts; the menu comes back with its
    excerpt's name.
  - Bin on the current entry: asked first; **Remove** goes on to the next entry, and the menu
    comes back with that entry highlighted; **Undo** in the toast puts it back.
  - **+**: Add scores; the added ones are at the end, and the menu comes back.
  - Swap on an excerpt: the picker with its name; change the name and the cuts: both change, and a
    setlist that played it plays the new cuts.
  - Bin on the excerpt being read: asked first; then the next excerpt is read.
  - **+** in a score: Add excerpt.
  - The ⋯ menu has no Add scores, Move up, Move down, Remove from setlist, Rename (of an excerpt)
    or Delete (of an excerpt). There is no **Excerpt** or **Excerpts** button.
- **The toolbar redesign: Symbols as a tool:**
  - Open a score: the Symbols button shows the first symbol of the first group. Tap it: it is the
    tool, its group pressed in the second row. Tap it again: the tool is put away and the second
    row goes.
  - Pick *pp* in its group, put the tool away, tap Text, then Symbols: *pp* is the tool again, and
    the button showed *pp* meanwhile.
  - Delete *pp* in **Edit library…**: the button shows its group's first symbol.
  - Close the reader and open it again: the button shows the first symbol of the first group.
- **The toolbar redesign: colours:**
  - Pen: three colours in the top row. Highlight and Erase: none.
  - Text or Symbols with nothing selected: Colour and Background are greyed out. Select a marking:
    they change it; **Default** gives it the default colour.
- **The toolbar redesign: the look:** the toolbar matches the mocks in landscape (one row: back,
  title with its chevron, page info, then the tools as icons between thin rules, **Cuts** with its
  label, Undo and Redo, and ⋯); in portrait the title shortens before anything wraps. The second
  row, for Text and Symbols, is a little lighter, with a hairline above.
- **Dragging a marking starts at once:**
  - Press a placed symbol and move: it follows the finger from the first pixel, not after a gap.
  - A quick tap on the selected symbol cycles it; a quick nudge within 12 px keeps the nudge, then
    cycles (two undo steps). A slow small nudge (over 400 ms) only moves it.
  - A quick tap on empty music with Symbols places where the ghost was when the finger lifted.
  - A second finger during a drag, or while the ghost shows, doesn't zoom; with a pen stroke it still does.
- **The selected marking's box and handles:**
  - Select a fingering among three 9 px apart: its box is 24 px square with a 1 px blue line, and a
    three-quarter white handle (blue ring) at each corner. A tap inside the box cycles it, even
    where a neighbour lies under the box.
  - A tap on empty music outside the box deselects; then a tap on a neighbour selects it. With
    nothing selected, a tap between two overlapping markings picks the one whose centre is nearer.
  - Drag a handle: it resizes from that corner (a dot's 24 px box dragged to 36 px makes it 1.5×);
    a tap on a handle does nothing. The delete button sits 10 px above the box and wins over a
    handle where they overlap.
  - Zoomed in on a large symbol, the handles grow up to 16 px and the line stays 1 px; zooming
    in and out on a small one keeps the box at least 24 px on screen.
- **The version in the library's ⋯ menu:** after an update takes over, the menu's last line reads
  `Version <hash> · <date>` of the commit just pushed.
- **The Symbols panel's symbols sit in the middle of their buttons:** a staccato dot and a
  fermata sit in the middle of their buttons (52 px square), and the picked one's ring is even
  round it.
- **The selected marking's handles smaller, and its box's line over them:** zoomed in and out,
  the box's line is as dark and as thick where it crosses a handle as anywhere else, and runs
  through each disc's middle; the handles are at most 8 px in radius, and resize only from the
  disc that shows.
- **A pinch while placing a symbol zooms, and places nothing:** with Symbols chosen, put a finger
  on empty music (the ghost and loupe show), then a second: the ghost and loupe go, the pinch
  zooms, nothing is placed, and Symbols is still chosen. Press a placed marking and drag it, then
  add a second finger: it keeps moving, and nothing zooms.
- **Selecting a marking lends its tool, and a press outside the selection only deselects:**
  - With no tool, tap a placed symbol: Symbols shows as chosen, picturing it; long-press Symbols,
    change its colour and background: the symbol changes. Tap empty music: it deselects, and no
    tool is chosen again; one-finger drags pan.
  - With Text as the tool, tap a placed symbol, then a text marking, then empty music: Symbols,
    then Text, then Text again.
  - With Symbols as the tool and a symbol selected, press empty music and drag: the box goes, and
    nothing is placed.
  - While a marking is selected, choosing another tool ends the selection and keeps that tool;
    tapping Symbols (lent) puts it away.

  - With Symbols as the tool, tap a text marking (Text is lent); long-press Text and change its
    colour, then its background: the marking changes, Text stays chosen and the marking selected,
    with the panel open. The same for a symbol selected with Text as the tool, from the Symbols
    panel. Move, resize and (for a symbol) cycle the selected marking, and edit a text marking's
    words: the lent tool stays chosen throughout.
- **Tools and the reader (the tools' split from the reader), with the stylus and with fingers:**
  - Pen, Highlight, Erase: writing, highlighting, erasing; the stylus turns the page in the band at
    each side with each of them (it no longer starts a stroke there); a stroke started outside a
    band goes on into it; the stylus's eraser button with every tool.
  - Text: placing, typing (the keyboard clear of the field, the music moving up and back), editing,
    moving, resizing, the panel (font, colour, background); a press elsewhere while typing only
    finishes typing; the layout changing (turning, rotating) while typing finishes it.
  - Symbols: placing, cycling (the cycled symbol is the one the button places next, lent or not),
    moving, resizing, the panel and the library (picking, arranging, + for a new one, the editor).
  - Selecting with no tool, with Text, with Symbols: a press on a symbol lights Symbols at once and a
    drag moves it; between two symbols close together the one whose ink is nearer is selected; a
    press on empty music with a selection only deselects, with every tool; with Pen, a press on a
    symbol writes; the delete button; the box and handles at several zooms.
  - The eraser button while a symbol is selected: Erase lights up, the box hides, it erases, and on
    lifting the symbol's selection and Symbols come back; erasing the selected symbol with it ends
    the selection and gives back the tool from before the selection.
  - No tool: a drag pans, a tap hides and shows the toolbar, a long press with Cuts on opens the cut
    menu (and with Cuts off doesn't); a long press on a cut tab opens its menu; with a tool, none of
    these happen on the music.
  - Pinch with every tool; not while moving or resizing a marking; a second finger while placing
    drops the ghost and zooms.
- **Setlist scores downloaded from Google Drive:**
  - With a Drive folder linked and a setlist whose pages were all saved from a folder on the device
    (same ids), go online and wait for the offline job (a few seconds after a setlist change or
    start-up): the Storage screen's Drive copies grow by those scores' sizes.
  - Go offline (airplane mode) and open each of those scores: they open on their own.
  - Clear the copies (unlink and link again), go offline before the job runs: nothing is shown or
    thrown; go online, and the next run downloads them.
- **Failures say what went wrong, in the error's own words:**
  - Offline (airplane mode), rename, move and remove a score in a Drive folder: each says
    "Could not … “<title>”: Google Drive can't be reached." Signed out of Drive: "Not signed in to
    Google Drive." Nothing says "permission" for Drive.
  - Open a score in a Drive folder that was never kept on the tablet, offline: the same, not "moved or renamed".
  - With a device folder not yet allowed: open a score, rename one: "Volti has no access to the scores folder."
  - Open a password-protected PDF and cancel the password: "Could not open “…”: “…” needs its password".
  - Link a folder and refuse the Download folder itself: "Could not link the folder: Android blocks the Download folder…".
  - Failures that were only in the console now show once: fill the storage (or block site data) and
    save markings, or leave the reader: the status line (library) or message (reader) says what
    could not be saved, once, not for every page.
- **Removing from a Drive folder keeps no copy; Recently removed points at Drive's bin** (Drive
  folder linked):
  - Remove a score: it goes at once, with no wait for a download. On the Storage screen the Removed
    figure doesn't grow, and the file is in Drive's bin (drive.google.com).
  - Recently removed lists it with **Put back**. Tap it: it is back at its path, the same Drive
    file (not a second one beside one in the bin) with its cuts and markings, and gone from Drive's bin.
  - Remove a score, make a new file of the same name in Drive's website, Put back: the incoming
    screen says the name is taken; a new name or folder puts the file back there; Replace puts it
    there and the file it replaced is in the list, in Drive's bin.
  - Remove a score from a Drive folder, then empty Drive's bin in the website, Put back: the
    error shows and the entry stays.
  - Remove a score from a Drive folder, link another folder (or none): Recently removed shows it
    under "In another folder's bin", with no Put back. Link the first folder again: it is in the
    main list again.
  - Remove a score from a device folder and from Volti's own folder: both still show in the main
    list and put back as before.
- **Face gestures you define** (on the tablet, with the camera and the sound on; DevTools for the keys):
  - After updating: the app opens ("Updating your scores…" may show briefly); the reader's face
    button is struck through; Face gestures shows "No gestures yet. Add one, and record yourself
    doing it."
  - Add "Mouth left". Record 5 trials while playing: the tones are heard, the instruction follows
    them, and after the fifth the row shows its meter and sliders, and no flag.
  - The meter rises when the mouth is pushed left, and the preview's ring fills and its page number
    goes up once, and again only after letting go.
  - Add a wink of one eye and record it. It turns its own direction; an ordinary blink doesn't turn
    it; the mouth gesture doesn't turn it, nor it the mouth gesture.
  - Open the wink's Details: the winking eye's channels are rows, the other eye's are caps; the Now
    column moves with the face, and goes red for the other eye during a blink.
  - Add "Mouth left, brows up", record it: it is set to None, and its row says which gesture fires
    on it and on which channels.
  - Record a round with the face out of the camera's view: the round ends after the first trial,
    saying the face wasn't seen.
  - Cancel a round during the third trial: the gesture has two more trials than before.
  - Move On by hand, then record another round: it is back at the fitted one.
  - Clear a gesture's trials: its meter goes, its direction stays, and the reader's button is
    struck through if it was the only one.
  - In the reader, with the toolbar hidden: tap the face button, and turn pages with each gesture;
    turn watching off and on again; reload the app and do it again without opening the dialog.
  - Delete a gesture: DevTools shows its `face-trials:` key gone; `face-gestures` is
    `{ gestures: [...] }` and `data-version` is 5.
- **Face gestures dialog, redesigned** (on the tablet, with the camera and the sound on):
  - After updating: every gesture is kept, with its trials; Gesture hold shows 500 ms; each fitted
    gesture's On is the fitted one.
  - The list: fitted gestures first; one with two trials shows only its name, pencil, Record and
    "Record 1 more trial", and tapping it opens nothing. Rename one with the pencil.
  - Drag On on a list row's meter; open its details: On is where it was left, and Reset beside On
    level puts it back.
  - In the details, wink: the winking eye's dot moves along its lane and passes the pennant; the
    other eye's ring stays left of the bracket; blink: the ring passes the bracket, and the strength
    stays low. The dot, the ring and the bands line up with their lanes, and the row looks right at
    phone width.
  - Tap `eyeBlinkLeft`'s chip: it greys and strikes through; blink: the strength now rises. Tap it
    again. Switch `eyeBlinkRight`'s row off: the whole row greys, pennant and bracket in place.
  - The pennant and the bracket can't be dragged. Switch a channel off: the gesture is fitted again,
    On stays where it was, and Reset shows beside Channels; Reset puts the channels back, and Reset
    beside On level puts On back, each leaving the other.
  - A row switched off still shows its values now, in grey.
  - Add channel…: the list is by separation, those that don't move greyed at the end; add one: it
    shows as a row.
  - Trials: the latest first, all of them scrolling; Show a channel: the traces and numbers change.
    Disable a trial: it fades, the gesture is fitted again, and "Delete 1 disabled trial…" shows;
    delete it, asked first.
  - A trial done badly at rest shows red ticks under its trace, and the what-is-wrong box names it.
  - Record: Play from asks for a page the first time; pick a score and a page. The screen shows it
    still, with the instruction at the top; record three trials and tap: the dialog comes back with
    three more trials. Record again: Play from offers the same page; Start goes straight to it.
  - With the library empty, Change… offers only Empty staves.
  - In the reader, turn pages with each gesture: each turns after about half a second's hold.
- **Turning by direction, without Release** (in the app, with a face):
  - Hold a gesture: the faint arc fills as you go toward it, then the thin solid arc fills, and the
    page turns after the hold. Keep holding: no second turn; the solid arc stays full.
  - Let go: the solid arc drains over the hold; hold again before it empties: it fills back up, and
    no turn. Let it empty, hold again: it turns.
  - Blink or twitch briefly during a hold: the turn comes a little later, not from the start.
  - Two gestures set to Next: either turns the page; switching from one to the other mid-hold keeps
    the fill.
  - A Next gesture and a Back gesture at once: only one turn; the other direction needs letting go.
  - In the dialog: the meter has no Release line; a trial's Strength trace shows On and the zero
    point.
  - Give two gestures where one contains the other the same direction: both stay; give them
    different directions: the later one is set to None, and its note names On.
- **A gesture's details keep their head, without the camera's picture** (on the tablet, with the
  camera on):
  - Open a fitted gesture's details: no picture of the camera; the face button is to the right of
    the On level meter, and shows starting, then watching; cover the camera or look away: no face.
  - Scroll down through the trials: the head (back, name, direction, Delete…) stays at the top; the
    trials scroll with the dialog, with no box of their own.
  - Open the details of a gesture with no On level yet (one with trials but no fit): the button is
    at the right end of the head.
  - Deny the camera: the button is off and the line saying why is still under the head.
  - Back to the list: the picture and the hold are there again, the button beside the picture.
- **A trial's trace marks the frames left out round each tone** (in a gesture's details, with
  trials):
  - Each trial's trace has a solid shaded part, lightly hatched bands either side of it (500 ms
    each side of each tone), and nothing outside them; no line marks the tones.
  - A misfire tick (red) inside a hatched band is not possible: ticks are only at rest, outside them.
  - A channel's chip shows the same bands.
- **Re-arming after a turn takes at least a second** (in the reader, with a face and the hold at
  500 ms):
  - Turn a page with a gesture, let it go for half a second, hold it again: no second turn; let it
    go for over a second, hold again: it turns.
  - The solid arc after a turn is full and drains over a second, not half a second; with the hold
    at 2 s it drains over 2 s. It never shows past full.
  - A Next gesture and a Back gesture: turn forward, then hold Back at once: it turns back after
    its hold, without being let go first.
  - Hold both together (if they aren't set apart): it turns forward, then back a hold later.
- **No tagline** (library, on the tablet and a phone): the masthead shows "Volti" and the folder's
  tools, with no line under the name; nothing is left misaligned.
- **No dialog scrolls sideways** (on a phone, portrait and landscape):
  - Open each dialog (Add scores, the Excerpt picker, Export, importing, Recently removed, Marking
    colours, Face gestures, the Drive folder picker): none scrolls sideways.
  - Face gestures: Add gesture… shows the field, Add and Cancel on one row inside the dialog; a
    gesture with a long name wraps it; its details' head puts the direction and Delete… on a second
    line before the name gets narrow; the trials table has its numbers on one line and the trace
    under them, and with a channel shown too.
  - A channel's row, in portrait, has its bar on a line under the name.
  - The incoming screen on a tablet in portrait still has the preview beside the fields.
- **A dialog's sticky bars cover its whole width** (on a phone, with the keyboard up):
  - Face gestures: add three gestures, tap Add gesture…, focus the name field and scroll it under
    the bottom bar: nothing of its ring shows beside the bar.
  - Open a gesture with a field (its pencil) and scroll it under the head: the same.
  - The head and the bottom bar also hide a channel's bar and its dots as they scroll under them.
- **The reader's toolbar: one row when it fits or the screen is short, else two; back and ⋯ pinned**
  (a phone and the tablet, a long score title and a short one):
  - Tablet: one row, nothing scrolls, the tools centred between the title and ⋯.
  - Phone in portrait: two rows: the back arrow, the cut-short title and ⋯ on the first; the tools
    below, scrolling sideways if they must (a button cut at the edge is the sign).
  - Phone in landscape: one row: the back arrow and ⋯ stay put while the title and tools scroll; a
    tool and part of the next show beside the cut-short title before any scrolling.
  - Every tool is reachable; a long press on a tool still opens its panel, but scrolling the row by
    a press on a tool doesn't; a swipe on the bar doesn't turn the page.
  - Turn the phone: the turn bands start just below the bar, in each layout.
- **Turning by the strip** (a tablet in both orientations, and Chrome's device mode at 1024 × 768):
  - A score of portrait pages, the tablet landscape: two pages and a sliver of the third, the first
    flush left. The toolbar's Advance shows Page. Turn: one page along, sliding. Back: exactly the
    screen before.
  - Tap Advance: Screen. The same pages show. Turn: two pages along. Back, forward, back: always the
    same screens. Close and open the app: Advance is kept.
  - A score with a landscape page after an odd number of portrait ones: the last portrait page shows
    with part of the landscape page; the next screen is the landscape page whole, at the same
    height, with a sliver of the page after.
  - A two-page score of narrow pages, landscape: both pages at the screen's full height, centred.
  - A two-page score: centred, one screen; turning goes straight into the library's next score, from its first screen; back past a score's start goes to the previous one at its last screen.
  - At 1024 × 768 two portrait pages fill the width exactly, a little smaller than before.
  - Rotate to portrait: landscape pages stack, top first; the page at the top is the first page shown
    before. Rotate back.
  - A setlist: the last screen of an entry shows the next title in its empty part; turn on, and back
    into the entry's last screen.
  - Library ⋯ → Page turning…: 60%: three portrait pages a screen; 100% on a 4:3 tablet: one page and
    a part; 90% again. Close and open the app: the scale is kept. The slide is at 300 ms and a
    turn visibly slides. Set it to Off: turns are instant. 1,000 ms: a slow slide. With the device's
    reduce motion on, the hint says turns don't slide, and they don't.
  - Edit cuts on the screen: the cut tabs show on whole pages, not on the part; a cut made keeps the
    reader near it. Cut a frame in two on the screen; remove a cut on an earlier screen: the reader
    lands sensibly. Pinch out with the toolbar showing: the part stays cut at the stage's edge.
  - Turn quickly, and with a pedal or a face gesture: every turn slides, none leaves pages behind.
    With reduce motion on, turns are instant; jumps (the title menu, the Advance button, rotating)
    never slide.
  - Offline: a setlist's pages are all saved again after changing the page scale.
- **Continuous setlists** (a tablet in both orientations):
  - A setlist reads by score exactly as before; its button (two pages joined, beside Page) is off.
    A score or an excerpt read on its own has no such button.
  - Turn it on: the reader stays on the page it showed. Pages run from score to score with no Next
    box; the title, the score card and the page info follow the score whose page leads the screen,
    and count only its pages.
  - Advance Page and Screen both turn along the whole setlist, and back undoes forward across a
    score's boundary; the last screen says "End of the setlist".
  - Write with the pen, erase (a sweep is one undo step), select a symbol and cut, on a page of the
    next score while it shares the screen: the change is in that score (open it alone to see); undo
    and redo work across both. With a marking selected in one score, tap the other: the selection
    goes.
  - Turn Cuts on: both scores' frames have tabs; split a cut in the second score; the screen stays
    where it was.
  - Rotate, and change the smallest scale: the reader stays on the page it showed.
  - Close and open the setlist: it resumes where it was, still continuous. Duplicate the setlist:
    the copy is continuous. Switch it back: by score as before.
  - A score needing a password in the middle: asked for when its page comes on the screen. A
    missing score, and one whose folder needs access, each show as one page with their box, and
    turns pass over it; Allow access shows it.
  - Pages kept offline: with the folder unreachable, a continuous setlist's pages all show; they
    are saved again after switching the mode.
