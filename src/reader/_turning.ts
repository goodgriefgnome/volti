// Where turning the page goes: to another screen of the document read, or past its end (or before
// its start), where the pager asks the document for the next or previous. Pure: the pager does
// the turning.

export type Turn =
  /** Another screen of the document: the one at this index in its list. */
  | { to: 'screen'; screen: number }
  /** Past the document's end (going forward) or before its start (going back). */
  | { to: 'past' };

/** Where turning forward (1) or back (-1) from screen `screen` of `screens` goes. */
export function turnFrom(screen: number, screens: number, dir: 1 | -1): Turn {
  const next = screen + dir;
  return next >= 0 && next < screens ? { to: 'screen', screen: next } : { to: 'past' };
}
