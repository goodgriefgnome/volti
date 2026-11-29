// What the reader's documents know of the library and the scores: each score's cuts and shape,
// from the score as open, else as last saved, so frames can be laid out for scores not opened.

import { knownAspects } from '../originals/read/original';
import type { SourceFile } from '../originals/types';
import { loadSavedScore } from '../scores/store';
import { knownFrom, type Known } from '../setlists/layout';
import type { LiveSetlists } from '../setlists/live';
import type { DocumentContext } from './_document';
import type { OpenScores } from './_open-scores';

export class ReaderKnowledge implements DocumentContext {
  /** Saved scores and shapes of scores not open, loaded for the documents to lay out their frames. */
  private loaded = new Map<string, Known>();

  constructor(
    readonly live: LiveSetlists,
    readonly library: readonly SourceFile[],
    readonly titles: Readonly<Record<string, string>>,
    private scores: OpenScores,
  ) {}

  known(scoreId: string): Known {
    const status = this.scores.status(scoreId);
    if (status === 'needsAccess') return { kind: 'none' };
    if (status === 'missing') return { kind: 'gone' };
    const open = this.scores.get(scoreId);
    if (open) return { kind: 'cuts', score: open.state.score, aspects: open.aspects };
    return this.loaded.get(scoreId) ?? { kind: 'none' };
  }

  async load(scoreIds: readonly string[]) {
    await Promise.all([...new Set(scoreIds)].map(async (id) => {
      if (this.scores.get(id) || this.scores.status(id) === 'missing' || this.scores.status(id) === 'needsAccess' || this.loaded.has(id)) return;
      const [saved, aspects] = await Promise.all([loadSavedScore(id).catch(() => undefined), knownAspects(id).catch(() => undefined)]);
      this.loaded.set(id, knownFrom(id, saved, aspects, !this.scores.fileGone(id)));
    }));
  }
}
