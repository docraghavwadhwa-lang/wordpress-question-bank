/**
 * Finds badly imported Q-bank questions and proposes repairs that keep every question.
 *
 * The common import fault: the next question was pasted into the last option
 * ("1-D, 2-C, 3-B, 4-A 3. In OCD, which …?") and its options were appended to this
 * question's list. `proposeSplit` cuts the chain back into separate questions so
 * none is lost; the admin then picks the right answer for each recovered one.
 */
const LETTERS = "ABCDE";
export const MAX_OPTIONS = 5;

export type RepairQuestion = {
  id: number;
  subject: string;
  deck_path: string;
  stem: string;
  options: string[];
  answer: string | null;
  explanation: string | null;
};

export type DraftQuestion = { stem: string; options: string[]; answer: string | null; explanation: string | null };

export type Issue =
  | "glued_question"
  | "too_many_options"
  | "too_few_options"
  | "empty_option"
  | "empty_stem"
  | "answer_out_of_range"
  | "duplicate_options";

export const ISSUE_LABEL: Record<Issue, string> = {
  glued_question: "Next question merged into the options",
  too_many_options: "More than 5 options",
  too_few_options: "Fewer than 2 options",
  empty_option: "Blank option",
  empty_stem: "Blank question text",
  answer_out_of_range: "Answer letter doesn't match an option",
  duplicate_options: "Same option repeated",
};

export function plainText(html: string | null | undefined): string {
  return (html ?? "").replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/\s+/g, " ").trim();
}

function hasContent(html: unknown): boolean {
  return typeof html === "string" && (plainText(html).length > 0 || /<img\b/i.test(html));
}

