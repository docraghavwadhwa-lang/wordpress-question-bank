import type { TestRow } from "./tests";

const ROMAN: Record<string, number> = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** The number in a test name: "Grand Test 12" → 12, "Grand Test Iv" → 4, "M13 …" → 13, "St1" → 1. */
export function testNumber(title: string): number {
  const t = title.toLowerCase().replace(/\(.*?\)/g, " ");
  const m =
    /(?:test|mini|st|^m)\s*#?\s*(\d+)\b/.exec(t) ??
    /\b(\d{1,2})\b(?!\s*q)/.exec(t.replace(/\b(19|20)\d{2}\b/g, " "));
  if (m) return Number(m[1]);
  const r = /\b(?:test|st)\s+(i{1,3}|iv|v|vi{0,3}|ix|x)\b/.exec(t);
  return r ? ROMAN[r[1]!] ?? 999 : 999;
}

/** A sortable date for recall papers: "Ini Cet Nov 2024 Recall" → 2024.11. */
function recallDate(title: string): number {
  const t = title.toLowerCase();
  const y = Number(/\b(20\d{2})\b/.exec(t)?.[1] ?? 0);
  const mi = MONTHS.findIndex((m) => t.includes(m));
  return y + (mi >= 0 ? (mi + 1) / 100 : 0);
}

export type GrandKind = "grand" | "inicet" | "special" | "mock" | "recall";
export const GRAND_KINDS: { key: GrandKind; label: string }[] = [
  { key: "grand", label: "NEET PG grand tests" },
  { key: "inicet", label: "INI-CET pattern grand tests" },
  { key: "special", label: "Special & revision tests" },
  { key: "mock", label: "National mock exams" },
  { key: "recall", label: "Exam recalls" },
];

export function grandKind(title: string): GrandKind {
  const t = title.toLowerCase();
  if (t.includes("recall")) return "recall";
  if (/\bmock\b/.test(t)) return "mock";
  const numbered = /grand test\s*(\d+|[ivx]+\b)/.test(t);
  if (numbered && /ini\s*cet|inicet|aiims/.test(t)) return "inicet";
  if (numbered) return "grand";
  return "special";
}

const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/** Grand tests in the order a student takes them: numbered GTs 1→N, INI-CET GTs, specials, mocks, recalls (oldest first). */
export function sortGrand(list: TestRow[]): TestRow[] {
  const rank = (t: TestRow) => GRAND_KINDS.findIndex((k) => k.key === grandKind(t.title));
  return [...list].sort((a, b) => {
    const k = rank(a) - rank(b);
    if (k) return k;
    if (grandKind(a.title) === "recall") return recallDate(a.title) - recallDate(b.title) || natural(a.title, b.title);
    return testNumber(a.title) - testNumber(b.title) || natural(a.title, b.title);
  });
}

/** Subjects in the usual NEET PG order (pre-clinical → para-clinical → clinical). */
export const SUBJECT_ORDER = [
  "Anatomy", "Physiology", "Biochemistry",
  "Pathology", "Pharmacology", "Microbiology", "Forensic Medicine", "Community Medicine",
  "Ophthalmology", "ENT",
  "Medicine", "Surgery", "Obstetrics & Gynaecology", "Paediatrics", "Orthopaedics",
  "Dermatology", "Psychiatry", "Anaesthesia", "Radiology",
  "Images & clinical", "Mixed high-yield topics", "Numbered mini series",
] as const;

const SUBJECT_RULES: [string, RegExp][] = [
  ["Anatomy", /anatomy|cadaver/],
  ["Physiology", /physiology/],
  ["Biochemistry", /biochem|molecular biology|metabolic|vitamin/],
  ["Pathology", /patholog|histopath|tumou?r markers|bleeding and clotting|\btumou?rs\b/],
  ["Microbiology", /microbio|parasitolog|opportunistic|life cycles/],
  ["Pharmacology", /pharmacolog|drugs? of ?choice|recent drugs/],
  ["Forensic Medicine", /forensic|jurisprudence|crpc|ipc|poison/],
  ["Community Medicine", /community|biostat|vaccin|biomedical waste|national health/],
  ["Ophthalmology", /ophthalm|\bvision|retinal/],
  ["ENT", /\bent\b|hearing|otorhino/],
  ["Obstetrics & Gynaecology", /obstet|gyn|\bobg\b|ovarian/],
  ["Paediatrics", /pa?ediatric/],
  ["Orthopaedics", /orthop|fracture|back ache/],
  ["Dermatology", /dermat|skin lesion/],
  ["Psychiatry", /psychiat/],
  ["Anaesthesia", /an(a)?esth|acls|bls/],
  ["Radiology", /radiolog|radiograph/],
  ["Surgery", /surgery|abdominal|dysphagia|swelling|ulcer|luts|lower urinary/],
  [
    "Medicine",
    /medicine|arrhythm|\becgs?\b|palpitation|chest pain|dyspnea|cough|fever|edema|jaundice|hematuria|proteinuria|renal tubular|adrenal|vasculitis|interstitial lung|malabsorption|diarrh|altered mental|dizziness|tremor|gait|hemoptysis|weight loss|vomiting|emergency|criteria|lab report|covid/,
  ],
  ["Images & clinical", /image|clinical|slides|instrument|graphs|procedures/],
  ["Mixed high-yield topics", /eponym|colours|commons?|superlative|syndromes|investigation|problems|recent updates|numbers|classification|match the following|discharges|revision|nimhans|aiims/],
];

/** Which subject a subject test or mini test belongs to. */
export function testSubject(t: Pick<TestRow, "title" | "series">): string {
  const s = t.title.toLowerCase();
  const subjects = SUBJECT_RULES.slice(0, -2);
  // The subject named first in the title wins ("Surgery Test Ii (… Pediatric Surgery)" is Surgery).
  let best: [string, number] | null = null;
  for (const [name, re] of subjects) {
    const m = re.exec(s);
    if (m && (!best || m.index < best[1])) best = [name, m.index];
  }
  if (best) return best[0];
  if (t.series === "Test Series Mini" && /^(wrwu|neet 2021 mini|mini test \d|m\d+\s)/.test(s.replace(/^#/, ""))) return "Numbered mini series";
  return SUBJECT_RULES.slice(-2).find(([, re]) => re.test(s))?.[0] ?? "Mixed high-yield topics";
}

/** Groups tests by subject (in SUBJECT_ORDER), newest session first, then test number. */
export function groupBySubject(list: TestRow[]): [string, TestRow[]][] {
  const g = new Map<string, TestRow[]>();
  for (const t of list) {
    const k = testSubject(t);
    g.set(k, [...(g.get(k) ?? []), t]);
  }
  const order = (k: string) => {
    const i = (SUBJECT_ORDER as readonly string[]).indexOf(k);
    return i < 0 ? 99 : i;
  };
  return [...g.entries()]
    .sort((a, b) => order(a[0]) - order(b[0]))
    .map(([k, v]) => [
      k,
      [...v].sort((a, b) => b.session.localeCompare(a.session) || testNumber(a.title) - testNumber(b.title) || natural(a.title, b.title)),
    ]);
}

/** Within one session: tests in their natural order. */
export function sortInSession(list: TestRow[], series: string): TestRow[] {
  if (series === "Test Series") return sortGrand(list);
  return [...list].sort((a, b) => testNumber(a.title) - testNumber(b.title) || natural(a.title, b.title));
}
