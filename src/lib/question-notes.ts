import { supabase } from "@/integrations/supabase/client";
import { writeOrQueue } from "@/lib/offline";
import { isNetworkError } from "@/lib/offline-data";

/** Personal study marks on a question's solution: colour highlights and sticky notes. */
export const HIGHLIGHT_COLORS = ["yellow", "pink", "green", "blue"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];
export const NOTE_COLORS = ["teal", "amber", "rose", "sky"] as const;
export type NoteColor = (typeof NOTE_COLORS)[number];

/** Character offsets into the solution's plain text, so marks survive re-renders. */
export type Highlight = { start: number; end: number; color: HighlightColor };
/** `html` holds a copy of the whole explanation when the student saved all of it to a note. */
export type StickyNote = { id: string; text: string; color: NoteColor; quote?: string; html?: string; created_at: string; updated_at: string };
export type QuestionMarks = { highlights: Highlight[]; notes: StickyNote[]; updated_at: string };
export type MarksMap = Record<string, QuestionMarks>;

export const NOTE_MAX_LENGTH = 1000;
/** Longest explanation a note can copy (the longest in the bank is under 7,000 characters). */
export const NOTE_HTML_MAX_LENGTH = 12000;
const EMPTY: QuestionMarks = { highlights: [], notes: [], updated_at: new Date(0).toISOString() };
export function emptyMarks(): QuestionMarks { return { ...EMPTY, highlights: [], notes: [] }; }

/** Adds a highlight: overlapping parts of older highlights give way, touching same-colour ranges merge. */
export function addHighlight(list: Highlight[], next: Highlight): Highlight[] {
  if (next.end <= next.start) return list;
  const out: Highlight[] = [];
  for (const h of list) {
    if (h.end <= next.start || h.start >= next.end) { out.push(h); continue; }
    if (h.start < next.start) out.push({ ...h, end: next.start });
    if (h.end > next.end) out.push({ ...h, start: next.end });
  }
  out.push(next);
  out.sort((a, b) => a.start - b.start);
  const merged: Highlight[] = [];
  for (const h of out) {
    const prev = merged[merged.length - 1];
    if (prev && prev.color === h.color && prev.end >= h.start) prev.end = Math.max(prev.end, h.end);
    else merged.push({ ...h });
  }
  return merged;
}

/** Removes highlighting from a range (or the whole highlight under a tapped point when start === end). */
export function removeHighlight(list: Highlight[], start: number, end: number): Highlight[] {
  if (end <= start) return list.filter(h => !(h.start <= start && h.end > start));
  const out: Highlight[] = [];
  for (const h of list) {
    if (h.end <= start || h.start >= end) { out.push(h); continue; }
    if (h.start < start) out.push({ ...h, end: start });
    if (h.end > end) out.push({ ...h, start: end });
  }
  return out;
}

export function overlapsHighlight(list: Highlight[], start: number, end: number) {
  return list.some(h => (end > start ? h.start < end && h.end > start : h.start <= start && h.end > start));
}

/** Wraps highlighted text in <mark> elements inside an already-rendered solution. */
export function applyHighlights(root: HTMLElement, list: Highlight[]) {
  if (!list.length) return;
  const doc = root.ownerDocument;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text);
  let offset = 0;
  for (const node of nodes) {
    const len = node.data.length;
    const nodeStart = offset;
    offset += len;
    const parts = list.filter(h => h.start < nodeStart + len && h.end > nodeStart);
    if (!parts.length) continue;
    let current: Text = node;
    let consumed = nodeStart;
    for (const h of parts) {
      const from = Math.max(h.start, consumed) - consumed;
      const to = Math.min(h.end, nodeStart + len) - consumed;
      if (to <= from) continue;
      const middle = from > 0 ? current.splitText(from) : current;
      const rest = to - from < middle.data.length ? middle.splitText(to - from) : null;
      {
        const mark = doc.createElement("mark");
        mark.className = `qb-hl qb-hl-${h.color}`;
        mark.dataset["hlStart"] = String(h.start);
        middle.parentNode?.insertBefore(mark, middle);
        mark.appendChild(middle);
      }
      consumed += to;
      if (!rest) break;
      current = rest;
    }
  }
}

