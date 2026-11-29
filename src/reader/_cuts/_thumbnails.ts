// Page thumbnails for the cut editor's dialogs.

import { dpr, el } from '../../ui/dom';
import type { FrameSlot } from '../_slots';
import type { EditorHost } from './_host';
import { failedOnce } from '../../ui/failure';

export const THUMBNAIL_W = 84;

/**
 * A copy of a page thumbnail, or of the band y0..y1 of it, drawn into a new canvas as each
 * stand-in and then the page itself is ready, unless `dialog` has closed by then.
 */
export function thumbnailCanvas(host: EditorHost, slot: FrameSlot, dialog: HTMLElement, page: number, y0 = 0, y1 = 1): HTMLCanvasElement {
  const c = el('canvas');
  const a = host.scoreOf(slot).aspects[page], scale = dpr();
  c.width = Math.round(THUMBNAIL_W * scale);
  c.height = Math.max(1, Math.round(THUMBNAIL_W * a * (y1 - y0) * scale));
  c.style.width = THUMBNAIL_W + 'px';
  void (async () => {
    for await (const src of host.thumbnails(slot, page, THUMBNAIL_W)) {
      if (!dialog.isConnected) return;
      c.getContext('2d')!.drawImage(src, 0, y0 * src.height, src.width, (y1 - y0) * src.height, 0, 0, c.width, c.height);
    }
  })().catch((e) => failedOnce('draw a thumbnail', e));
  return c;
}
