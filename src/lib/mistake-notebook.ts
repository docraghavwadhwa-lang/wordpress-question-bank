/** Mistake notebook: every wrong answer from submitted tests, organised by series → test, mirrored into a Graphite notebook. */
import type { Store } from "@/lib/graphite/store";
import type { Notebook, Page } from "@/lib/graphite/types";
import { toBlob } from "@/lib/graphite/io";
import {
  fetchMyAttempts, fetchTestQuestions, fetchTests, SERIES, testImageUrl,
  type TestQuestion, type TestRow,
} from "@/lib/tests";

export type Mistake = {
  key: string; // testId:position
  test: TestRow;
  q: TestQuestion;
  picked: string;
  correct: string | null;
  timesWrong: number;
  lastWrongAt: string;
  /** Answered correctly in a later attempt of the same test. */
  fixed: boolean;
};

export const seriesLabel = (key: string) => SERIES.find((s) => s.key === key)?.label ?? key;
const seriesRank = (key: string) => { const i = SERIES.findIndex((s) => s.key === key); return i < 0 ? 99 : i; };

export async function loadMistakes(): Promise<Mistake[]> {
  const [attempts, tests] = await Promise.all([fetchMyAttempts(), fetchTests()]);
  const byId = new Map(tests.map((t) => [t.id, t]));
  const testIds = [...new Set(attempts.map((a) => a.test_id))].filter((id) => byId.has(id));
  const questions = new Map<string, TestQuestion[]>();
  for (let i = 0; i < testIds.length; i += 4)
    await Promise.all(testIds.slice(i, i + 4).map(async (id) => questions.set(id, await fetchTestQuestions(id).catch(() => []))));
  const out = new Map<string, Mistake>();
  // Oldest first so later attempts decide "fixed".
  for (const a of [...attempts].sort((x, y) => (x.submitted_at ?? "").localeCompare(y.submitted_at ?? ""))) {
    const test = byId.get(a.test_id);
    if (!test) continue;
    for (const q of questions.get(a.test_id) ?? []) {
      const picked = a.answers[String(q.position)];
      if (!picked) continue;
      const right = q.options.find((o) => o.correct)?.label ?? null;
      const key = `${a.test_id}:${q.position}`;
      const prev = out.get(key);
      if (right && picked !== right) {
        out.set(key, { key, test, q, picked, correct: right, timesWrong: (prev?.timesWrong ?? 0) + 1, lastWrongAt: a.submitted_at ?? "", fixed: false });
      } else if (prev) prev.fixed = true;
    }
  }
  return [...out.values()].sort((x, y) =>
    seriesRank(x.test.series) - seriesRank(y.test.series) || x.test.sort_order - y.test.sort_order || x.q.position - y.q.position);
}

export function groupMistakes(list: Mistake[]) {
  const groups: { series: string; tests: { test: TestRow; items: Mistake[] }[] }[] = [];
  for (const m of list) {
    let g = groups.find((x) => x.series === m.test.series);
    if (!g) groups.push((g = { series: m.test.series, tests: [] }));
    let t = g.tests.find((x) => x.test.id === m.test.id);
    if (!t) g.tests.push((t = { test: m.test, items: [] }));
    t.items.push(m);
  }
  return groups;
}

/* ---------- Graphite notebook ---------- */

export const NOTEBOOK_ID = "elixir-mistake-notebook";
const W = 794, H = 1123, M = 56, S = 2;
const INK = "#0a2e30", MUTED = "#5b7072", TEAL = "#178C8E", GREEN = "#15803d", RED = "#dc2626";

function htmlLines(html: string): string[] {
  const box = document.createElement("div");
  box.innerHTML = html;
  box.querySelectorAll("img, script, style").forEach((n) => n.remove());
  box.querySelectorAll("br").forEach((n) => n.replaceWith("\n"));
  box.querySelectorAll("p, div, li, tr, h1, h2, h3, h4").forEach((n) => n.append("\n"));
  box.querySelectorAll("li").forEach((n) => n.prepend("• "));
  box.querySelectorAll("td, th").forEach((n) => n.append("  "));
  return (box.textContent ?? "").split("\n").map((l) => l.replace(/\s+/g, " ").trim()).filter(Boolean);
}

