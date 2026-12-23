import { supabase } from "@/integrations/supabase/client";

/** Marking scheme used for every test: +4 for a correct answer, −1 for a wrong one, 0 when skipped. */
export const MARKS_CORRECT = 4;
export const MARKS_WRONG = -1;

export const SERIES = [
  { key: "Test Series", label: "Grand Tests" },
  { key: "Test Series Mini", label: "Mini Tests" },
  { key: "Test Series subject", label: "Subject Tests" },
] as const;

export type TestRow = {
  id: string;
  title: string;
  series: string;
  session: string;
  sort_order: number;
  num_questions: number;
  total_marks: number;
  duration_minutes: number;
  is_free: boolean;
};
export type TestOption = { label: string; text: string; correct: boolean };
export type TestQuestion = {
  position: number;
  id: string;
  stem: string;
  options: TestOption[];
  answer: string | null;
  explanation: string | null;
  question_images: string[];
  explanation_images: string[];
};
export type TestAttempt = {
  id: string;
  test_id: string;
  answers: Record<string, string>;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
  time_taken_seconds: number | null;
  started_at: string;
  submitted_at: string | null;
};

const IMAGE_BUCKET = "test-images";
export function testImageUrl(file: string) {
  const { data } = supabase.storage.from(IMAGE_BUCKET).getPublicUrl(file);
  return data.publicUrl;
}

export async function fetchTests(): Promise<TestRow[]> {
  const { data, error } = await supabase.from("tests").select("*").order("sort_order");
  if (error) throw error;
  return (data ?? []) as TestRow[];
}

export async function fetchTest(id: string): Promise<TestRow | null> {
  const { data, error } = await supabase.from("tests").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return data as TestRow | null;
}

/** Tests are in preview: only admins and the owner account can open them. */
export async function fetchTestsUnlocked(): Promise<boolean> {
  const { data, error } = await supabase.rpc("tests_unlocked_for_me");
  if (error) throw error;
  return !!data;
}

export async function fetchHasPaidAccess(): Promise<boolean> {
  const { data, error } = await supabase.rpc("has_paid_access");
  if (error) throw error;
  return !!data;
}

/** Questions of a test in order. Returns [] when the test is locked for this user. */
export async function fetchTestQuestions(testId: string): Promise<TestQuestion[]> {
  const { data, error } = await supabase
    .from("test_items")
    .select(
      "position, test_questions(id, stem, options, answer, explanation, question_images, explanation_images)",
    )
    .eq("test_id", testId)
    .order("position");
  if (error) throw error;
  return (data ?? []).flatMap((row) => {
    const q = row.test_questions as unknown as Omit<TestQuestion, "position"> | null;
    return q ? [{ ...q, position: row.position, options: (q.options ?? []) as TestOption[] }] : [];
  });
}

export async function fetchMyAttempts(): Promise<TestAttempt[]> {
  const { data, error } = await supabase
    .from("test_attempts")
    .select("*")
    .not("submitted_at", "is", null)
    .order("submitted_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as unknown as TestAttempt[];
}

export function scoreAnswers(questions: TestQuestion[], answers: Record<string, string>) {
  let correct = 0,
    wrong = 0,
    skipped = 0;
  for (const q of questions) {
    const picked = answers[String(q.position)];
    if (!picked) {
      skipped++;
      continue;
    }
    const right = q.options.find((o) => o.correct)?.label;
    // Questions with no marked answer in the source count as correct for any choice.
    if (!right || picked === right) correct++;
    else wrong++;
  }
  return { correct, wrong, skipped, score: correct * MARKS_CORRECT + wrong * MARKS_WRONG };
}

export async function saveAttempt(input: {
  test_id: string;
  answers: Record<string, string>;
  correct: number;
  wrong: number;
  skipped: number;
  score: number;
  time_taken_seconds: number;
  started_at: string;
}) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Please sign in again");
  const { data, error } = await supabase
    .from("test_attempts")
    .insert({ ...input, user_id: user.id, submitted_at: new Date().toISOString() })
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as TestAttempt;
}

