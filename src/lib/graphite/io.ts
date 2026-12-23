import type { Store } from "./store";
import type { Flashcard, Folder, Notebook, Page, Recording, SavedElement } from "./types";
import { uid } from "./types";
import { drawPage, loadImage } from "./render";

const PAGE_W = 794;

async function pdfjs() {
  const lib = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  lib.GlobalWorkerOptions.workerSrc = worker;
  return lib;
}

/** Rasterises each PDF page into a compact WebP background so it can be annotated offline. */
export async function importPdf(
  store: Store,
  file: File,
  notebookId: string,
  startIndex: number,
  onProgress?: (done: number, total: number) => void,
): Promise<Page[]> {
  const lib = await pdfjs();
  // Phones and tablets with little memory get smaller page images so big books never crash the app.
  const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 4;
  const small = mem <= 4 || /iPhone|iPad|Android/i.test(navigator.userAgent);
  const maxW = small ? 1100 : 1400;
  const doc = await lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    disableAutoFetch: true,
    disableStream: true,
    isEvalSupported: false,
    maxImageSize: small ? 4096 * 4096 : -1,
  }).promise;
  const pages: Page[] = [];
  // One canvas, reused for every page and emptied at the end, instead of one per page.
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d", { alpha: false })!;
  for (let i = 1; i <= doc.numPages; i++) {
    const pg = await doc.getPage(i);
    const v1 = pg.getViewport({ scale: 1 });
    const scale = Math.min(small ? 1.5 : 2, maxW / v1.width);
    const vp = pg.getViewport({ scale });
    canvas.width = Math.round(vp.width);
    canvas.height = Math.round(vp.height);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await pg.render({ canvasContext: ctx, viewport: vp }).promise;
    const blob = await toBlob(canvas, "image/webp", small ? 0.66 : 0.72);
    const asset = await store.putAsset(blob);
    const w = v1.width > v1.height ? 1123 : PAGE_W;
    const h = Math.round(w * (v1.height / v1.width));
    pages.push({
      id: uid(),
      notebookId,
      index: startIndex + i - 1,
      w,
      h,
      template: "blank",
      paper: "#ffffff",
      bg: asset,
      elements: [],
    });
    onProgress?.(i, doc.numPages);
    pg.cleanup();
    // Let the screen breathe between pages so the device never freezes on a long book.
    await new Promise((r) => setTimeout(r, 0));
  }
  canvas.width = canvas.height = 0;
  await doc.destroy();
  return pages;
}

/** Downscales a picture so notes stay small on the device. */
export async function compressImage(file: Blob, max = 1600, quality = 0.8) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const s = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return { blob: await toBlob(c, "image/webp", quality), w: c.width, h: c.height };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function toBlob(c: HTMLCanvasElement, type: string, q?: number) {
  return new Promise<Blob>((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error("Could not encode image"))), type, q),
  );
}

async function imagesFor(store: Store, page: Page) {
  const images = new Map<string, HTMLImageElement>();
  for (const e of page.elements)
    if (e.kind === "image" && !images.has(e.asset)) {
      const u = await store.assetUrl(e.asset);
      if (u) images.set(e.asset, await loadImage(u).catch(() => new Image()));
    }
  const bgUrl = page.bg ? await store.assetUrl(page.bg) : null;
  return { images, bg: bgUrl ? await loadImage(bgUrl).catch(() => null) : null };
}

export async function renderPageCanvas(store: Store, page: Page, scale = 2) {
  const { images, bg } = await imagesFor(store, page);
  const c = document.createElement("canvas");
  c.width = Math.round(page.w * scale);
  c.height = Math.round(page.h * scale);
  const ctx = c.getContext("2d")!;
  ctx.scale(scale, scale);
  drawPage(ctx, page, bg, { images, paper: page.paper, exporting: true });
  return c;
}