/** "… 3. In OCD, which …" — a question number followed by a capitalised sentence, inside an option. */
const GLUE = /(^|\s)(\d{1,3})\.\s+(?=[A-Z(])/;

/** Position in the HTML string where an embedded "N. Question" starts, outside tags. */
function findGlue(html: string): { cut: number; next: number } | null {
  const parts = html.split(/(<[^>]*>)/);
  let offset = 0;
  for (const part of parts) {
    if (!part.startsWith("<")) {
      const m = GLUE.exec(part);
      // Ignore a number at the very start of an option ("3. Hoarding" style options).
      if (m && m.index + m[1]!.length > 0 && part.slice(0, m.index).trim().length > 0) {
        const rest = part.slice(m.index + m[0].length);
        if (/[a-z]{3,}/.test(rest)) {
          return { cut: offset + m.index, next: offset + m.index + m[0].length };
        }
      }
    }
    offset += part.length;
  }
  return null;
}

export function diagnose(q: Pick<RepairQuestion, "stem" | "options" | "answer">): Issue[] {
  const issues: Issue[] = [];
  const options = Array.isArray(q.options) ? q.options : [];
  if (!hasContent(q.stem)) issues.push("empty_stem");
  if (options.some((o) => typeof o === "string" && findGlue(o))) issues.push("glued_question");
  if (options.length > MAX_OPTIONS) issues.push("too_many_options");
  if (options.length < 2) issues.push("too_few_options");
  if (options.some((o) => !hasContent(o))) issues.push("empty_option");
  if (q.answer != null && q.answer !== "") {
    const k = LETTERS.indexOf(String(q.answer).trim().toUpperCase());
    if (k < 0 || k >= Math.min(options.length, MAX_OPTIONS)) issues.push("answer_out_of_range");
  }
  const seen = new Set<string>();
  for (const o of options) {
    const t = plainText(typeof o === "string" ? o : "").toLowerCase();
    if (!t) continue;
    if (seen.has(t)) { issues.push("duplicate_options"); break; }
    seen.add(t);
  }
  return issues;
}

/**
 * Cut a glued chain back into separate questions. The first keeps the original
 * stem, answer and explanation; recovered ones get no answer so the admin must
 * choose it before saving. Returns null when there is nothing to split.
 */
export function proposeSplit(q: Pick<RepairQuestion, "stem" | "options" | "answer" | "explanation">): DraftQuestion[] | null {
  const options = Array.isArray(q.options) ? q.options : [];
  if (!options.some((o) => typeof o === "string" && findGlue(o))) return null;
  const out: DraftQuestion[] = [{ stem: q.stem, options: [], answer: q.answer, explanation: q.explanation }];
  for (const raw of options) {
    let rest = typeof raw === "string" ? raw : "";
    for (let guard = 0; guard < 10; guard++) {
      const g = findGlue(rest);
      if (!g) break;
      const before = rest.slice(0, g.cut).trim();
      if (before) out[out.length - 1]!.options.push(before);
      // The new stem runs to the end of this option (or to the next glue).
      rest = rest.slice(g.next).trim();
      const nextGlue = findGlue(rest);
      const stem = nextGlue ? rest.slice(0, nextGlue.cut).trim() : rest;
      out.push({ stem, options: [], answer: null, explanation: null });
      rest = nextGlue ? rest.slice(nextGlue.cut).trim() : "";
    }
    if (rest.trim()) out[out.length - 1]!.options.push(rest.trim());
  }
  // A recovered answer letter from the original only stays valid if it is still in range.
  const first = out[0]!;
  if (first.answer && LETTERS.indexOf(first.answer.toUpperCase()) >= first.options.length) first.answer = null;
  return out;
}

/** Ready to save: text, 2–5 filled options, and an answer letter among them. */
export function draftReady(d: DraftQuestion): boolean {
  if (!hasContent(d.stem)) return false;
  if (d.options.length < 2 || d.options.length > MAX_OPTIONS || !d.options.every(hasContent)) return false;
  if (!d.answer) return false;
  const k = LETTERS.indexOf(d.answer.toUpperCase());
  return k >= 0 && k < d.options.length;
}

// ---------------------------------------------------------------------------
// Punctuation

const PUNCT_RULES: [RegExp, string][] = [
  [/(?<!\.)\.\.(?!\.)/g, "."], // ".." → "." (keeps "...")
  [/[ \t]{2,}/g, " "], // double spaces
  [/ +([,;:?!)\]])/g, "$1"], // space before , ; : ? ! )
  [/([a-z]) +\.(?!\.)/gi, "$1."], // space before a full stop ("word ." → "word.")
  [/([([]) +/g, "$1"], // space after ( [
  [/([,;])(?=[A-Za-z])/g, "$1 "], // missing space after , ;
  [/([?!])(?=[A-Z])/g, "$1 "], // missing space after ? !
  [/([a-z]{3,})\.(?=[A-Z][a-z])/g, "$1. "], // missing space after a sentence's full stop
  [/,{2,}/g, ","],
  [/;{2,}/g, ";"],
  [/\?{2,}/g, "?"],
  [/!{2,}/g, "!"],
  [/ ,/g, ","],
];

/** Tidy punctuation in text only: HTML tags, entities and image markup are left untouched. */
export function fixPunctuation(html: string): string {
  if (!html) return html;
  const entities: string[] = [];
  const guarded = html.replace(/&[#a-z0-9]+;/gi, (e) => {
    entities.push(e);
    return `\u0000${entities.length - 1}\u0000`;
  });
  const fixed = guarded
    .split(/(<[^>]*>)/)
    .map((part) => {
      if (part.startsWith("<")) return part;
      let t = part;
      for (const [re, to] of PUNCT_RULES) t = t.replace(re, to);
      return t;
    })
    .join("");
  // eslint-disable-next-line no-control-regex
  const restored = fixed.replace(/\u0000(\d+)\u0000/g, (_, i) => entities[Number(i)] ?? "");
  return restored === html ? html : restored.replace(/^\s+|\s+$/g, (m) => (html.startsWith(m) || html.endsWith(m) ? m : ""));
}

export type PunctuationFix = { stem: string; options: string[]; explanation: string | null; changed: boolean };

export function proposePunctuation(q: Pick<RepairQuestion, "stem" | "options" | "explanation">): PunctuationFix {
  const stem = fixPunctuation(q.stem);
  const options = (q.options ?? []).map((o) => (typeof o === "string" ? fixPunctuation(o) : o));
  const explanation = q.explanation == null ? null : fixPunctuation(q.explanation);
  const changed = stem !== q.stem || explanation !== q.explanation || options.some((o, i) => o !== q.options[i]);
  return { stem, options, explanation, changed };
}
