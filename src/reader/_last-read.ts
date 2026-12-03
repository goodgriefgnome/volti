// Where to pick up reading: the one thing last read and where in it. Pure: no DOM, no storage (_store.ts keeps it).

/** What is stored under `last-read` (STORAGE.md). */
export type LastRead =
  /** An excerpt of score `id`: the excerpt it plays. With neither end, the whole score. */
  | { kind: 'excerpt'; id: string; first?: string; last?: string; cut: string }
  | { kind: 'setlist'; id: string; entry: string; cut: string };
