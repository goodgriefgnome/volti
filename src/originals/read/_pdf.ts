// Everything that is only about PDFs: reading one with pdf.js (opening it, the aspects of its pages,
// drawing them), the password flow, decryption (by our fork of pdf-decrypt), telling a PDF by its
// first bytes and an encrypted one by its ends, and the music as a PDF pdf.js and pdf-lib can both
// read: the PDF as it is, decrypted, or where it can't be had as it is (an encryption pdf-decrypt
// doesn't know, or a PDF pdf-lib can't read), its pages drawn into a PDF of pictures. All use of
// pdf.js is here; the page cache (page-cache/) keeps what is drawn. pdf-lib and pdf-decrypt are
// only loaded when needed.
//
// The password that opened a PDF is remembered on the tablet by its file's id, so it is asked for
// only once, even after a restart, and never forgotten; '' is remembered for one that needs none.
// Asking is the caller's (dialogs/passwords.ts); without a way to ask, a PDF that needs a password
// fails, and one that needs none is remembered as such all the same.

// The legacy build carries fallbacks for JavaScript features newer than some Android Chrome versions.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

import { _contents, _noteContents } from '../_record-store';
import type { Crop } from '../../page-cache/types';
import type { Content, OpenPages, Readable } from '../_types';
import { titleOf } from '../path-utils';
import { PasswordNotGiven, type AskPassword, type MusicPdf } from '../types';

/** How far into a file a PDF's header may start. */
const PDF_HEADER_WITHIN = 1024;
const PDF_HEADER = new TextEncoder().encode('%PDF-');

/** Whether a file's first bytes (at least its first 1 KB, where it is that long) say it is a PDF. */
export function isPdf(b: Uint8Array): boolean {
  outer: for (let i = 0; i + PDF_HEADER.length <= Math.min(b.length, PDF_HEADER_WITHIN + PDF_HEADER.length); i++) {
    for (let j = 0; j < PDF_HEADER.length; j++) if (b[i + j] !== PDF_HEADER[j]) continue outer;
    return true;
  }
  return false;
}

/** Whether `bytes` holds `word`. */
export function holds(bytes: Uint8Array, word: Uint8Array): boolean {
  outer: for (let i = 0; i + word.length <= bytes.length; i++) {
    for (let j = 0; j < word.length; j++) if (bytes[i + j] !== word[j]) continue outer;
    return true;
  }
  return false;
}

/**
 * How much of each end of a PDF to look through for its encryption: its trailer is at the end, or
 * for one laid out for the web (linearized), at the start too.
 */
const PDF_ENDS = 64 * 1024;
const ENCRYPT = new TextEncoder().encode('/Encrypt');

/** Whether some of a PDF's bytes (its ends) name an /Encrypt dictionary, as an encrypted one's trailer does. */
const namesEncrypt = (b: Uint8Array) => holds(b, ENCRYPT);

/** Whether a PDF, all of whose bytes are `b`, is encrypted, by its ends. */
export const isEncryptedPdf = (b: Uint8Array) => namesEncrypt(b.subarray(0, PDF_ENDS)) || namesEncrypt(b.subarray(Math.max(0, b.length - PDF_ENDS)));

/** The password remembered for a file, if it has been read. */
const savedPassword = (id: string) => _contents(id).password;

/** How many pixels wide a page is drawn when its music can't be had as it is. */
const DRAWN_W = 2000;
/** The width, in points, of a page made for an image, or of a drawn page: A4's. */
export const A4_W = 595;

/** Whether a PDF is encrypted, reading only its ends (as isEncryptedPdf does). */
async function encrypted(file: File): Promise<boolean> {
  const ends = file.size <= 2 * PDF_ENDS ? [file] : [file.slice(0, PDF_ENDS), file.slice(file.size - PDF_ENDS)];
  for (const part of ends) if (namesEncrypt(new Uint8Array(await part.arrayBuffer()))) return true;
  return false;
}

/**
 * Read a PDF: its password is checked (and asked for) once per file, the first time it is read;
 * nothing else is read. Its pages and its PDF are worked out only when wanted.
 */
