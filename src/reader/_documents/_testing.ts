// A DocumentContext for the documents' tests: fixed scores and setlists, in memory. Only tests
// import this.

import type { SourceFile } from '../../originals/types';
import { newScore, type Aspects, type Score } from '../../scores/model';
import type { Known } from '../../setlists/layout';
import { LiveSetlists } from '../../setlists/live';
import { addEntries, newSetlist, type Setlist } from '../../setlists/model';
import type { DocumentContext } from '../_document';

export const file = (id: string, name = id): SourceFile => ({ id, path: `${name}.pdf` }) as SourceFile;

/** A context over `scores` (by id; a missing id is a score with the given `known`), the setlists, and the library `files`. */
export function context(o: { scores?: Record<string, Score>; known?: Record<string, Known>; setlists?: Setlist[]; files?: SourceFile[]; aspects?: Aspects }): DocumentContext & { live: LiveSetlists } {
  const aspects = o.aspects ?? [1.4, 1.4, 1.4];
  const live = new LiveSetlists(o.setlists ?? [], () => {});
  return {
    live,
    library: o.files ?? [],
    titles: {},
    known: (id) => o.known?.[id] ?? (o.scores?.[id] ? { kind: 'cuts', score: o.scores[id], aspects } : { kind: 'cuts', score: newScore(id, aspects), aspects }),
    load: async () => {},
  };
}

/** A setlist of entries playing these scores (each the whole score), by id. */
export const setlistOf = (title: string, ...scoreIds: string[]): Setlist => addEntries(newSetlist(title), scoreIds.map((scoreId) => ({ scoreId })));
