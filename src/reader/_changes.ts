// The reader's edits: taking one (its undo step, carrying it through the live setlists to the
// setlists and named excerpts, saving, showing it), the eraser's sweep as one undo step, and undo
// and redo across the scores read.

import type { State } from '../scores/model';
import type { LiveSetlists, Redo, Undo } from '../setlists/live';
import { History } from './_history';
import type { OpenScore } from './_open-scores';
import type { Pager } from './_pager';
import type { Reading } from './_reading';
import type { Screen } from './_screen';
import type { FrameSlot } from './_slots';

/**
 * An undo entry takes back one edit, which put back a score's state and the setlists it changed
 * (`go`, which gives the entry that does it again), and says the score and item it was made in and
 * the cut to show.
 */
interface Entry { open: OpenScore; k: number; focus?: string; go(): Entry }

export interface ChangesHost {
  reading: Reading;
  live: LiveSetlists;
  /** What the toolbar shows may have changed. */
  changed(): void;
}

export class Changes {
  private undos = new History<Entry>();

  constructor(private host: ChangesHost, private pager: Pager, private screen: Screen) {}

  get canUndo(): boolean { return this.undos.canUndo; }
  get canRedo(): boolean { return this.undos.canRedo; }

  /** An entry that, when gone through, takes `step` back, and then gives the entry that puts it again. `what` is what was read, before and after. */
  private entry(base: { open: OpenScore; k: number; focus?: string }, step: Undo, what: { before: Reading['what']; after: Reading['what'] }): Entry {
    const { reading } = this.host;
    const undo = (): Entry => {
      const redo: Redo = step.undo();
      reading.what = what.before;
      return { ...base, go: () => { const again = redo.redo(); reading.what = what.after; return this.entry(base, again, what); } };
    };
    return { ...base, go: undo };
  }

  /**
   * Take a new state from an edit: remember how to take it back, save, reflow, and show the frame
   * holding `focus` (or stay where you are, if that cut is gone). Undo shows it too. The selection
   * is the caller's to keep.
   */
  commit(s: State, focus?: string) {
    const { host, pager } = this;
    const cur = pager.working!, k = pager.work, reading = host.reading;
    const cuts = cur.state.score.cuts, whatBefore = reading.what;
    // Every setlist's excerpts of the score, and its named excerpts, follow the edit.
    const step = host.live.editScore(cur, cuts, s, reading.growing(k));
    reading.followEdit(cuts, cur.state.score.cuts);
    this.undos.record(this.entry({ open: cur, k, focus }, step, { before: whatBefore, after: reading.what }));
    host.changed();
    pager.relayout(focus);
  }

  /** The eraser took strokes away: show and save them gone, but leave the undo step until it lifts. */
  showSweep(s: State, slot: FrameSlot) {
    const cur = this.pager.working!;
    cur.state = s;
    this.host.live.saveScore(cur);
    this.screen.drawInk(slot, s);
  }

  /** One undo step for the whole sweep of the eraser. */
  endSweep(before: State, slot: FrameSlot) {
    const { host, pager } = this;
    const cur = pager.working!;
    this.undos.record(this.entry({ open: cur, k: pager.work, focus: slot.frame.items[0]?.cut.id }, host.live.stateStep(cur, before), { before: host.reading.what, after: host.reading.what }));
    pager.refreshFrames();
    slot.frame = pager.itemFrames(slot.k)[slot.index];
    host.changed();
  }

  undo() {
    const e = this.undos.undo((e) => e.go());
    if (e) this.show(e);
  }

  redo() {
    const e = this.undos.redo((e) => e.go());
    if (e) this.show(e);
  }

  /** Show the score where the edit was made, as it is now. */
  private show(e: Entry) {
    const { pager } = this;
    if (e.k === pager.work && pager.working === e.open) {
      this.host.changed();
      pager.relayout(e.focus);
      return;
    }
    // Continuous, the screen may start in an earlier entry: writing goes on in the score undone.
    void pager.goTo(e.k, e.focus).then(() => pager.setWork(e.k));
  }
}