export async function readPdf(f: Readable, ask?: AskPassword): Promise<Content> {
  if (savedPassword(f.id) !== undefined) return new PdfContent(f);
  const file = await f.file();
  if (!(await encrypted(file))) {
    await _noteContents(f.id, { password: '' });
    return new PdfContent(f);
  }
  await checkPassword(f, file, ask);
  return new PdfContent(f);
}

/** Open the encrypted PDF `file` with pdf.js only to find its password, asking `ask` for it; nothing is kept of the document. */
async function checkPassword(f: Readable, file: File, ask?: AskPassword): Promise<void> {
  let tried: string | undefined, refused = false;
  const doc = await openPdf(new Uint8Array(await file.arrayBuffer()), async (wrong) => {
    const p = ask ? await ask(titleOf(f.path), wrong || tried !== undefined) : null;
    if (p === null) refused = true; else tried = p;
    return p;
  }).catch((e: unknown) => {
    throw refused ? new PasswordNotGiven(`“${titleOf(f.path)}” needs its password`) : e;
  });
  doc.close();
  await _noteContents(f.id, { password: tried ?? '' });
}

/** Open a PDF already read (`readPdf`), giving pdf.js the password remembered for it once. */
function openSavedPdf(id: string, bytes: Uint8Array): Promise<PdfSource> {
  let first = true;
  return openPdf(bytes, async () => {
    if (!first) return null;
    first = false;
    return savedPassword(id) ?? '';
  });
}

class PdfContent implements Content {
  constructor(private f: Readable) {}

  /** For export: the music as a PDF pdf-lib can read, worked out now. */
  async pdf(): Promise<MusicPdf> {
    return pdfOf(this.f.id, await this.f.file());
  }

  /**
   * pdf.js reads the file as it is and decrypts in its worker, with the password found when it was
   * read. It never asks, as it may be a background draw.
   */
  async pages(): Promise<OpenPages> {
    return openSavedPdf(this.f.id, new Uint8Array(await (await this.f.file()).arrayBuffer()));
  }
}

/**
 * The PDF `id`, whose bytes are `file`, as a PDF pdf-lib and pdf.js can read: decrypted with the
 * password remembered for it, or drawn where it can't be had as it is.
 */
async function pdfOf(id: string, file: File): Promise<MusicPdf> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const lib = await import('pdf-lib');
  const asItIs = async (): Promise<MusicPdf> => {
    try {
      await lib.PDFDocument.load(bytes);
    } catch (e) {
      console.warn('Drawing the pages, as pdf-lib can\'t read them:', e);
      return pagesDrawn(id, bytes, 'unreadable');
    }
    return { bytes };
  };
  if (!isEncryptedPdf(bytes)) return asItIs();
  const { decryptPDF } = await import('@pdfsmaller/pdf-decrypt');
  let decrypted: Uint8Array;
  try {
    decrypted = await decryptPDF(bytes, savedPassword(id) ?? '');
  } catch (e) {
    const message = e instanceof Error ? e.message : '';
    // Its ends named /Encrypt, but not as its encryption.
    if (message.includes('not encrypted')) return asItIs();
    console.warn('Drawing the pages, as they can\'t be decrypted:', e);
    return pagesDrawn(id, bytes, message.includes('Unsupported encryption') ? 'encryption' : 'unreadable');
  }
  try {
    await lib.PDFDocument.load(decrypted);
  } catch (e) {
    console.warn('Drawing the pages, as pdf-lib can\'t read them decrypted:', e);
    return pagesDrawn(id, bytes, 'unreadable');
  }
  return { bytes: decrypted };
}

/** A PDF of each page of `bytes` drawn by pdf.js, with the password remembered for `id`. */
async function pagesDrawn(id: string, bytes: Uint8Array, why: 'encryption' | 'unreadable'): Promise<MusicPdf> {
  const source = await openSavedPdf(id, bytes);
  try {
    const lib = await import('pdf-lib');
    const out = await lib.PDFDocument.create();
    for (let num = 1; num <= source.pages; num++) {
      const aspect = await source.aspect(num);
      const canvas = await source.draw(num, DRAWN_W, undefined, new AbortController().signal);
      const image = await out.embedJpg(await encode(canvas, 'image/jpeg'));
      canvas.width = canvas.height = 0; // free its memory now rather than at garbage collection
      out.addPage([A4_W, A4_W * aspect]).drawImage(image, { x: 0, y: 0, width: A4_W, height: A4_W * aspect });
    }
    return { bytes: await out.save(), lossyReason: why };
  } finally {
    source.close();
  }
}

