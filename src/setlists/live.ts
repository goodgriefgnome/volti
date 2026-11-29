// The setlists while the reader is open: held in memory, changed by the reader's edits and menus,
// and written with the scores they agree with.

import { followExcerpts } from '../scores/excerpts';
import type { Excerpt } from '../scores/excerpts';
import type { Cut, State } from '../scores/model';
import { Saver, type Saved } from './_saver';
import { followScore, type Setlist } from './model';

export type { Saved };

/** An edit that can be taken back: `undo` puts back what it changed and gives what redoes it. */
export interface Undo { undo(): Redo }
export interface Redo { redo(): Undo }

export class LiveSetlists {
  private setlists: readonly Setlist[];
  private saver: Saver;

  constructor(setlists: readonly Setlist[], failed: (e: unknown) => void) {
    this.setlists = setlists;
    this.saver = new Saver(() => this.setlists, setlists, failed);
  }

  get all(): readonly Setlist[] { return this.setlists; }

  get(id: string): Setlist | undefined { return this.setlists.find((s) => s.id === id); }

  /**
   * A score's cuts changed from `before` to `s.score.cuts`: its named excerpts and every setlist's
   * entries of it follow; `grow`, the excerpt read, takes pages inserted at its edges. Sets
   * `score.state` to the result, saves it with the setlists, and returns what takes it back.
   */
  editScore(score: { id: string; state: State }, before: readonly Cut[], s: State, grow?: Excerpt): Undo {
    const after = s.score.cuts;
    const excerpts = followExcerpts(s.score.excerpts, before, after, grow);
    const state = excerpts !== s.score.excerpts ? { ...s, score: { ...s.score, excerpts } } : s;
    const was = this.setlists, stateBefore = score.state;
    this.setlists = followScore(this.setlists, score.id, before, after, grow);
    score.state = state;
    this.saver.soon(score);
    return this.step(score, stateBefore, state, this.changed(was, this.setlists));
  }

  /** A change to setlists (a menu's): replaces them, saved soon; returns what takes it back. */
  change(next: readonly Setlist[]): Undo {
    const was = this.setlists;
    this.setlists = next;
    this.saver.soon();
    return this.step(undefined, undefined, undefined, this.changed(was, next, true));
  }

  /** A score's state changed without moving its cuts (ink, named excerpts): save it soon. */
  saveScore(score: Saved): void {
    this.saver.soon(score);
  }

  /** `score`'s state, as it is now, and what it was before (`before`): the step that takes it back, saved. For a change that touches no setlist, as an eraser's sweep. */
  stateStep(score: { id: string; state: State }, before: State): Undo {
    return this.step(score, before, score.state, { before: [], after: [] });
  }

  flush(): Promise<void> { return this.saver.flush(); }

  stop(): void { this.saver.stop(); }

  /** The setlists that differ between two lists, as they were and as they are; with `whole`, the lists themselves (a setlist added, removed or moved). */
  private changed(was: readonly Setlist[], now: readonly Setlist[], whole = false) {
    if (whole) return { before: was, after: now, all: true };
    const before = was.filter((s) => now.find((x) => x.id === s.id) !== s);
    const after = now.filter((s) => was.find((x) => x.id === s.id) !== s);
    return { before, after };
  }

  /** Put these setlists back in place of the ones with their ids, in the order the lists have. */
  private put(lists: { before: readonly Setlist[]; after: readonly Setlist[]; all?: boolean }, to: 'before' | 'after') {
    if (lists.all) { this.setlists = lists[to]; return; }
    const by = new Map(lists[to].map((s) => [s.id, s]));
    this.setlists = this.setlists.map((s) => by.get(s.id) ?? s);
  }

  /** An undo step for a score's state (when there is one) and the setlists it changed. */
  private step(score: { id: string; state: State } | undefined, before: State | undefined, after: State | undefined, lists: { before: readonly Setlist[]; after: readonly Setlist[]; all?: boolean }): Undo {
    const apply = (to: 'before' | 'after') => {
      if (score) score.state = (to === 'before' ? before : after)!;
      this.put(lists, to);
      this.saver.soon(score);
    };
    const undo = (): Redo => { apply('before'); return { redo: (): Undo => { apply('after'); return { undo }; } }; };
    return { undo };
  }
}