async function fetchBitmap(url: string): Promise<ImageBitmap | null> {
  try {
    const res = await fetch(url, { mode: "cors" });
    if (!res.ok) return null;
    return await createImageBitmap(await res.blob());
  } catch { return null; }
}

type Ctx = CanvasRenderingContext2D;
type Block =
  | { kind: "text"; text: string; font: string; color: string; lh: number; indent?: number; gap?: number; bg?: string }
  | { kind: "image"; img: ImageBitmap }
  | { kind: "label"; text: string; color: string };

function wrap(ctx: Ctx, text: string, width: number): string[] {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(" ")) {
      const t = line ? `${line} ${word}` : word;
      if (ctx.measureText(t).width > width && line) { out.push(line); line = word; } else line = t;
    }
    out.push(line);
  }
  return out;
}

function newCanvas() {
  const c = document.createElement("canvas");
  c.width = W * S; c.height = H * S;
  const ctx = c.getContext("2d")!;
  ctx.scale(S, S);
  ctx.fillStyle = "#ffffff"; ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = "top";
  return { c, ctx };
}

function header(ctx: Ctx, m: Mistake, part: number) {
  ctx.fillStyle = "#0b3a3c"; ctx.fillRect(0, 0, W, 64);
  ctx.fillStyle = "#5fcfcb"; ctx.fillRect(0, 64, W, 3);
  ctx.fillStyle = "#ffffff"; ctx.font = "600 13px system-ui, sans-serif";
  ctx.fillText(`${seriesLabel(m.test.series).toUpperCase()}  ·  ${m.test.title}`.slice(0, 90), M, 16);
  ctx.font = "700 20px Georgia, serif";
  ctx.fillText(`Question ${m.q.position}${part ? " (continued)" : ""}`, M, 34);
  const tag = m.fixed ? "Fixed later" : m.timesWrong > 1 ? `Wrong ${m.timesWrong}×` : "Wrong";
  ctx.font = "700 12px system-ui, sans-serif";
  const tw = ctx.measureText(tag).width + 20;
  ctx.fillStyle = m.fixed ? GREEN : RED;
  ctx.beginPath(); ctx.roundRect(W - M - tw, 22, tw, 24, 12); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.fillText(tag, W - M - tw + 10, 28);
}

function footer(ctx: Ctx, from: number) {
  // Ruled space for handwritten notes in Graphite.
  if (H - 80 - from > 90) {
    ctx.fillStyle = TEAL; ctx.font = "700 12px system-ui, sans-serif";
    ctx.fillText("MY NOTES", M, from + 14);
    ctx.strokeStyle = "rgba(23,140,142,0.22)"; ctx.lineWidth = 1;
    for (let y = from + 44; y < H - 70; y += 30) { ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke(); }
  }
  ctx.fillStyle = MUTED; ctx.font = "11px system-ui, sans-serif";
  ctx.fillText("Elixir · Mistake notebook", M, H - 40);
}

