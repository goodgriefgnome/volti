// How the reader shows where it is in a setlist: the title, the card naming a score, and the box
// after a score's last frame. Display only; moving between scores is in reader.ts.

import { el } from '../ui/dom';
import type { TitleParts } from './_document';

const SCORE_CARD_MS = 2200;

/** Why a score can't be shown: its file can't be read until access to the scores folder is allowed, it can't be found, or only its saved pages can be shown and this screen's aren't saved. */
export type Unread = 'access' | 'missing' | 'unsaved';

const UNREAD_LABEL: Record<Unread, string> = {
  access: 'Needs access to the scores folder',
  missing: 'Can’t find',
  unsaved: 'Not saved for this screen',
};

/** What fills the rest of a score's last screen: `text`, a label and then, on a second line, a title ("Next" and the next score's, or "End of the setlist"). */
export function blankBox(text: string): HTMLElement {
  const box = el('div', 'page blank'), [label, title] = text.split('\n');
  box.append(el('span', 'label caps', label));
  if (title) box.append(el('span', 't', title));
  return box;
}

/** In place of a score that can't be shown: its title, and why. */
export function unreadBox(title: string, why: Unread): HTMLElement {
  const box = el('div', 'page blank');
  box.append(el('span', 'label caps', UNREAD_LABEL[why]), el('span', 't', `“${title}”`));
  return box;
}

/** "2/3 Kyrie · Gymnopédie No. 1": where it is in its setlist in bold, then what it plays of the score and the score's title. */
export function showTitle(target: HTMLElement, parts: TitleParts) {
  const text = [parts.excerpt, parts.title].filter(Boolean).join(' · ');
  target.replaceChildren(...(parts.position ? [el('b', '', `${parts.position.n}/${parts.position.of} `)] : []), text);
}

/** Names the score for a moment when the reader turns into it. */
export class ScoreCard {
  private card: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** The score named last. */
  private shown = -1;

  constructor(private root: HTMLElement) {}

  /** Names the entry the title says the reader is in, unless it was named last. */
  show(parts: TitleParts) {
    const { position, title } = parts;
    if (!position) return;
    const k = position.n - 1, n = position.of;
    if (this.shown === k) return;
    this.shown = k;
    this.card?.remove();
    clearTimeout(this.timer);
    const card = el('p', 'note score-card');
    card.append(el('b', 'caps', `${k + 1} OF ${n}`), title);
    this.root.append(card);
    this.card = card;
    this.timer = setTimeout(() => card.classList.add('gone'), SCORE_CARD_MS);
  }

  stop() {
    clearTimeout(this.timer);
  }
}
