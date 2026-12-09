import type { Question } from "./qbank";

const LETTERS = "ABCDE";

function plain(html: string) {
  return html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

function hasContent(html: unknown) {
  return typeof html === "string" && (plain(html).length > 0 || /<img\b/i.test(html));
}

/** A numbered follow-on question glued into an option, e.g. "1-D, 2-C 3. In OCD, which …?". */
const EMBEDDED_QUESTION = /(^|\s)\d{1,3}\.\s+[A-Z][^?]{12,}\?/;

/**
 * True when a question imported cleanly: a stem, 2–5 real options, an answer that
 * points at one of them, and no option that swallowed the next question.
 * Broken imports are skipped so students never see a jumbled card.
 */
export function isWellFormedQuestion(q: Pick<Question, "stem" | "options" | "answer"> | null | undefined): boolean {
  if (!q || !hasContent(q.stem)) return false;
  const options = Array.isArray(q.options) ? q.options : [];
  if (options.length < 2 || options.length > LETTERS.length) return false;
  if (!options.every(hasContent)) return false;
  if (options.some(o => EMBEDDED_QUESTION.test(plain(o)))) return false;
  if (q.answer != null && q.answer !== "") {
    const k = LETTERS.indexOf(String(q.answer).trim().toUpperCase());
    if (k < 0 || k >= options.length) return false;
  }
  return true;
}