export async function encode(canvas: HTMLCanvasElement, type: 'image/jpeg' | 'image/png'): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.92));
  if (!blob) throw new Error('Could not draw a page');
  return new Uint8Array(await blob.arrayBuffer());
}

const assets = import.meta.env.BASE_URL + 'pdfjs/';

/**
 * Open a PDF, which takes `data` (it can't be used again). One protected by a password asks
 * `password` for it, saying whether the last one was wrong; null gives up, and the opening fails.
 */
export async function openPdf(data: Uint8Array, password?: (wrong: boolean) => Promise<string | null>): Promise<PdfSource> {
  const task = pdfjs.getDocument({
    data,
    cMapUrl: assets + 'cmaps/',
    standardFontDataUrl: assets + 'standard_fonts/',
    wasmUrl: assets + 'wasm/',
    iccUrl: assets + 'iccs/',
  });
  task.onPassword = (answer: (p: string | Error) => void, reason: number) => {
    const ask = password?.(reason === pdfjs.PasswordResponses.INCORRECT_PASSWORD) ?? Promise.resolve(null);
    void ask.then((p) => answer(p ?? new Error('No password')), (e: Error) => answer(e));
  };
  const doc = await task.promise;
  return new PdfSource(doc);
}

/** Largest canvas drawn while supersampling, in pixels; bigger ones risk running out of graphics memory. */
const MAX_SUPERSAMPLE_PIXELS = 24e6;

/** How much larger than the screen to draw a page before shrinking it: 2 where memory allows. */
export function supersample(width: number, height: number): number {
  const room = Math.sqrt(MAX_SUPERSAMPLE_PIXELS / (width * height));
  return room >= 2 ? 2 : room >= 1.5 ? 1.5 : 1;
}

/** A PDF's pages, drawn by pdf.js. */
export class PdfSource implements OpenPages {
  constructor(private doc: pdfjs.PDFDocumentProxy) {}

  get pages() { return this.doc.numPages; }

  async aspect(num: number) {
    const vp = (await this.doc.getPage(num)).getViewport({ scale: 1 });
    return vp.height / vp.width;
  }

  /** Draw a page `pxWidth` device pixels wide, or `crop` of it (in those pixels). */
  async draw(num: number, pxWidth: number, crop: Crop | undefined, signal: AbortSignal): Promise<HTMLCanvasElement> {
    signal.throwIfAborted();
    const page = await this.doc.getPage(num);
    try {
      signal.throwIfAborted();
      const base = page.getViewport({ scale: 1 });
      const scale = pxWidth / base.width;
      const height = Math.round(base.height * scale);
      // Draw larger, then shrink with high-quality smoothing: this keeps staff lines even
      // and stops scanned pages from looking jagged. Depends on the page only, not the crop.
      const ss = supersample(pxWidth, height);
      const outW = crop?.w ?? pxWidth, outH = crop?.h ?? height;
      const big = document.createElement('canvas');
      const viewport = page.getViewport({ scale: scale * ss });
      big.width = crop ? Math.round(crop.w * ss) : Math.round(viewport.width);
      big.height = crop ? Math.round(crop.h * ss) : Math.round(viewport.height);
      const task = page.render({
        canvas: big,
        viewport,
        background: '#ffffff',
        ...(crop && { transform: [1, 0, 0, 1, -crop.x * ss, -crop.y * ss] }),
      });
      const cancel = () => task.cancel();
      signal.addEventListener('abort', cancel, { once: true });
      try {
        await task.promise;
      } catch (e) {
        big.width = big.height = 0;
        if (signal.aborted) signal.throwIfAborted();
        throw e;
      } finally {
        signal.removeEventListener('abort', cancel);
      }
      signal.throwIfAborted();
      if (ss === 1) return big;
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d', { alpha: false })!;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(big, 0, 0, outW, outH);
      big.width = big.height = 0; // free its memory now rather than at garbage collection
      return canvas;
    } finally {
      page.cleanup();
    }
  }

  /** Close the document, freeing it in the worker: its loading task does that. */
  close() {
    void this.doc.loadingTask.destroy();
  }
}
