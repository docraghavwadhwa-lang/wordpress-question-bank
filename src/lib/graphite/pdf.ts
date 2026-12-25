/**
 * Lazy PDF pages for Graphite.
 *
 * Books keep the original PDF as one asset. Pages are drawn only when they come on screen,
 * at the size the screen needs, reading just the bytes of the file each page uses.
 * Nothing is turned into pictures at upload time, so a 900-page book imports in seconds
 * and opening it never holds more than a handful of page pictures in memory.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { Store } from "./store";
import type { Page } from "./types";

export type BgSource = HTMLImageElement | HTMLCanvasElement | ImageBitmap;
export type PdfRef = { asset: string; page: number };

export const bgReady = (b: BgSource | null | undefined): b is BgSource =>
  !!b && (b instanceof HTMLImageElement ? b.complete && b.naturalWidth > 0 : b.width > 0);

/** The key a page's background is cached under: the image asset, or the PDF page. */
export const bgKey = (p: Pick<Page, "bg" | "pdf">) =>
  p.pdf ? `pdf:${p.pdf.asset}:${p.pdf.page}` : (p.bg ?? null);

export const lowMemory = () => {
  if (typeof navigator === "undefined") return false;
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  return mem <= 4 || /iPhone|iPad|Android/i.test(navigator.userAgent) ||
    (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
};

let libP: Promise<typeof import("pdfjs-dist")> | null = null;
export function pdfjs() {
  libP ??= (async () => {
    const lib = await import("pdfjs-dist");
    const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
    lib.GlobalWorkerOptions.workerSrc = worker;
    return lib;
  })();
  return libP;
}

const CHUNK = 256 * 1024;
/** Opens a PDF from a Blob, reading only the byte ranges pdf.js asks for. */
export async function openPdfBlob(blob: Blob): Promise<PDFDocumentProxy> {
  const lib = await pdfjs();
  const first = new Uint8Array(await blob.slice(0, Math.min(blob.size, CHUNK)).arrayBuffer());
  const transport = new lib.PDFDataRangeTransport(blob.size, first);
  transport.requestDataRange = (begin: number, end: number) => {
    void blob
      .slice(begin, end)
      .arrayBuffer()
      .then((b) => transport.onDataRange(begin, new Uint8Array(b)));
  };
  return lib.getDocument({
    range: transport,
    length: blob.size,
    rangeChunkSize: CHUNK,
    disableAutoFetch: true,
    disableStream: true,
    isEvalSupported: false,
    maxImageSize: lowMemory() ? 4096 * 4096 : -1,
  }).promise;
}

/* ---------- Open documents (at most two at once) ---------- */
const docs = new Map<string, Promise<PDFDocumentProxy>>();
async function doc(store: Store, asset: string) {
  let d = docs.get(asset);
  if (d) {
    docs.delete(asset);
    docs.set(asset, d);
    return d;
  }
  d = (async () => {
    const blob = await store.asset(asset);
    if (!blob) throw new Error("This book's file is missing on this device.");
    return openPdfBlob(blob);
  })();
  docs.set(asset, d);
  d.catch(() => docs.delete(asset));
  while (docs.size > 2) {
    const [k, old] = docs.entries().next().value as [string, Promise<PDFDocumentProxy>];
    docs.delete(k);
    void old.then((x) => x.destroy()).catch(() => undefined);
  }
  return d;
}

/* ---------- One render at a time, newest request first ---------- */
type Job = { run: () => Promise<void>; dead: () => boolean };
const queue: Job[] = [];
let running = 0;
const MAX_RUNNING = () => (lowMemory() ? 1 : 2);
function pump() {
  while (running < MAX_RUNNING() && queue.length) {
    const job = queue.pop()!; // newest first: the page the reader just scrolled to wins
    if (job.dead()) continue;
    running++;
    void job.run().finally(() => {
      running--;
      // Give the screen a frame between pages so scrolling stays smooth.
      requestAnimationFrame(() => pump());
    });
  }
}

/* ---------- Rendered pages, bounded by total pixels ---------- */
type Hit = { canvas: HTMLCanvasElement; w: number };
const pagesCache = new Map<string, Hit>();
const budget = () => (lowMemory() ? 14e6 : 48e6);
function remember(key: string, hit: Hit) {
  // Evicted pictures are only forgotten, never blanked: a page on screen may still be showing one,
  // and blanking it is what made pages flash white. Unused ones are freed by the browser.
  pagesCache.delete(key);
  pagesCache.set(key, hit);
  let px = 0;
  for (const h of pagesCache.values()) px += h.canvas.width * h.canvas.height;
  for (const [k, h] of pagesCache) {
    if (px <= budget() || pagesCache.size <= 3) break;
    px -= h.canvas.width * h.canvas.height;
    pagesCache.delete(k);
  }
}

/** Width buckets, so small zoom changes reuse the same picture instead of drawing again. */
const BUCKETS = [480, 760, 1100, 1500, 2000, 2600];
export function bucketFor(px: number) {
  const cap = lowMemory() ? 2000 : 2600;
  for (const b of BUCKETS) if (b >= px * 0.92) return Math.min(b, cap);
  return cap;
}

/** Best picture already drawn for this page, if any (never waits). */
export function cachedPdfPage(ref: PdfRef): Hit | null {
  return pagesCache.get(`${ref.asset}:${ref.page}`) ?? null;
}

const inflight = new Map<string, { p: Promise<HTMLCanvasElement>; wants: (() => boolean)[] }>();
/** Draws one PDF page about `width` pixels wide. Resolves with a canvas usable with drawImage. */
export function renderPdfPage(
  store: Store,
  ref: PdfRef,
  width: number,
  isWanted: () => boolean = () => true,
): Promise<HTMLCanvasElement> {
  const key = `${ref.asset}:${ref.page}`;
  const w = bucketFor(width);
  const hit = pagesCache.get(key);
  if (hit && hit.w >= w) {
    remember(key, hit);
    return Promise.resolve(hit.canvas);
  }
  const fk = `${key}@${w}`;
  const running = inflight.get(fk);
  if (running) {
    // Someone else asked first: this request keeps the job alive too.
    running.wants.push(isWanted);
    return running.p;
  }
  const wants = [isWanted];
  const p = new Promise<HTMLCanvasElement>((resolve, reject) => {
    queue.push({
      dead: () => {
        if (wants.some((f) => f())) return false;
        reject(new DOMException("Not needed any more", "AbortError"));
        return true;
      },
      run: async () => {
        try {
          const d = await doc(store, ref.asset);
          const pg = await d.getPage(ref.page);
          const v1 = pg.getViewport({ scale: 1 });
          const vp = pg.getViewport({ scale: w / v1.width });
          const c = document.createElement("canvas");
          c.width = Math.round(vp.width);
          c.height = Math.round(vp.height);
          const ctx = c.getContext("2d", { alpha: false })!;
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, c.width, c.height);
          await pg.render({ canvasContext: ctx, viewport: vp }).promise;
          pg.cleanup();
          remember(key, { canvas: c, w });
          resolve(c);
        } catch (e) {
          reject(e);
        }
      },
    });
    pump();
  }).finally(() => inflight.delete(fk));
  inflight.set(fk, { p, wants });
  return p;
}

