// The reader toolbar's menus: the one under the title and the ⋯ menu. What they list and do is the
// document's (_document.ts); this shows them below the toolbar's buttons.

import { showMenu } from '../ui/overlay';
import type { DocumentHost, ReaderDocument } from './_document';
import type { Toolbar } from './_toolbar';
import { showTitleMenu } from './_title-menu';

/** What the menus need from the reader. */
export interface MenusHost {
  toolbar: Toolbar;
  host: DocumentHost;
  /** The document read, and the first frame on the screen. */
  doc(): ReaderDocument;
  first(): number;
}

export class ReaderMenus {
  constructor(private h: MenusHost) {}

  /** The menu under the title, to go to another entry or excerpt. */
  titleMenu() {
    const { h } = this, doc = h.doc();
    showTitleMenu(h.toolbar.anchor('title'), doc.titleHeading(), doc.titleRows(h.host, h.first()), doc.titleAdd(h.host));
  }

  /** The ⋯ menu of what is read, with the items it has in the library. */
  async more() {
    const { h } = this, doc = h.doc(), anchor = h.toolbar.anchor('more');
    h.host.dismiss();
    const items = await doc.moreItems(anchor, h.host);
    showMenu(anchor, doc.moreHeading(), items);
  }
}
