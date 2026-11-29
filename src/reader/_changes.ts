// The reader's edits: taking one (its undo step, carrying it through the live setlists to the
// setlists and named excerpts, saving, showing it), the eraser's sweep as one undo step, and undo
// and redo across the scores read.

import type { State } from '../scores/model';
import type { LiveSetlists, Redo, Undo } from '../setlists/live';
import { History } from './_history';
import type { OpenScore } from './_open-scores';
import type { Pager } from './_pager';
import type { Screen } from './_screen';
import type { FrameSlot } from './_slots';

/**
 * An undo entry takes back one edit, which put back a score's state and the setlists it changed
 * (`go`, which gives the entry that does it again), and says the score and the frame it was made
 * on (the first of the frames its cuts were edited among) and the cut to show.
 */
interface Entry { open: OpenScore; from: number; focus?: string; go(): Entry }

export interface ChangesHost {
  live: LiveSetlists;
  /** What the toolbar shows may have changed. */
  changed(): void;
  /** The score being worked on, and the frame its edits are made on. */
  working(): { score: OpenScore; from: number };
  /** Work on the score of the frames edited from frame `from` from now on. */
  work(from: number): void;
}

export class Changes {
  private undos = new History<Entry>();

  constructor(private host: ChangesHost, private pager: Pager, private screen: Screen) {}

  get canUndo(): boolean { return this.undos.canUndo; }
  get canRedo(): boolean { return this.undos.canRedo; }

  /** An entry that, when gone through, takes `step` back, and then gives the entry that puts it again. */
  private entry(base: { open: OpenScore; from: number; focus?: string }, step: Undo): Entry {
    const undo = (): Entry => {
      const redo: Redo = step.undo();
      return { ...base, go: () => this.entry(base, redo.redo()) };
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
    const { score: cur, from } = host.working();
    const cuts = cur.state.score.cuts;
    // Every setlist's excerpts of the score, and its named excerpts, follow the edit.
    const step = host.live.editScore(cur, cuts, s, pager.doc.excerptAt(from));
    this.undos.record(this.entry({ open: cur, from, focus }, step));
    host.changed();
    pager.relayout(from, focus);
  }

  /** The eraser took strokes away: show and save them gone, but leave the undo step until it lifts. */
  showSweep(s: State, slot: FrameSlot) {
    const { score: cur } = this.host.working();
    cur.state = s;
    this.host.live.saveScore(cur);
    this.screen.drawInk(slot, s);
  }

  /** One undo step for the whole sweep of the eraser. */
  endSweep(before: State, slot: FrameSlot) {
    const { host, pager } = this;
    const { score: cur, from } = host.working();
    this.undos.record(this.entry({ open: cur, from, focus: slot.frame.items[0]?.cut.id }, host.live.stateStep(cur, before)));
    pager.refreshFrames();
    this.screen.reframe(pager.doc.frames());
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
    const { host, pager } = this;
    // Continuous, the screen may start in an earlier entry: writing goes on in the score undone.
    host.work(e.from);
    host.changed();
    pager.relayout(e.from, e.focus);
  }
}