/* ---------- Small thumbnails for page lists, kept as compressed images ---------- */
const thumbs = new Map<string, Promise<HTMLImageElement | null>>();
const THUMB_W = 240;
async function shrink(src: CanvasImageSource, sw: number, sh: number) {
  const c = document.createElement("canvas");
  c.width = THUMB_W;
  c.height = Math.max(1, Math.round((THUMB_W * sh) / sw));
  c.getContext("2d")!.drawImage(src, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/webp", 0.7));
  c.width = c.height = 0;
  if (!blob) return null;
  const img = new Image();
  img.src = URL.createObjectURL(blob);
  await img.decode().catch(() => undefined);
  return img;
}
/** A small picture of a page background (PDF page or image), for thumbnails. */
export function thumbBg(
  store: Store,
  p: Pick<Page, "bg" | "pdf">,
  isWanted: () => boolean = () => true,
): Promise<HTMLImageElement | null> {
  const key = bgKey(p);
  if (!key) return Promise.resolve(null);
  let t = thumbs.get(key);
  if (t) return t;
  t = (async () => {
    if (p.pdf) {
      const c = await renderPdfPage(store, p.pdf, THUMB_W, isWanted);
      return shrink(c, c.width, c.height);
    }
    const url = await store.assetUrl(p.bg!);
    if (!url) return null;
    const img = new Image();
    img.src = url;
    await img.decode();
    return shrink(img, img.naturalWidth, img.naturalHeight);
  })();
  thumbs.set(key, t);
  t.catch(() => thumbs.delete(key));
  if (thumbs.size > 1500) {
    const [k, old] = thumbs.entries().next().value as [string, Promise<HTMLImageElement | null>];
    thumbs.delete(k);
    void old.then((i) => i && URL.revokeObjectURL(i.src)).catch(() => undefined);
  }
  return t;
}

/** Reads a book's page sizes without drawing anything. */
export async function readPdfPages(
  blob: Blob,
  onProgress?: (done: number, total: number) => void,
): Promise<{ w: number; h: number }[]> {
  const d = await openPdfBlob(blob);
  try {
    const n = d.numPages;
    const out: { w: number; h: number }[] = new Array(n);
    const BATCH = 24;
    for (let i = 0; i < n; i += BATCH) {
      await Promise.all(
        Array.from({ length: Math.min(BATCH, n - i) }, async (_, k) => {
          const pg = await d.getPage(i + k + 1);
          const v = pg.getViewport({ scale: 1 });
          out[i + k] = { w: v.width, h: v.height };
          pg.cleanup();
        }),
      );
      onProgress?.(Math.min(n, i + BATCH), n);
      await new Promise((r) => setTimeout(r, 0));
    }
    return out;
  } finally {
    void d.destroy();
  }
}