/** Renders one mistake as one or more A4 page images. */
async function renderMistake(m: Mistake): Promise<Blob[]> {
  const blocks: Block[] = [];
  const body = "15px system-ui, sans-serif";
  for (const l of htmlLines(m.q.stem)) blocks.push({ kind: "text", text: l, font: "500 16px system-ui, sans-serif", color: INK, lh: 23, gap: 4 });
  for (const f of m.q.question_images) { const img = await fetchBitmap(testImageUrl(f)); if (img) blocks.push({ kind: "image", img }); }
  blocks.push({ kind: "label", text: "OPTIONS", color: MUTED });
  for (const o of m.q.options) {
    const right = o.correct, mine = o.label === m.picked;
    blocks.push({
      kind: "text", text: `${o.label}.  ${o.text}${right ? "   ✓ correct" : mine ? "   ✗ your answer" : ""}`,
      font: right || mine ? "600 15px system-ui, sans-serif" : body, color: right ? GREEN : mine ? RED : INK, lh: 21, indent: 12, gap: 6,
      bg: right ? "rgba(21,128,61,0.08)" : mine ? "rgba(220,38,38,0.07)" : "rgba(10,46,48,0.04)",
    });
  }
  if (m.q.explanation) {
    blocks.push({ kind: "label", text: "SOLUTION", color: TEAL });
    for (const l of htmlLines(m.q.explanation)) blocks.push({ kind: "text", text: l, font: body, color: INK, lh: 21, gap: 5 });
    for (const f of m.q.explanation_images) { const img = await fetchBitmap(testImageUrl(f)); if (img) blocks.push({ kind: "image", img }); }
  }

  const pages: Blob[] = [];
  let { c, ctx } = newCanvas();
  let part = 0;
  header(ctx, m, part);
  let y = 92;
  const bottom = H - 70;
  const flush = async () => { pages.push(await toBlob(c, "image/webp", 0.82)); ({ c, ctx } = newCanvas()); part++; header(ctx, m, part); y = 92; };
  for (const b of blocks) {
    if (b.kind === "label") {
      if (y + 40 > bottom) await flush();
      y += 10; ctx.fillStyle = b.color; ctx.font = "700 12px system-ui, sans-serif"; ctx.fillText(b.text, M, y); y += 22;
      continue;
    }
    if (b.kind === "image") {
      const maxW = W - 2 * M, maxH = 320;
      const s = Math.min(1, maxW / b.img.width, maxH / b.img.height);
      const w = b.img.width * s, h = b.img.height * s;
      if (y + h + 12 > bottom) await flush();
      ctx.drawImage(b.img, M, y, w, h); y += h + 12;
      continue;
    }
    ctx.font = b.font;
    const pad = b.bg ? 10 : 0;
    const lines = wrap(ctx, b.text, W - 2 * M - (b.indent ?? 0) - pad * 2);
    let i = 0;
    while (i < lines.length) {
      const room = Math.max(1, Math.floor((bottom - y - pad * 2) / b.lh));
      if (room < 1 || bottom - y < b.lh + pad * 2) { await flush(); continue; }
      const take = lines.slice(i, i + room);
      if (b.bg) { ctx.fillStyle = b.bg; ctx.beginPath(); ctx.roundRect(M, y, W - 2 * M, take.length * b.lh + pad * 2, 8); ctx.fill(); }
      ctx.fillStyle = b.color; ctx.font = b.font;
      take.forEach((t, k) => ctx.fillText(t, M + (b.indent ?? 0) + pad, y + pad + k * b.lh + 2));
      y += take.length * b.lh + pad * 2 + (b.gap ?? 0);
      i += take.length;
      if (i < lines.length) await flush();
    }
  }
  footer(ctx, y + 8);
  pages.push(await toBlob(c, "image/webp", 0.82));
  return pages;
}

async function renderIndex(list: Mistake[]): Promise<Blob> {
  const { c, ctx } = newCanvas();
  ctx.fillStyle = "#0b3a3c"; ctx.fillRect(0, 0, W, 210);
  ctx.fillStyle = "#5fcfcb"; ctx.font = "700 13px system-ui, sans-serif"; ctx.fillText("ELIXIR", M, 48);
  ctx.fillStyle = "#fff"; ctx.font = "700 44px Georgia, serif"; ctx.fillText("Mistake notebook", M, 72);
  ctx.font = "15px system-ui, sans-serif"; ctx.fillStyle = "rgba(255,255,255,.8)";
  const fixed = list.filter((m) => m.fixed).length;
  ctx.fillText(`${list.length} mistakes · ${fixed} fixed later · updated ${new Date().toLocaleDateString()}`, M, 136);
  let y = 250;
  for (const g of groupMistakes(list)) {
    if (y > H - 120) break;
    ctx.fillStyle = TEAL; ctx.font = "700 13px system-ui, sans-serif"; ctx.fillText(seriesLabel(g.series).toUpperCase(), M, y); y += 26;
    for (const t of g.tests) {
      if (y > H - 100) { ctx.fillStyle = MUTED; ctx.fillText("…", M, y); y += 24; break; }
      ctx.fillStyle = INK; ctx.font = "15px system-ui, sans-serif";
      ctx.fillText(t.test.title.slice(0, 70), M + 8, y);
      ctx.textAlign = "right"; ctx.fillStyle = RED; ctx.font = "600 15px system-ui, sans-serif";
      ctx.fillText(String(t.items.length), W - M, y); ctx.textAlign = "left";
      ctx.strokeStyle = "rgba(10,46,48,.08)"; ctx.beginPath(); ctx.moveTo(M, y + 24); ctx.lineTo(W - M, y + 24); ctx.stroke();
      y += 32;
    }
    y += 14;
  }
  ctx.fillStyle = MUTED; ctx.font = "12px system-ui, sans-serif";
  ctx.fillText("Write on any page with Graphite's pen and highlighter. New mistakes are added automatically after each test.", M, H - 52);
  return toBlob(c, "image/webp", 0.85);
}

