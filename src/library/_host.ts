// What the library's parts (the folder banner, the setlists and the scores) need from the Library:
// what it has read, and what they may ask it to do. The Library holds the data; the parts only
// show it and ask for changes.

import type { NamedExcerptHost } from '../dialogs/named-excerpts';
import type { LibraryScore } from '../dialogs/open-score';
import type { SetlistHost } from '../dialogs/setlists';
import type { Excerpt } from '../scores/excerpts';
import type { FolderStatus, SourceFile } from '../originals/types';
import type { Aspects, NamedExcerpt, Score } from '../scores/model';
import type { Setlist } from '../setlists/model';
import type { MenuItem } from '../ui/overlay';
import type { Toast } from '../ui/toast';
import type { OfflineStatus } from '../offline/status';

export interface LibraryHost {
  readonly folder: FolderStatus;
  /** How many scores are left in Volti's own folder while a folder is linked. */
  readonly leftIn: number;
  /** The library's scores' originals, by title. */
  readonly originals: readonly SourceFile[];
  /** New PDFs are still being read. */
  readonly reading: boolean;
  readonly setlists: readonly Setlist[];
  /** Scores as last saved, and their originals' aspects: for their named excerpts, and the excerpt each entry plays. */
  readonly saved: ReadonlyMap<string, Score>;
  readonly aspects: ReadonlyMap<string, Aspects>;
  /** The rows opened (a setlist's scores, a score's named excerpts), by id, while the app runs. */
  readonly openRows: Set<string>;
  readonly toast: Toast;
  /** How much of each setlist is saved for offline, by setlist id; none for a setlist not kept (empty, archived) or before the first report. */
  readonly offline: ReadonlyMap<string, OfflineStatus>;

  /** Say something in the status line under the name. */
  say(text: string): void;
  originalOf(scoreId: string): SourceFile | undefined;
  /** A score's title, even when its original is missing. */
  titleOf(scoreId: string): string;
  /** Keep the setlists' pages saved offline again, as the widths they are drawn at changed. */
  pin(): void;
  /** Change the setlists, save the ones that changed (with `also`, other records that go with them), and show them. */
  change(next: Setlist[], also?: [string, unknown][]): Promise<void>;
  /** Change one setlist. */
  update(s: Setlist): Promise<void>;
  /** Read the library's root (the scores folder, or the app's own) again, and show it. */
  refresh(): Promise<void>;
  /** Read the scores folder again when asked to, asking for access first if need be, and say what was found. */
  checkFolder(): Promise<void>;
  /** Show the setlists and the scores again. */
  render(): void;

  link(): Promise<void>;
  /** Move the scores left in Volti's own folder into the linked folder, asking about those whose paths it has. */
  moveLeftIn(asked: boolean): Promise<void>;
  /** Allow access to the linked folder this session; false, having said why, when it isn't. */
  unlock(): Promise<boolean>;
  unlink(): Promise<void>;

  /** Changing setlists and their entries here, saving them as they change. */
  setlistHost(): SetlistHost;
  /** Open "Add scores" for setlist `id`. */
  addScores(id: string): void;
  /** "Add to <default setlist>" and "Add to setlist…" for a score, or `excerpt` of it, called `what`. */
  addToItems(anchor: Element, scoreId: string, what: string, excerpt?: Excerpt): MenuItem[];
  /** Export scores (whole or excerpts of them) as one PDF, named `title` to start with. */
  exportPdf(title: string, what: (Excerpt & { scoreId: string })[]): void;
  /** Changing a score's named excerpts here, saving them as they change. */
  excerptHost(scoreId: string): NamedExcerptHost;
  /** Open the score for a dialog, then `pick` from it; it closes with the dialog. */
  withPages(o: SourceFile, pick: (sc: LibraryScore) => void): Promise<void>;

  /** Read a score from where it was left. */
  open(o: SourceFile): void;
  /** Read a named excerpt, from its start. */
  readExcerpt(o: SourceFile, x: NamedExcerpt): void;
  /** Play a setlist from its first entry, or from one of its entries. */
  play(s: Setlist, startEntry?: string): void;
}
