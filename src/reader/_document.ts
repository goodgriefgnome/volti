// What the reader reads, as one strip of frames, and everything about it the rest of the reader
// asks: by frame index. reader-document-spec.md says what each answer is.

import type { ExportPart } from '../export/pdf';
import type { SourceFile } from '../originals/types';
import type { Excerpt } from '../scores/excerpts';
import type { Frame } from '../scores/frames';
import type { LiveSetlists } from '../setlists/live';
import type { Known } from '../setlists/layout';
import type { MenuItem } from '../ui/overlay';
import type { LastRead } from './_last-read';
import type { OpenScore } from './_open-scores';

/** Whether a setlist is read as one score: not a setlist (`none`), by score (`off`), as one score (`on`), or set so but an entry has no layout (`unavailable`). */
export type Continuous = 'none' | 'off' | 'on' | 'unavailable';

/** What a screen is called: where it is in a setlist, what it plays of its score, and the score's title. */
export interface TitleParts { position?: { n: number; of: number }; excerpt?: string; title: string }

/** One row of the title menu. */
export interface TitleRow {
  label: string;
  /** What the row is called in the labels of its buttons: the score's title, or the excerpt's name. */
  name: string;
  current: boolean;
  go(): void;
  /** The swap button: pick other cuts (and, for an excerpt, another name). */
  change?(): void;
  /** The bin. */
  remove?(): void;
  /** In a setlist, the entry's place in it, which its grip moves from. */
  index?: number;
  /** In a setlist, move the entry to place `to`. */
  move?(to: number): void;
}

/** Whether `doc` is a score read on its own at frame `i`, with the library's other scores to go on to. */
export const isScoreAlone = (doc: ReaderDocument, i: number): boolean => doc.continuous === 'none' && doc.excerptAt(i) === undefined;

export interface ReaderDocument {
  /** Its frames, laid out (as `relay` last did). */
  frames(): readonly Frame[];
  /** The id of frame `i`'s score. */
  scoreAt(i: number): string;
  /** The frames frame `i`'s cuts are edited among (those of its excerpt), and the first one's index. */
  editedFrames(i: number): { from: number; frames: readonly Frame[] };
  /** The excerpt frame `i` plays, which an edit there grows at its edges; undefined for a whole score read on its own. */
  excerptAt(i: number): Excerpt | undefined;
  /** What a screen starting at frame `i` is called. */
  title(i: number): TitleParts;
  /** "Page 4 of 4" or "Pages 3–4 of 4", for the whole frames `first` to `last`, counted among frame `first`'s excerpt's frames. */
  pageInfo(first: number, last: number): string;
  /** What fills the empty stretch past the last frame: "Next" and a title (on two lines), "End of the setlist", or none. */
  afterText(): string | null;
  /** Where frame `i` is, to save: undefined on a frame with no cut (a placeholder). */
  spot(i: number): LastRead | undefined;
  /** The frame holding the spot's cut, in the spot's entry or excerpt; undefined when no frame holds it. */
  find(spot: LastRead): number | undefined;
  /** The documents before and after this one, made when asked for and never kept; null when there is none. */
  previous(): Promise<ReaderDocument | null>;
  next(): Promise<ReaderDocument | null>;
  readonly continuous: Continuous;
  /** Store the mode on the setlist (not an undo step), and give the document to read instead, for the entry of `spot`. */
  replacement(spot: LastRead | undefined, continuous: boolean): Promise<ReaderDocument>;
  /** Lay its frames out again from the scores and setlists as they are now: after an edit. */
  relay(): void;
  /** The title menu's heading, rows (`at` is the first frame on the screen), and what its + does. */
  titleHeading(): string;
  titleRows(h: DocumentHost, at: number): TitleRow[];
  titleAdd(h: DocumentHost): { label: string; run(): void } | null;
  /** The ⋯ menu's heading and items. */
  moreHeading(): string;
  moreItems(anchor: HTMLElement, h: DocumentHost): Promise<MenuItem[]>;
  exportParts(): { title: string; parts: ExportPart[]; missing: string[] };
}

/** What a document's menus may ask the reader to do. */
export interface DocumentHost {
  /** Read `doc` instead, landing on frame `at` of it (its first when none). */
  go(doc: ReaderDocument, at?: number): void;
  /** The document changed (its setlist, its excerpt): lay it out again and show it where it is. */
  shown(): void;
  leave(): void;
  say(text: string, action?: [label: string, run: () => void]): void;
  /** Access to the scores folder, asked for from this tap; false when not allowed. */
  access(): Promise<boolean>;
  /** A score opened, asking for its password if need be; null when it can't be. */
  open(scoreId: string): Promise<OpenScore | null>;
  /** Show the title menu again, after a dialog that came from it. */
  titleMenu(): void;
  /** Put away the cut editor's menus and dialogs. */
  dismiss(): void;
  live: LiveSetlists;
  library: readonly SourceFile[];
}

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