const pageId = (m: Mistake, k: number) => `mk:${m.key}:${k}`;

/** Adds pages for new mistakes and refreshes the index, keeping every handwritten annotation. */
export async function syncMistakeNotebook(store: Store, list: Mistake[], onProgress?: (done: number, total: number) => void) {
  const now = Date.now();
  const existingNb = await store.notebook(NOTEBOOK_ID);
  const nb: Notebook = existingNb && !existingNb.trashedAt ? existingNb : {
    id: NOTEBOOK_ID, title: "Mistake notebook", kind: "pdf", folderId: null,
    cover: { color: "#be123c", pattern: "linen", label: "Mistakes" },
    createdAt: now, updatedAt: now, openedAt: now, favorite: true, trashedAt: null, pageCount: 0,
    defaults: { template: "blank", paper: "#ffffff", w: W, h: H },
  };
  const old = await store.pages(NOTEBOOK_ID);
  const byId = new Map(old.map((p) => [p.id, p]));
  const fresh = list.filter((m) => !byId.has(pageId(m, 0)));
  const out: Page[] = [];
  // Index page: background refreshed, notes kept.
  const indexOld = byId.get("mk:index");
  const indexBg = await store.putAsset(await renderIndex(list));
  if (indexOld?.bg) await store.deleteAsset(indexOld.bg);
  out.push({ ...(indexOld ?? { id: "mk:index", notebookId: NOTEBOOK_ID, w: W, h: H, template: "blank", paper: "#ffffff", elements: [] }), bg: indexBg, index: 0, title: "Index" } as Page);
  let done = 0;
  const rendered = new Map<string, string[]>();
  for (const m of fresh) {
    const blobs = await renderMistake(m);
    rendered.set(m.key, await Promise.all(blobs.map((b) => store.putAsset(b))));
    onProgress?.(++done, fresh.length);
  }
  const keep = new Set<string>(["mk:index"]);
  for (const m of list) {
    const assets = rendered.get(m.key);
    if (assets) assets.forEach((bg, k) => out.push({ id: pageId(m, k), notebookId: NOTEBOOK_ID, index: 0, w: W, h: H, template: "blank", paper: "#ffffff", bg, elements: [], title: `${m.test.title} · Q${m.q.position}` }));
    else for (let k = 0; byId.has(pageId(m, k)); k++) out.push(byId.get(pageId(m, k))!);
    for (let k = 0; byId.has(pageId(m, k)) || assets?.[k]; k++) keep.add(pageId(m, k));
  }
  // Pages the student added themselves stay at the end.
  for (const p of old) if (!p.id.startsWith("mk:")) out.push(p);
  out.forEach((p, i) => (p.index = i));
  await store.putPages(out);
  // Questions no longer in the list (e.g. test removed) keep their notes but move to the end.
  for (const p of old) if (p.id.startsWith("mk:") && !keep.has(p.id)) await store.putPage({ ...p, index: out.length + p.index });
  await store.putNotebook({ ...nb, pageCount: out.length + old.filter((p) => p.id.startsWith("mk:") && !keep.has(p.id)).length, updatedAt: now, trashedAt: null });
  return { added: fresh.length, pages: out };
}