export async function exportPdf(
  store: Store,
  title: string,
  pages: Page[],
  onProgress?: (d: number, t: number) => void,
) {
  const { jsPDF } = await import("jspdf");
  let pdf: InstanceType<typeof jsPDF> | null = null;
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i]!;
    const orient = p.w > p.h ? "landscape" : "portrait";
    const ptW = p.w * 0.75,
      ptH = p.h * 0.75;
    if (!pdf)
      pdf = new jsPDF({ orientation: orient, unit: "pt", format: [ptW, ptH], compress: true });
    else pdf.addPage([ptW, ptH], orient);
    const c = await renderPageCanvas(store, p, 2);
    pdf.addImage(c.toDataURL("image/jpeg", 0.85), "JPEG", 0, 0, ptW, ptH, undefined, "FAST");
    onProgress?.(i + 1, pages.length);
  }
  if (!pdf) return;
  await shareOrDownload(pdf.output("blob"), `${safeName(title)}.pdf`);
}

export async function exportPng(store: Store, title: string, page: Page) {
  const c = await renderPageCanvas(store, page, 2);
  await shareOrDownload(
    await toBlob(c, "image/png"),
    `${safeName(title)} - page ${page.index + 1}.png`,
  );
}

export const safeName = (s: string) => s.replace(/[\\/:*?"<>|]+/g, " ").trim() || "Graphite";

export async function shareOrDownload(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* ---------- Backups (.graphite) so notes can move between devices ---------- */
const b64 = (blob: Blob) =>
  new Promise<string>((res) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.readAsDataURL(blob);
  });
const unb64 = async (s: string) => (await fetch(s)).blob();

type Backup = {
  app: "elixir-graphite";
  version: 1;
  exportedAt: number;
  folders: Folder[];
  notebooks: Notebook[];
  pages: Page[];
  assets: Record<string, string>;
  recordings: (Omit<Recording, "blob"> & { blob: string })[];
  elements: (Omit<SavedElement, "assets"> & { assets: Record<string, string> })[];
};

export async function exportBackup(store: Store, notebookIds?: string[]) {
  const all = await store.notebooks();
  const notebooks = notebookIds
    ? all.filter((n) => notebookIds.includes(n.id))
    : all.filter((n) => !n.trashedAt);
  const pages: Page[] = [];
  const assetIds = new Set<string>();
  const recordings: Backup["recordings"] = [];
  for (const nb of notebooks) {
    const ps = await store.pages(nb.id);
    pages.push(...ps);
    for (const p of ps) {
      if (p.bg) assetIds.add(p.bg);
      for (const e of p.elements) if (e.kind === "image") assetIds.add(e.asset);
    }
    for (const c of nb.cards ?? []) {
      if (c.frontImg) assetIds.add(c.frontImg);
      if (c.backImg) assetIds.add(c.backImg);
    }
    if (nb.thumb) assetIds.add(nb.thumb);
    for (const r of await store.recordings(nb.id))
      recordings.push({ ...r, blob: await b64(r.blob) });
  }
  const assets: Record<string, string> = {};
  for (const id of assetIds) {
    const b = await store.asset(id);
    if (b) assets[id] = await b64(b);
  }
  const elements: Backup["elements"] = [];
  if (!notebookIds)
    for (const s of await store.savedElements()) {
      const a: Record<string, string> = {};
      for (const [k, v] of Object.entries(s.assets)) a[k] = await b64(v);
      elements.push({ ...s, assets: a });
    }
  const data: Backup = {
    app: "elixir-graphite",
    version: 1,
    exportedAt: Date.now(),
    folders: notebookIds ? [] : (await store.folders()).filter((f) => !f.trashedAt),
    notebooks,
    pages,
    assets,
    recordings,
    elements,
  };
  const name =
    notebookIds && notebooks.length === 1
      ? notebooks[0]!.title
      : `Graphite backup ${new Date().toISOString().slice(0, 10)}`;
  await shareOrDownload(
    new Blob([JSON.stringify(data)], { type: "application/json" }),
    `${safeName(name)}.graphite`,
  );
}

/** Restores a backup as copies (new ids), so importing twice never overwrites notes. */
export async function importBackup(store: Store, file: File) {
  const data = JSON.parse(await file.text()) as Backup;
  if (data.app !== "elixir-graphite") throw new Error("This isn't a Graphite backup file.");
  const assetMap = new Map<string, string>();
  for (const [id, s] of Object.entries(data.assets))
    assetMap.set(id, await store.putAsset(await unb64(s)));
  const folderMap = new Map<string, string>();
  for (const f of data.folders) folderMap.set(f.id, uid());
  for (const f of data.folders)
    await store.putFolder({
      ...f,
      id: folderMap.get(f.id)!,
      parentId: f.parentId ? (folderMap.get(f.parentId) ?? null) : null,
    });
  const nbMap = new Map<string, string>();
  const now = Date.now();
  for (const nb of data.notebooks) {
    const id = uid();
    nbMap.set(nb.id, id);
    const cards = nb.cards?.map((c: Flashcard) => ({
      ...c,
      frontImg: c.frontImg ? (assetMap.get(c.frontImg) ?? null) : null,
      backImg: c.backImg ? (assetMap.get(c.backImg) ?? null) : null,
    }));
    await store.putNotebook({
      ...nb,
      id,
      folderId: nb.folderId ? (folderMap.get(nb.folderId) ?? null) : null,
      thumb: nb.thumb ? (assetMap.get(nb.thumb) ?? null) : null,
      trashedAt: null,
      openedAt: now,
      ...(cards ? { cards } : {}),
    });
  }
  await store.putPages(
    data.pages
      .filter((p) => nbMap.has(p.notebookId))
      .map((p) => ({
        ...p,
        id: uid(),
        notebookId: nbMap.get(p.notebookId)!,
        bg: p.bg ? (assetMap.get(p.bg) ?? null) : null,
        elements: p.elements.map((e) =>
          e.kind === "image" ? { ...e, asset: assetMap.get(e.asset) ?? e.asset } : e,
        ),
      })),
  );
  for (const r of data.recordings)
    if (nbMap.has(r.notebookId))
      await store.putRecording({
        ...r,
        id: uid(),
        notebookId: nbMap.get(r.notebookId)!,
        blob: await unb64(r.blob),
      });
  for (const s of data.elements ?? []) {
    const a: Record<string, Blob> = {};
    for (const [k, v] of Object.entries(s.assets)) a[k] = await unb64(v);
    await store.putSavedElement({ ...s, id: uid(), assets: a });
  }
  return data.notebooks.length;
}

/* ---------- Flashcard scheduling (SM-2 style) ---------- */
export type Grade = 0 | 1 | 2 | 3; // again, hard, good, easy
export function schedule(c: Flashcard, g: Grade, now = Date.now()): Flashcard {
  const DAY = 86_400_000;
  let { ease, interval, reps, lapses } = c;
  if (g === 0) {
    lapses++;
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, ease - 0.2);
    return { ...c, ease, interval, reps, lapses, due: now + 60_000 };
  }
  reps++;
  if (reps === 1) interval = g === 3 ? 4 : 1;
  else if (reps === 2) interval = g === 1 ? 2 : g === 3 ? 8 : 4;
  else interval = Math.round(interval * (g === 1 ? 1.2 : g === 3 ? ease * 1.3 : ease));
  ease = Math.max(1.3, ease + (g === 1 ? -0.15 : g === 3 ? 0.15 : 0));
  return { ...c, ease, interval, reps, lapses, due: now + interval * DAY };
}
export const newCard = (front = "", back = ""): Flashcard => ({
  id: uid(),
  front,
  back,
  due: 0,
  interval: 0,
  ease: 2.5,
  reps: 0,
  lapses: 0,
  createdAt: Date.now(),
});
