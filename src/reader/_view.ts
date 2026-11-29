// What every part of the reader sees of it: the score and the frames of each frame on the screen. Each
// part's host (the cut editor's, the tools', pointer input's and the close-up's) is this view and
// the few things that part may ask the reader to do.

import type { Zoom } from '../render/zoom';
import type { Frame } from '../scores/frames';
import type { OpenScore } from './_open-scores';
import type { FrameSlot } from './_slots';

/** The reader as it is now: read each time, as the reader turns from score to score and redraws. */
export interface ReaderView {
  stage: HTMLElement;
  /** The open score of a slot's frame. */
  scoreOf(slot: FrameSlot): OpenScore;
  /** The frames a slot's frame's cuts are edited among (those of its excerpt, all of them, not only those on the screen), and the first one's index. */
  editedFrames(slot: FrameSlot): { from: number; frames: readonly Frame[] };
  /** Every frame on the screen. */
  slots(): FrameSlot[];
  zoom(): Zoom;
}