/** Plain-text character offsets of a DOM range inside root, or null when it isn't inside. */
export function rangeOffsets(root: HTMLElement, range: Range): { start: number; end: number } | null {
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const before = root.ownerDocument.createRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  const start = before.toString().length;
  const end = start + range.toString().length;
  return end > start ? { start, end } : null;
}

export function textSlice(root: HTMLElement, start: number, end: number) {
  return (root.textContent ?? "").slice(start, end).replace(/\s+/g, " ").trim();
}

function isColor<T extends string>(list: readonly T[], value: unknown): value is T { return typeof value === "string" && (list as readonly string[]).includes(value); }

/** Keeps only well-formed marks, so a bad cache or row can never break the solution view. */
export function cleanMarks(raw: unknown): QuestionMarks {
  const r = (raw ?? {}) as Partial<Record<keyof QuestionMarks, unknown>>;
  const highlights = (Array.isArray(r.highlights) ? r.highlights : [])
    .filter((h): h is Highlight => !!h && Number.isInteger(h.start) && Number.isInteger(h.end) && h.start >= 0 && h.end > h.start && isColor(HIGHLIGHT_COLORS, h.color))
    .map(h => ({ start: h.start, end: h.end, color: h.color }))
    .sort((a, b) => a.start - b.start).slice(0, 200);
  const notes = (Array.isArray(r.notes) ? r.notes : [])
    .filter((n): n is StickyNote => !!n && typeof n.id === "string" && typeof n.text === "string")
    .map(n => ({ id: n.id, text: n.text.slice(0, NOTE_MAX_LENGTH), color: isColor(NOTE_COLORS, n.color) ? n.color : "teal" as NoteColor, ...(typeof n.quote === "string" && n.quote ? { quote: n.quote.slice(0, 300) } : {}), ...(typeof n.html === "string" && n.html ? { html: n.html.slice(0, NOTE_HTML_MAX_LENGTH) } : {}), created_at: String(n.created_at ?? new Date().toISOString()), updated_at: String(n.updated_at ?? n.created_at ?? new Date().toISOString()) }))
    .slice(0, 30);
  const updated_at = typeof r.updated_at === "string" && Number.isFinite(Date.parse(r.updated_at)) ? r.updated_at : EMPTY.updated_at;
  return { highlights, notes, updated_at };
}

/** Newest copy wins when the device cache and the account copy differ. */
export function mergeMarks(local: MarksMap, remote: MarksMap): MarksMap {
  const out: MarksMap = { ...local };
  for (const [id, row] of Object.entries(remote)) {
    const mine = out[id];
    if (!mine || Date.parse(row.updated_at) >= Date.parse(mine.updated_at)) out[id] = row;
  }
  return out;
}

export function newNoteId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function cacheKey(userId: string) { return `qb_notes:${userId}`; }
export function readCachedMarks(userId: string): MarksMap {
  try {
    const raw = JSON.parse(localStorage.getItem(cacheKey(userId)) ?? "{}") as Record<string, unknown>;
    return Object.fromEntries(Object.entries(raw).map(([id, row]) => [id, cleanMarks(row)]));
  } catch { return {}; }
}
function writeCachedMarks(userId: string, patch: MarksMap) {
  try { localStorage.setItem(cacheKey(userId), JSON.stringify({ ...readCachedMarks(userId), ...patch })); } catch { /* storage full: account copy still saves */ }
}

/** Loads the student's marks for these questions (device cache first, account copy when online). */
export async function fetchMarks(userId: string, questionIds: number[]): Promise<MarksMap> {
  const wanted = new Set(questionIds.map(String));
  const cached = Object.fromEntries(Object.entries(readCachedMarks(userId)).filter(([id]) => wanted.has(id)));
  if (typeof navigator !== "undefined" && !navigator.onLine) return cached;
  try {
    const remote: MarksMap = {};
    for (let i = 0; i < questionIds.length; i += 300) {
      const { data, error } = await supabase.from("question_notes").select("question_id,highlights,notes,updated_at")
        .eq("user_id", userId).in("question_id", questionIds.slice(i, i + 300));
      if (error) throw error;
      for (const row of data ?? []) remote[String(row.question_id)] = cleanMarks(row);
    }
    const merged = mergeMarks(cached, remote);
    writeCachedMarks(userId, merged);
    return merged;
  } catch (error) {
    if (isNetworkError(error) || (error as { code?: string })?.code === "42P01" || (error as { code?: string })?.code === "PGRST205") return cached;
    throw error;
  }
}