export function formatClock(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600),
    m = Math.floor((s % 3600) / 60),
    sec = s % 60;
  const mm = String(m).padStart(2, "0"),
    ss = String(sec).padStart(2, "0");
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** Saves the post-exam rating (1–5) and optional comment; one per attempt. */
export async function saveTestFeedback(input: {
  attempt_id: string;
  test_id: string;
  rating: number;
  comment: string | null;
}) {
  // test_feedback is newer than the generated database types.
  const { error } = await (
    supabase as unknown as {
      from: (t: string) => {
        insert: (r: object) => Promise<{ error: { code?: string; message: string } | null }>;
      };
    }
  )
    .from("test_feedback")
    .insert(input);
  if (error && error.code !== "23505") throw new Error(error.message); // 23505: already sent for this attempt
}

/** Admins only: rename a test. Row-level security rejects everyone else. */
export async function renameTest(id: string, title: string): Promise<void> {
  const clean = title.trim().slice(0, 120);
  if (!clean) throw new Error("Name can't be empty");
  const { data, error } = await supabase
    .from("tests")
    .update({ title: clean })
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error("Only admins can rename tests.");
}

/** Random questions from the tests library, for the alarm's "solve questions" wake-up mission. */
export async function fetchRandomTestQuestions(n: number): Promise<TestQuestion[]> {
  const { count } = await supabase
    .from("test_questions")
    .select("id", { count: "exact", head: true });
  const total = count ?? 0;
  // Tests are locked for this account (row access returns nothing): use free quiz questions instead.
  if (!total) return randomFreeQuizQuestions(n);
  const picks = new Set<number>();
  while (picks.size < Math.min(n * 2, total)) picks.add(Math.floor(Math.random() * total));
  const rows = await Promise.all(
    [...picks].map(async (off) => {
      const { data } = await supabase
        .from("test_questions")
        .select("id, stem, options, answer, explanation, question_images, explanation_images")
        .range(off, off);
      return data?.[0] as Omit<TestQuestion, "position"> | undefined;
    }),
  );
  return rows
    .filter(
      (q): q is Omit<TestQuestion, "position"> =>
        !!q &&
        Array.isArray(q.options) &&
        (q.options as TestOption[]).length > 1 &&
        (q.options as TestOption[]).some((o) => o.correct),
    )
    .slice(0, n)
    .map((q, i) => ({ ...q, position: i + 1, options: q.options as TestOption[] }));
}

async function randomFreeQuizQuestions(n: number): Promise<TestQuestion[]> {
  const { count } = await supabase
    .from("questions")
    .select("id", { count: "exact", head: true })
    .eq("is_free", true);
  const total = count ?? 0;
  if (!total) return [];
  const picks = new Set<number>();
  while (picks.size < Math.min(n * 2, total)) picks.add(Math.floor(Math.random() * total));
  const rows = await Promise.all(
    [...picks].map(async (off) => {
      const { data } = await supabase
        .from("questions")
        .select("id, stem, options, answer, explanation")
        .eq("is_free", true)
        .range(off, off);
      return data?.[0] as
        | {
            id: number;
            stem: string;
            options: string[] | null;
            answer: string | null;
            explanation: string | null;
          }
        | undefined;
    }),
  );
  const L = "ABCDE";
  return rows
    .filter(
      (q): q is NonNullable<typeof q> =>
        !!q &&
        Array.isArray(q.options) &&
        q.options.length > 1 &&
        !!q.answer &&
        /^[A-E]$/.test(q.answer),
    )
    .slice(0, n)
    .map(
      (q, i) =>
        ({
          id: q.id as unknown as TestQuestion["id"],
          position: i + 1,
          stem: q.stem,
          options: q
            .options!.slice(0, 5)
            .map((text, k) => ({ label: L[k]!, text, correct: L[k] === q.answer })),
          answer: q.answer,
          explanation: q.explanation,
          question_images: [],
          explanation_images: [],
        }) as TestQuestion,
    );
}
