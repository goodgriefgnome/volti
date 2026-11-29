// The reader's edits: taking one (its undo step, carrying it through the live setlists to the
// setlists and named excerpts, saving, showing it), the eraser's sweep as one undo step, and undo
// and redo across the scores read.

import type { State } from '../scores/model';
import type { LiveSetlists, Redo, Undo } from '../setlists/live';
import { History } from './_history';
import type { LastRead } from './_last-read';
import type { OpenScore } from './_open-scores';
import type { Pager } from './_pager';
import type { Screen } from './_screen';
import type { FrameSlot } from './_slots';

/**
 * An undo entry takes back one edit, which put back a score's state and the setlists it changed
 * (`go`, which gives the entry that does it again), and says where the edit was made (the spot of
 * the frame) and the cut to show.
 */
interface Entry { spot: LastRead | undefined; focus?: string; go(): Entry }

export interface ChangesHost {
  live: LiveSetlists;
  /** What the toolbar shows may have changed. */
  changed(): void;
  /** The open score of a slot's frame. */
  scoreOf(slot: FrameSlot): OpenScore;
}

export class Changes {
  private undos = new History<Entry>();

  constructor(private host: ChangesHost, private pager: Pager, private screen: Screen) {}

  get canUndo(): boolean { return this.undos.canUndo; }
  get canRedo(): boolean { return this.undos.canRedo; }

  /** An entry that, when gone through, takes `step` back, and then gives the entry that puts it again. */
  private entry(base: { spot: LastRead | undefined; focus?: string }, step: Undo): Entry {
    const undo = (): Entry => {
      const redo: Redo = step.undo();
      return { ...base, go: () => this.entry(base, redo.redo()) };
    };
    return { ...base, go: undo };
  }

  /**
   * Take a new state from an edit made on `slot`'s frame: remember how to take it back, save,
   * reflow, and show the frame holding `focus` (or stay where you are, if that cut is gone). Undo
   * shows it too. The selection is the caller's to keep.
   */
  commit(slot: FrameSlot, s: State, focus?: string) {
    const { host, pager } = this, doc = pager.doc;
    const cur = host.scoreOf(slot), cuts = cur.state.score.cuts;
    // Every setlist's excerpts of the score, and its named excerpts, follow the edit.
    const step = host.live.editScore(cur, cuts, s, doc.excerptAt(slot.i));
    this.undos.record(this.entry({ spot: doc.spot(slot.i), focus }, step));
    host.changed();
    pager.relayout(slot.i, focus);
  }

  /** The eraser took strokes away: show and save them gone, but leave the undo step until it lifts. */
  showSweep(slot: FrameSlot, s: State) {
    const cur = this.host.scoreOf(slot);
    cur.state = s;
    this.host.live.saveScore(cur);
    this.screen.drawInk(slot, s);
  }

  /** One undo step for the whole sweep of the eraser. */
  endSweep(slot: FrameSlot, before: State) {
    const { host, pager } = this;
    this.undos.record(this.entry({ spot: pager.doc.spot(slot.i), focus: slot.frame.items[0]?.cut.id }, host.live.stateStep(host.scoreOf(slot), before)));
    pager.refreshFrames();
    this.screen.reframe(pager.doc.frames());
    host.changed();
  }

  undo() {
    const e = this.undos.undo((e) => e.go());
    if (e) void this.show(e);
  }

  redo() {
    const e = this.undos.redo((e) => e.go());
    if (e) void this.show(e);
  }

  /**
   * Show the score where the edit was made, as it is now: on its frame, when the document holds
   * it; else in the document that does (the entry it was made in, laid out afresh).
   */
  private async show(e: Entry) {
    const { host, pager } = this, doc = pager.doc;
    const at = e.spot && doc.find(e.spot);
    if (at !== undefined) {
      host.changed();
      pager.relayout(at, e.focus);
      return;
    }
    await pager.go(await doc.replacement(e.spot, doc.continuous === 'on'), e.spot);
  }
}