/** Saves one question's marks on this device and to the account (queued while offline). */
export async function saveMarks(userId: string, questionId: number, marks: QuestionMarks) {
  const row = cleanMarks(marks);
  writeCachedMarks(userId, { [String(questionId)]: row });
  await writeOrQueue({ kind: "upsert_note", row: { user_id: userId, question_id: questionId, highlights: row.highlights, notes: row.notes, updated_at: row.updated_at } });
}

/** One sticky note with where its question sits in the deck tree (subject › chapter › topic). */
export type NoteEntry = { questionId: number; deckPath: string; note: StickyNote };
export type NoteTopic = { topic: string; path: string; notes: NoteEntry[] };
export type NoteChapter = { chapter: string; path: string; count: number; topics: NoteTopic[] };

/** Groups notes by chapter (deck level 2) and topic (deck level 3), newest note first inside a topic. */
export function groupNotesByChapter(entries: NoteEntry[], subject: string): NoteChapter[] {
  const chapters = new Map<string, NoteChapter>();
  for (const entry of entries) {
    const parts = entry.deckPath.split(" > ");
    if (parts[0] !== subject) continue;
    const chapterPath = parts.slice(0, 2).join(" > ");
    const topicPath = parts.length > 2 ? parts.slice(0, 3).join(" > ") : chapterPath;
    let chapter = chapters.get(chapterPath);
    if (!chapter) { chapter = { chapter: parts[1] ?? subject, path: chapterPath, count: 0, topics: [] }; chapters.set(chapterPath, chapter); }
    let topic = chapter.topics.find(t => t.path === topicPath);
    if (!topic) { topic = { topic: parts.length > 2 ? parts[2]! : chapter.chapter, path: topicPath, notes: [] }; chapter.topics.push(topic); }
    topic.notes.push(entry);
    chapter.count++;
  }
  for (const chapter of chapters.values()) for (const topic of chapter.topics) topic.notes.sort((a, b) => b.note.updated_at.localeCompare(a.note.updated_at));
  return [...chapters.values()];
}

function deckCacheKey(userId: string) { return `qb_note_decks:${userId}`; }
function readDeckCache(userId: string): Record<string, string> {
  try { const raw = JSON.parse(localStorage.getItem(deckCacheKey(userId)) ?? "{}"); return raw && typeof raw === "object" ? raw as Record<string, string> : {}; } catch { return {}; }
}

/** Every sticky note the student has written, with its question's deck path (device copy when offline). */
export async function fetchAllNotes(userId: string): Promise<NoteEntry[]> {
  let marks = readCachedMarks(userId);
  const decks = readDeckCache(userId);
  const online = typeof navigator === "undefined" || navigator.onLine;
  if (online) {
    try {
      const remote: MarksMap = {};
      for (let from = 0; ; from += 1000) {
        const { data, error } = await supabase.from("question_notes").select("question_id,highlights,notes,updated_at")
          .eq("user_id", userId).order("question_id").range(from, from + 999);
        if (error) throw error;
        for (const row of data ?? []) remote[String(row.question_id)] = cleanMarks(row);
        if (!data || data.length < 1000) break;
      }
      marks = mergeMarks(marks, remote);
      writeCachedMarks(userId, marks);
      const { data, error } = await supabase.rpc("qb_my_note_decks");
      if (error) throw error;
      for (const row of data ?? []) decks[String(row.question_id)] = row.deck_path;
      try { localStorage.setItem(deckCacheKey(userId), JSON.stringify(decks)); } catch { /* storage full: still shown this time */ }
    } catch (error) {
      if (!isNetworkError(error) && (error as { code?: string })?.code !== "42P01" && (error as { code?: string })?.code !== "PGRST202" && (error as { code?: string })?.code !== "PGRST205") throw error;
    }
  }
  const out: NoteEntry[] = [];
  for (const [id, row] of Object.entries(marks)) {
    const deckPath = decks[id];
    if (!deckPath) continue;
    for (const note of row.notes) out.push({ questionId: Number(id), deckPath, note });
  }
  return out;
}
