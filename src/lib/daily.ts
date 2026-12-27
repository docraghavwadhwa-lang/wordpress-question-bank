import { supabase } from "@/integrations/supabase/client";
import { isOffline, networkRead, offlineQuestionIds, offlineQuestionsByIds, OFFLINE_GUIDANCE } from "@/lib/offline-data";
import quotes from "./quotes.json";
import type { Question } from "./qbank";
import { isWellFormedQuestion } from "./question-quality";

/** Local calendar date as YYYY-MM-DD. */
export function todayKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Deterministic 32-bit hash so every visitor sees the same pick for a day. */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Question-of-the-day subjects (stored bank names), rotated evenly. */
export const QOTD_SUBJECTS: { subject: string; weight: number }[] = [
  { subject: "Radiology", weight: 1 },
  { subject: "Medicine", weight: 1 },
  { subject: "Obstetrics & Gyenacology", weight: 1 },
  { subject: "Pediatrics", weight: 1 },
  { subject: "Psychiatry", weight: 1 },
];

export function subjectForDay(key: string) {
  const total = QOTD_SUBJECTS.reduce((a, s) => a + s.weight, 0);
  let r = hash(key + "subject") % total;
  for (const s of QOTD_SUBJECTS) {
    if (r < s.weight) return s.subject;
    r -= s.weight;
  }
  return QOTD_SUBJECTS[0]?.subject ?? "Surgery";
}

export function quoteForDay(key: string): string {
  const list = quotes as string[];
  return list[hash(key + "quote") % list.length] ?? "";
}

export type QotdKind = "vignette" | "oneliner";

/** Plain text of a question stem (HTML tags and entities removed). */
function stemText(html: string) {
  return html.replace(/<[^>]*>/g, " ").replace(/&[a-z#0-9]+;/gi, " ").replace(/\s+/g, " ").trim();
}

const CASE_WORDS = /\b(\d+\s*-?\s*(year|yr|month|day|week)s?[- ]old|presents?|presented|presenting|complain(s|ed|ing)?|brought|admitted|history of|on examination|patient)\b/i;

/** Clinical vignette = a case scenario; single liner = a short direct fact question. */
export function qotdKindOf(stem: string): QotdKind {
  const text = stemText(stem);
  return text.length >= 160 || (text.length >= 90 && CASE_WORDS.test(text)) ? "vignette" : "oneliner";
}

export async function fetchQuestionOfDay(key: string, kind?: QotdKind): Promise<Question & { subject: string }> {
  const subject = subjectForDay(key);
  // How many neighbouring questions to try (for a bad import or the requested style).
  const QOTD_WINDOW = kind ? 120 : 30;
  const fits = (r: Question | undefined) => !!r && isWellFormedQuestion(r) && (!kind || qotdKindOf(r.stem) === kind);
  try {
    if (isOffline()) throw new Error(OFFLINE_GUIDANCE);
    const { count, error } = await networkRead(supabase.from("questions").select("id", { count: "exact", head: true }).eq("subject", subject).eq("is_free", true));
    if (error) throw error;
    const total = Math.max(1, count ?? 1);
    const n = hash(key + "q") % total;
    const window = Math.min(QOTD_WINDOW, total);
    const read = async (from: number, to: number) => {
      const { data, error: e2 } = await networkRead(supabase
        .from("questions")
        .select("id, deck_path, stem, options, answer, explanation")
        .eq("subject", subject)
        .eq("is_free", true)
        .order("id")
        .range(from, to));
      if (e2) throw e2;
      return (data ?? []) as unknown as Question[];
    };
    // Start at today's pick and walk forward (wrapping) to the first cleanly imported question.
    const end = n + window - 1;
    const rows = end < total ? await read(n, end) : [...await read(n, total - 1), ...await read(0, end - total)];
    const pick = rows.find(fits) ?? rows.find(isWellFormedQuestion);
    if (!pick) throw new Error("No question of the day available");
    return { ...pick, subject };
  } catch (e) {
    const ids = await offlineQuestionIds(subject);
    if (!ids?.length) { if (isOffline()) throw new Error(OFFLINE_GUIDANCE); throw e; }
    const start = hash(key + "q") % ids.length;
    const window = Math.min(QOTD_WINDOW, ids.length);
    const tryIds = Array.from({ length: window }, (_, k) => ids[(start + k) % ids.length]).filter((id): id is number => id !== undefined);
    const rows = await offlineQuestionsByIds(tryIds);
    const byId = new Map((rows ?? []).map(r => [Number(r.id), r]));
    const tried = tryIds.map(id => byId.get(Number(id)));
    const question = tried.find(fits) ?? tried.find(isWellFormedQuestion);
    if (!question) throw new Error(OFFLINE_GUIDANCE);
    return { ...question, subject };
  }
}
