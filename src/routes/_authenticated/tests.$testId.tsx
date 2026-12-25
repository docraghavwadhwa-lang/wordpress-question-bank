import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowLeft, CheckCircle2, ChevronLeft, ChevronRight, FileText, Info, Lock, Star, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/qbank/AppHeader";
import { QuestionHtml } from "@/components/qbank/QuestionHtml";
import { ListenButton } from "@/components/qbank/ListenButton";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { TestShield } from "@/components/security/TestShield";
import { fetchProfile } from "@/lib/profile";
import { cn } from "@/lib/utils";
import {
  fetchTestsUnlocked, fetchTest, fetchTestQuestions, formatClock, formatDuration, MARKS_CORRECT, MARKS_WRONG,
  saveAttempt, saveTestFeedback, scoreAnswers, testImageUrl, type TestAttempt, type TestQuestion, type TestRow,
} from "@/lib/tests";

export const Route = createFileRoute("/_authenticated/tests/$testId")({
  head: () => ({ meta: [{ title: "Test — Elixir" }] }),
  component: ProtectedTestPage,
});

/** `answers` holds saved answers only; `visited` drives the palette status (older saved progress has none). */
type Progress = { startedAt: number; answers: Record<string, string>; marked: number[]; current: number; visited?: number[] };
const storeKey = (id: string) => `elixir-test-progress:${id}`;
function loadProgress(id: string): Progress | null {
  try { const raw = localStorage.getItem(storeKey(id)); return raw ? (JSON.parse(raw) as Progress) : null; } catch { return null; }
}
function saveProgress(id: string, p: Progress | null) {
  try { if (p) localStorage.setItem(storeKey(id), JSON.stringify(p)); else localStorage.removeItem(storeKey(id)); } catch { /* storage full or blocked */ }
}

function ProtectedTestPage() {
  return <TestShield><TestPage /></TestShield>;
}

function TestPage() {
  const { testId } = Route.useParams();
  const test = useQuery({ queryKey: ["test", testId], queryFn: () => fetchTest(testId) });
  const access = useQuery({ queryKey: ["tests_unlocked"], queryFn: fetchTestsUnlocked });
  const unlocked = !!test.data && !!access.data;
  const questions = useQuery({
    queryKey: ["test_questions", testId],
    queryFn: () => fetchTestQuestions(testId),
    enabled: unlocked,
    staleTime: Infinity,
  });
  const [mode, setMode] = useState<"intro" | "instructions" | "running" | "summary" | "feedback" | "result">("intro");
  const [finalProgress, setFinalProgress] = useState<Progress | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<TestAttempt | null>(null);
  useEffect(() => {
    const saved = loadProgress(testId);
    if (saved) setProgress(saved);
  }, [testId]);

  if (test.isLoading || access.isLoading) return <Shell><p className="py-16 text-center text-sm text-muted-foreground">Loading test…</p></Shell>;
  if (!test.data) return <Shell><p className="py-16 text-center text-sm text-muted-foreground">This test doesn't exist.</p></Shell>;

  if (!unlocked) {
    return (
      <Shell>
        <div className="mx-auto max-w-md space-y-4 rounded-2xl border bg-card p-6 text-center">
          <Lock className="mx-auto h-8 w-8 text-primary" />
          <h1 className="text-xl font-bold">{test.data.title}</h1>
          <p className="text-sm text-muted-foreground">Tests are coming soon. This test will open for everyone shortly.</p>
          <Button asChild variant="outline" className="w-full"><Link to="/tests">Back to tests</Link></Button>
        </div>
      </Shell>
    );
  }

  if (mode === "running" && progress && questions.data) {
    return (
      <Runner test={test.data} questions={questions.data} progress={progress}
        onChange={(p) => { setProgress(p); saveProgress(testId, p); }}
        onSubmitted={(a, p) => { saveProgress(testId, null); setFinalProgress(p); setProgress(null); setResult(a); setMode("summary"); }} />
    );
  }

  if (mode === "instructions" && progress && questions.data) {
    return <Instructions test={test.data} onBegin={() => {
      // The clock starts when the student begins, not while they read the instructions.
      const p = { ...progress, startedAt: Date.now() };
      setProgress(p); saveProgress(testId, p); setMode("running");
    }} />;
  }

  if (mode === "summary" && result && finalProgress && questions.data) {
    return <ExamSummary test={test.data} questions={questions.data} progress={finalProgress} onNext={() => setMode("feedback")} />;
  }

  if (mode === "feedback" && result) {
    return <Feedback test={test.data} attempt={result} onDone={() => setMode("result")} />;
  }

  if (mode === "result" && result && questions.data) {
    return <Results test={test.data} questions={questions.data} attempt={result} onRetake={() => { setResult(null); setMode("intro"); }} />;
  }

  const t = test.data;
  const resumable = progress && Date.now() < progress.startedAt + t.duration_minutes * 60_000;
  const start = () => {
    if (resumable && progress) { setMode("running"); return; }
    // Fresh attempt: read the instructions first; nothing is saved until the test begins.
    setProgress({ startedAt: Date.now(), answers: {}, marked: [], current: 0, visited: [] });
    setMode("instructions");
  };
  return (
    <Shell>
      <div className="mx-auto max-w-md space-y-5 rounded-2xl border bg-card p-6">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Session {t.session}</p>
          <h1 className="text-2xl font-bold text-primary">{t.title}</h1>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Questions" value={String(t.num_questions)} />
          <Stat label="Time" value={formatDuration(t.duration_minutes)} />
          <Stat label="Marks" value={String(t.total_marks)} />
        </dl>
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          <li>+{MARKS_CORRECT} for a correct answer, {MARKS_WRONG} for a wrong one, 0 if left blank.</li>
          <li>The timer keeps running if you leave; the test submits itself when time is up.</li>
          <li>Answers and explanations are shown after you submit.</li>
        </ul>
        {questions.isLoading && <p className="text-center text-sm text-muted-foreground">Preparing questions…</p>}
        {questions.error && <p className="text-center text-sm text-destructive">Couldn't load questions. Please refresh.</p>}
        <Button className="w-full" size="lg" disabled={!questions.data?.length} onClick={start}>
          {resumable ? "Resume test" : "Start test"}
        </Button>
        {progress && !resumable && <p className="text-center text-xs text-muted-foreground">Your previous attempt ran out of time; starting fresh.</p>}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-background pb-10">
      <AppHeader />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-5">
        <Link to="/tests" className="inline-flex items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> All tests
        </Link>
        {children}
      </main>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-muted p-2">
      <dt className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{label}</dt>
      <dd className="text-sm font-bold">{value}</dd>
    </div>
  );
}

function Images({ files }: { files: string[] }) {
  if (!files.length) return null;
  return (
    <div className="space-y-2">
      {files.map((f) => (
        <img key={f} src={testImageUrl(f)} alt="" loading="lazy" className="max-h-80 max-w-full rounded-lg border"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = "none"; }} />
      ))}
    </div>
  );
}

// ---------- Exam flow in the NEET PG computer-based-test layout ----------

type Status = "notVisited" | "notAnswered" | "answered" | "marked" | "answeredMarked";

function statusOf(p: Progress, position: number): Status {
  const answered = !!p.answers[String(position)];
  const marked = p.marked.includes(position);
  if (answered && marked) return "answeredMarked";
  if (marked) return "marked";
  if (answered) return "answered";
  return (p.visited ?? []).includes(position) ? "notAnswered" : "notVisited";
}

function countStatuses(p: Progress, questions: TestQuestion[]) {
  const c: Record<Status, number> = { notVisited: 0, notAnswered: 0, answered: 0, marked: 0, answeredMarked: 0 };
  for (const q of questions) c[statusOf(p, q.position)]++;
  return c;
}

const STATUS_TEXT: Record<Status, string> = {
  notVisited: "Not Visited",
  notAnswered: "Not Answered",
  answered: "Answered",
  marked: "Marked for Review",
  answeredMarked: "Answered & Marked for Review (will be considered for evaluation)",
};

/** Palette badge: grey box, red/green shields and purple circles, as on the exam screen. */
function Badge({ status, children, size = "md" }: { status: Status; children: React.ReactNode; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-7 min-w-7 text-xs" : "h-10 min-w-10 text-sm";
  const shape: Record<Status, string> = {
    notVisited: "rounded-md border border-border bg-muted text-foreground",
    notAnswered: "rounded-t-md rounded-b-[45%] bg-[#d9480f] text-white",
    answered: "rounded-b-md rounded-t-[45%] bg-[#2f9e44] text-white",
    marked: "rounded-full bg-[#6741d9] text-white",
    answeredMarked: "rounded-full bg-[#6741d9] text-white",
  };
  return (
    <span className={cn("relative inline-grid place-items-center px-1 font-semibold tabular-nums", box, shape[status])}>
      {children}
      {status === "answeredMarked" && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-card bg-[#2f9e44]" aria-hidden />}
    </span>
  );
}

function Legend({ counts }: { counts: Record<Status, number> }) {
  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-2.5 text-xs">
      {(["answered", "notAnswered", "notVisited", "marked"] as const).map((s) => (
        <div key={s} className="flex items-center gap-2"><Badge status={s} size="sm">{counts[s]}</Badge><span>{STATUS_TEXT[s]}</span></div>
      ))}
      <div className="col-span-2 flex items-center gap-2"><Badge status="answeredMarked" size="sm">{counts.answeredMarked}</Badge><span>{STATUS_TEXT.answeredMarked}</span></div>
    </div>
  );
}

function useCandidate() {
  const { user } = useAuth();
  const profile = useQuery({ queryKey: ["profile", user?.id], queryFn: () => (user ? fetchProfile(user.id) : Promise.resolve(null)), enabled: !!user });
  const name = profile.data?.full_name || (user?.user_metadata?.["full_name"] as string | undefined) || user?.email || "Candidate";
  const photo = profile.data?.avatar_url ?? (user?.user_metadata?.["avatar_url"] as string | undefined) ?? null;
  return { name, photo };
}

function CandidatePhoto({ size = 112 }: { size?: number }) {
  const { name, photo } = useCandidate();
  return (
    <div className="flex flex-col items-center gap-2 text-center">
      {photo
        ? <img src={photo} alt="" referrerPolicy="no-referrer" style={{ width: size, height: size }} className="rounded-md border object-cover" />
        : <span style={{ width: size, height: size }} className="grid place-items-center rounded-md border bg-muted text-2xl font-bold text-primary">{name.slice(0, 1).toUpperCase()}</span>}
      <p className="max-w-[12rem] truncate text-xs font-semibold">{name}</p>
    </div>
  );
}

function ExamFrame({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <header className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-foreground">
        <img src="/elixir-watermark.png" alt="" className="h-7 w-7 rounded bg-white/90 p-0.5" />
        <p className="truncate text-base font-semibold">{title}</p>
      </header>
      {children}
    </div>
  );
}

const MOCK_RULES = [
  "This is a mock test. The questions are for practice only and are not the questions of the actual exam.",
  "The mock test is meant to make you familiar with the computer-based test system used in NEET PG.",
];
const CONDUCT_RULES = [
  "Phones, calculators, notes and other devices are not allowed in the real exam. Practise under the same conditions.",
  "Follow the instructions given on each screen during the exam.",
  "Sit the full test in one go. The timer keeps running even if you leave this page.",
  "Answers and explanations are shown only after you submit.",
];

function InstructionsBody({ test, page }: { test: TestRow; page: number }) {
  if (page === 0) {
    return (
      <div className="space-y-5 text-sm leading-relaxed sm:text-base">
        <p className="text-center">Please read the instructions carefully</p>
        <h3 className="font-semibold underline underline-offset-4">General Instructions:</h3>
        <ol className="list-decimal space-y-3 pl-6">
          <li>Total duration of this test is {formatDuration(test.duration_minutes)} for {test.num_questions} questions.</li>
          <li>The countdown timer at the top of the screen shows the time left. When it reaches zero, the test ends and is submitted by itself.</li>
          <li>
            The Question Palette on the right shows the status of each question using these symbols:
            <ul className="mt-3 space-y-3">
              <li className="flex items-center gap-3"><Badge status="notVisited">1</Badge>You have not visited the question yet.</li>
              <li className="flex items-center gap-3"><Badge status="notAnswered">2</Badge>You have visited the question but not answered it.</li>
              <li className="flex items-center gap-3"><Badge status="answered">3</Badge>You have answered the question. It will be evaluated.</li>
              <li className="flex items-center gap-3"><Badge status="marked">4</Badge>You have marked the question for review and not answered it.</li>
              <li className="flex items-center gap-3"><Badge status="answeredMarked">5</Badge>You have answered and marked the question for review. It will be evaluated.</li>
            </ul>
          </li>
          <li>Marked for Review only means you want to look at the question again. <span className="font-semibold text-destructive">If a question marked for review has an answer selected, that answer will be evaluated.</span></li>
          <li>Each correct answer gets <b>+{MARKS_CORRECT}</b>, each wrong answer <b>{MARKS_WRONG}</b>, and an unanswered question 0.</li>
        </ol>
      </div>
    );
  }
  if (page === 1) {
    return (
      <div className="space-y-5 text-sm leading-relaxed sm:text-base">
        <h3 className="font-semibold underline underline-offset-4">Navigating to a Question:</h3>
        <ol start={6} className="list-decimal space-y-3 pl-6">
          <li>
            To answer a question:
            <ol className="mt-2 list-[lower-roman] space-y-2 pl-6">
              <li>Tap a question number in the Question Palette to go to it. <b>This does not save your answer to the current question.</b></li>
              <li>Tap <b>Save &amp; Next</b> to save your answer and go to the next question.</li>
              <li>Tap <b>Mark for Review &amp; Next</b> to save your answer, mark the question for review and go to the next question.</li>
            </ol>
          </li>
          <li>Tap <b>Question Paper</b> at the top to see all the questions at once.</li>
          <li>Tap <b>Instructions</b> at the top to read these instructions again.</li>
        </ol>
        <h3 className="font-semibold underline underline-offset-4">Answering a Question:</h3>
        <ol start={9} className="list-decimal space-y-3 pl-6">
          <li>
            For a multiple choice question:
            <ol className="mt-2 list-[lower-roman] space-y-2 pl-6">
              <li>Tap an option to select it.</li>
              <li>Tap the selected option again, or tap <b>Clear Response</b>, to deselect it.</li>
              <li>Tap another option to change your answer.</li>
              <li>To save your answer you <b>must</b> tap <b>Save &amp; Next</b>.</li>
              <li>Tap <b>Mark for Review &amp; Next</b> to mark it for review. <span className="font-semibold text-destructive">An answer selected on a question marked for review will be evaluated.</span></li>
            </ol>
          </li>
          <li>To change a saved answer, open that question and answer it again as above.</li>
          <li>Only saved answers are evaluated, including answered questions marked for review.</li>
        </ol>
      </div>
    );
  }
  return (
    <div className="space-y-5 text-sm leading-relaxed sm:text-base">
      <h3 className="font-semibold underline underline-offset-4">Instructions for Mock Test</h3>
      <ol className="list-decimal space-y-2 pl-6">{MOCK_RULES.map((r) => <li key={r}>{r}</li>)}</ol>
      <h3 className="font-semibold">Some important instructions for the exam:</h3>
      <ol className="list-decimal space-y-2 pl-6">{CONDUCT_RULES.map((r) => <li key={r}>{r}</li>)}</ol>
    </div>
  );
}

function Instructions({ test, onBegin }: { test: TestRow; onBegin: () => void }) {
  const [page, setPage] = useState(0);
  const [agreed, setAgreed] = useState(false);
  const last = page === 2;
  return (
    <ExamFrame title={test.title}>
      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="bg-accent/15 px-5 py-3 text-xl font-semibold text-primary sm:text-2xl">{last ? "Other Important Instructions" : "Instructions"}</h2>
          <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-8"><InstructionsBody test={test} page={page} />
            {last && (
              <label className="mt-6 flex items-start gap-3 text-sm font-semibold">
                <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--primary)]" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                I have read and understood the instructions, and I agree to follow them.
              </label>
            )}
          </div>
          <div className="flex items-center justify-between gap-3 border-t px-5 py-3">
            {page > 0 ? <Button variant="outline" onClick={() => setPage(page - 1)}><ChevronLeft className="h-4 w-4" />Previous</Button> : <Button asChild variant="outline"><Link to="/tests"><ChevronLeft className="h-4 w-4" />All tests</Link></Button>}
            {last
              ? <Button size="lg" disabled={!agreed} onClick={onBegin}>I am ready to begin</Button>
              : <Button variant="outline" onClick={() => setPage(page + 1)}>Next<ChevronRight className="h-4 w-4" /></Button>}
          </div>
        </div>
        <aside className="hidden w-72 shrink-0 border-l bg-muted/50 p-6 md:block"><CandidatePhoto size={160} /></aside>
      </div>
    </ExamFrame>
  );
}

function testImagesHtml(files: string[]) {
  return files.map((f) => `<img src="${testImageUrl(f)}" alt="Question image" loading="lazy">`).join(" ");
}

function Runner({ test, questions, progress, onChange, onSubmitted }: {
  test: TestRow; questions: TestQuestion[]; progress: Progress;
  onChange: (p: Progress) => void; onSubmitted: (a: TestAttempt, p: Progress) => void;
}) {
  const qc = useQueryClient();
  const endsAt = progress.startedAt + test.duration_minutes * 60_000;
  const [now, setNow] = useState(Date.now());
  const [paletteOpen, setPaletteOpen] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paperOpen, setPaperOpen] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const q = questions[progress.current]!;
  const key = String(q.position);
  // The option picked on screen; it only counts once saved with Save & Next or Mark for Review & Next.
  const [choice, setChoice] = useState<string | null>(progress.answers[key] ?? null);
  useEffect(() => { setChoice(progressRef.current.answers[key] ?? null); }, [key]);
  const counts = countStatuses(progress, questions);

  useEffect(() => {
    // Opening a question marks it visited.
    if (!(progress.visited ?? []).includes(q.position)) onChange({ ...progress, visited: [...(progress.visited ?? []), q.position] });
  }, [q.position]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    // Phones start with the palette closed so the question has the full width.
    if (window.matchMedia("(max-width: 1023px)").matches) setPaletteOpen(false);
  }, []);

  const submit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true; setSubmitting(true); setConfirmOpen(false);
    const p = progressRef.current;
    const s = scoreAnswers(questions, p.answers);
    try {
      const a = await saveAttempt({
        test_id: test.id, answers: p.answers, ...s,
        time_taken_seconds: Math.round((Math.min(Date.now(), endsAt) - p.startedAt) / 1000),
        started_at: new Date(p.startedAt).toISOString(),
      });
      qc.invalidateQueries({ queryKey: ["test_attempts"] });
      onSubmitted(a, p);
    } catch (e) {
      submittedRef.current = false; setSubmitting(false);
      toast.error(e instanceof Error ? e.message : "Couldn't submit. Check your connection and try again.");
    }
  }, [questions, test.id, endsAt, qc, onSubmitted]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => { if (now >= endsAt) void submit(); }, [now, endsAt, submit]);

  const goto = (p: Progress, i: number) => {
    const next = ((i % questions.length) + questions.length) % questions.length;
    onChange({ ...p, current: next });
    document.getElementById("exam-question")?.scrollTo({ top: 0 });
  };
  const saveNext = () => {
    const answers = { ...progress.answers };
    if (choice) answers[key] = choice; else delete answers[key];
    goto({ ...progress, answers, marked: progress.marked.filter((m) => m !== q.position) }, progress.current + 1);
  };
  const markNext = () => {
    const answers = { ...progress.answers };
    if (choice) answers[key] = choice; else delete answers[key];
    const marked = progress.marked.includes(q.position) ? progress.marked : [...progress.marked, q.position];
    goto({ ...progress, answers, marked }, progress.current + 1);
  };
  const clear = () => {
    setChoice(null);
    const answers = { ...progress.answers }; delete answers[key];
    onChange({ ...progress, answers });
  };
  const jump = (i: number) => { goto(progress, i); if (window.matchMedia("(max-width: 1023px)").matches) setPaletteOpen(false); };
  const remaining = (endsAt - now) / 1000;

  const palette = (
    <div className="flex h-full flex-col">
      <div className="border-b p-4"><Legend counts={counts} /></div>
      <p className="bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">{test.title}</p>
      <div className="min-h-0 flex-1 overflow-y-auto bg-accent/5 p-4">
        <p className="mb-3 text-xs font-semibold">Choose a Question</p>
        <div className="grid grid-cols-5 gap-2.5">
          {questions.map((qq, i) => (
            <button key={qq.position} type="button" onClick={() => jump(i)} aria-label={`Question ${i + 1}: ${STATUS_TEXT[statusOf(progress, qq.position)]}`}
              className={cn("grid place-items-center rounded-md", i === progress.current && "ring-2 ring-ring ring-offset-2 ring-offset-card")}>
              <Badge status={statusOf(progress, qq.position)}>{i + 1}</Badge>
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-[100dvh] flex-col bg-background">
      {/* Top bar: test name, Question Paper and Instructions */}
      <header className="flex items-center gap-2 bg-[#1f2a2b] px-3 py-2 text-sm text-white sm:px-4">
        <p className="min-w-0 flex-1 truncate font-semibold text-[#f2b84b]">{test.title}</p>
        <button type="button" onClick={() => setPaperOpen(true)} className="inline-flex items-center gap-1.5 rounded px-2 py-1 hover:bg-white/10">
          <FileText className="h-4 w-4 text-[#69db7c]" /><span className="hidden sm:inline">Question Paper</span>
        </button>
        <button type="button" onClick={() => setRulesOpen(true)} className="inline-flex items-center gap-1.5 rounded px-2 py-1 hover:bg-white/10">
          <Info className="h-4 w-4 text-[#74c0fc]" /><span className="hidden sm:inline">Instructions</span>
        </button>
      </header>

      <div className="flex min-h-0 flex-1">
        <div className="flex min-w-0 flex-1 flex-col">
          {/* Section row and timer */}
          <div className="flex items-center gap-3 border-b px-3 py-2 sm:px-4">
            <span className="hidden text-sm sm:inline">Section</span>
            <span className="inline-flex items-center gap-1.5 rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground" title={`Answered ${counts.answered + counts.answeredMarked}, Not answered ${counts.notAnswered}, Marked ${counts.marked}`}>
              <span className="max-w-[9rem] truncate sm:max-w-xs">{test.title}</span>
            </span>
            <span className={cn("ml-auto font-semibold tabular-nums sm:mx-auto", remaining < 300 && "text-destructive")}>
              Time Left : {formatClock(remaining)}
            </span>
            <span className="lg:hidden"><MiniPhoto /></span>
          </div>
          <p className="border-b px-3 py-2 text-sm sm:px-4">Question Type : Single Best Response</p>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-3 py-2.5 sm:px-4">
            <p className="text-base font-semibold sm:text-lg">Question No. {progress.current + 1}</p>
            <p className="text-sm sm:text-base">Marks for correct answer : <span className="font-semibold text-[#2f9e44]">+{MARKS_CORRECT}</span>, Negative Marks: <span className="font-semibold text-destructive">{MARKS_WRONG}</span></p>
          </div>

          <div id="exam-question" className="relative min-h-0 flex-1 overflow-y-auto px-4 py-5 sm:px-6">
            <QuestionHtml html={q.stem} className="text-base leading-relaxed sm:text-lg" />
            {q.question_images.length > 0 && <QuestionHtml html={testImagesHtml(q.question_images)} className="mt-4 [&_img]:max-h-96" />}
            <div role="radiogroup" aria-label="Options" className="mt-6 space-y-1">
              {q.options.map((o) => {
                const sel = choice === o.label;
                return (
                  <button key={o.label} type="button" role="radio" aria-checked={sel} onClick={() => setChoice(sel ? null : o.label)}
                    className="flex w-full items-start gap-4 rounded-lg px-2 py-3 text-left text-base hover:bg-muted/60 sm:text-lg">
                    <span className={cn("mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-full border-2", sel ? "border-primary" : "border-muted-foreground/50")}>
                      {sel && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                    </span>
                    <span>{o.text}</span>
                  </button>
                );
              })}
            </div>
            {/* Palette toggle tab, as on the exam screen */}
            <button type="button" onClick={() => setPaletteOpen((v) => !v)} aria-label={paletteOpen ? "Hide question palette" : "Show question palette"}
              className="fixed right-0 top-1/2 z-20 grid h-16 w-6 -translate-y-1/2 place-items-center rounded-l-md bg-[#1f2a2b] text-white lg:absolute lg:right-0">
              {paletteOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          {/* Action bar */}
          <div className="flex flex-wrap items-center gap-2 border-t bg-card px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] sm:px-4">
            <Button variant="secondary" className="border" onClick={markNext}>Mark for Review &amp; Next</Button>
            <Button variant="secondary" className="border" onClick={clear}>Clear Response</Button>
            <Button className="ml-auto" onClick={saveNext}>Save &amp; Next</Button>
            <Button variant="default" className="bg-accent hover:bg-accent/90 lg:hidden" onClick={() => setConfirmOpen(true)} disabled={submitting}>Submit</Button>
          </div>
        </div>

        {/* Right column: candidate photo, palette and Submit */}
        <aside className={cn("w-80 shrink-0 flex-col border-l bg-card",
          paletteOpen ? "fixed inset-y-0 right-0 z-30 flex shadow-2xl lg:static lg:shadow-none" : "hidden")}>
          <div className="flex items-start justify-between border-b p-4">
            <CandidatePhoto size={88} />
            <button type="button" className="rounded p-1 hover:bg-muted lg:hidden" onClick={() => setPaletteOpen(false)} aria-label="Close palette"><ChevronRight className="h-5 w-5" /></button>
          </div>
          <div className="min-h-0 flex-1">{palette}</div>
          <div className="border-t bg-accent/10 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
            <Button className="w-full bg-accent hover:bg-accent/90" size="lg" onClick={() => setConfirmOpen(true)} disabled={submitting}>{submitting ? "Submitting…" : "Submit"}</Button>
          </div>
        </aside>
        {paletteOpen && <button type="button" aria-label="Close palette" className="fixed inset-0 z-20 bg-black/30 lg:hidden" onClick={() => setPaletteOpen(false)} />}
      </div>

      {/* Submit confirmation */}
      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="max-w-md text-center">
          <AlertDialogHeader className="items-center text-center sm:text-center">
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-xl bg-amber-100 text-amber-600"><AlertTriangle className="h-7 w-7" /></span>
            <AlertDialogTitle className="text-center">Are you sure you want to submit the test?</AlertDialogTitle>
            <AlertDialogDescription className="text-center">
              Once you submit, you can't change your answers. You've answered {counts.answered + counts.answeredMarked} of {questions.length} questions. Continue?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="justify-center gap-2 sm:justify-center">
            <AlertDialogAction className="bg-transparent text-accent shadow-none hover:bg-accent/10" onClick={() => void submit()}>Yes</AlertDialogAction>
            <AlertDialogCancel className="bg-accent text-accent-foreground hover:bg-accent/90 hover:text-accent-foreground">No</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Question paper: every question at a glance */}
      <Dialog open={paperOpen} onOpenChange={setPaperOpen}>
        <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col">
          <DialogTitle>Question Paper</DialogTitle>
          <ol className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
            {questions.map((qq, i) => (
              <li key={qq.position} className="rounded-lg border p-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold">Question {i + 1}</span>
                  <Button size="sm" variant="ghost" className="text-accent" onClick={() => { goto(progress, i); setPaperOpen(false); }}>Go to question</Button>
                </div>
                <QuestionHtml html={qq.stem} className="text-sm" />
                <ol className="mt-2 grid gap-1 text-sm text-muted-foreground sm:grid-cols-2">{qq.options.map((o) => <li key={o.label}>{o.label}. {o.text}</li>)}</ol>
              </li>
            ))}
          </ol>
        </DialogContent>
      </Dialog>

      {/* Instructions again */}
      <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
        <DialogContent className="flex max-h-[85vh] max-w-3xl flex-col">
          <DialogTitle>Instructions</DialogTitle>
          <div className="min-h-0 flex-1 space-y-8 overflow-y-auto pr-1">
            <InstructionsBody test={test} page={0} />
            <InstructionsBody test={test} page={1} />
            <InstructionsBody test={test} page={2} />
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function MiniPhoto() {
  const { name, photo } = useCandidate();
  return photo
    ? <img src={photo} alt="" referrerPolicy="no-referrer" className="h-8 w-8 rounded border object-cover" />
    : <span className="grid h-8 w-8 place-items-center rounded border bg-muted text-xs font-bold text-primary">{name.slice(0, 1).toUpperCase()}</span>;
}

function ExamSummary({ test, questions, progress, onNext }: { test: TestRow; questions: TestQuestion[]; progress: Progress; onNext: () => void }) {
  const c = countStatuses(progress, questions);
  const cols: [string, string | number][] = [
    ["Exam Name", test.title],
    ["No. of Questions", questions.length],
    ["Answered", c.answered],
    ["Not Answered", c.notAnswered],
    ["Marked for Review", c.marked],
    ["Answered & Marked for Review (will be considered for evaluation)", c.answeredMarked],
    ["Not Visited", c.notVisited],
  ];
  return (
    <div className="flex min-h-[100dvh] flex-col bg-background">
      <h1 className="bg-accent/15 py-3 text-center text-xl font-semibold text-primary">Exam Summary</h1>
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        {/* Wide screens: one row like the exam; phones: label/value rows */}
        <table className="hidden w-full border-collapse text-center md:table">
          <thead><tr>{cols.map(([h]) => <th key={h} className="border border-primary/40 bg-accent/10 p-3 text-sm font-semibold text-primary">{h}</th>)}</tr></thead>
          <tbody><tr>{cols.map(([h, v]) => <td key={h} className="border border-primary/40 p-3 text-base">{v}</td>)}</tr></tbody>
        </table>
        <dl className="divide-y rounded-lg border md:hidden">
          {cols.map(([h, v]) => <div key={h} className="flex items-center justify-between gap-4 p-3"><dt className="text-sm font-semibold text-primary">{h}</dt><dd className="text-right text-base">{v}</dd></div>)}
        </dl>
        <div className="mt-10 flex justify-center"><Button size="lg" className="min-w-40" onClick={onNext}>Next</Button></div>
      </div>
    </div>
  );
}

function Feedback({ test, attempt, onDone }: { test: TestRow; attempt: TestAttempt; onDone: () => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [sending, setSending] = useState(false);
  async function send() {
    setSending(true);
    try {
      await saveTestFeedback({ attempt_id: attempt.id, test_id: test.id, rating, comment: comment.trim() || null });
      toast.success("Thanks for your feedback");
      onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't send feedback. Please try again.");
      setSending(false);
    }
  }
  return (
    <ExamFrame title={test.title}>
      <div className="flex flex-1 items-start justify-center px-4 py-12">
        <div className="w-full max-w-xl space-y-6 rounded-2xl bg-muted/60 p-6 text-center sm:p-10">
          <h1 className="text-2xl font-bold text-primary">How was your test experience?</h1>
          <div className="flex justify-center gap-2" role="radiogroup" aria-label="Rating">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} onClick={() => setRating(n)}>
                <Star className={cn("h-9 w-9 text-amber-400", n <= rating && "fill-current")} />
              </button>
            ))}
          </div>
          <p className="text-muted-foreground">Your detailed feedback helps us improve.</p>
          <Textarea rows={4} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Tell us what's helping you most or what we can improve. (Optional)" className="bg-card" />
          <div className="flex flex-wrap justify-center gap-3">
            <Button size="lg" variant="secondary" className="border" disabled={!rating || sending} onClick={() => void send()}>{sending ? "Sending…" : "Submit Feedback"}</Button>
            <Button size="lg" onClick={onDone}>See my result</Button>
          </div>
        </div>
      </div>
    </ExamFrame>
  );
}

function Results({ test, questions, attempt, onRetake }: { test: TestRow; questions: TestQuestion[]; attempt: TestAttempt; onRetake: () => void }) {
  const [filter, setFilter] = useState<"all" | "wrong" | "skipped">("all");
  const list = useMemo(() => questions.filter((q) => {
    const picked = attempt.answers[String(q.position)];
    const right = q.options.find((o) => o.correct)?.label;
    if (filter === "skipped") return !picked;
    if (filter === "wrong") return !!picked && !!right && picked !== right;
    return true;
  }), [questions, attempt, filter]);
  const pct = test.total_marks ? Math.round((Math.max(0, attempt.score) / test.total_marks) * 100) : 0;
  return (
    <Shell>
      <div className="space-y-4 rounded-2xl border bg-card p-5">
        <div className="text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{test.title}</p>
          <p className="mt-1 text-4xl font-bold text-primary">{attempt.score}<span className="text-lg text-muted-foreground">/{test.total_marks}</span></p>
          <p className="text-sm text-muted-foreground">{pct}% · {formatClock(attempt.time_taken_seconds ?? 0)} taken</p>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-center">
          <Stat label="Correct" value={String(attempt.correct)} />
          <Stat label="Wrong" value={String(attempt.wrong)} />
          <Stat label="Skipped" value={String(attempt.skipped)} />
        </dl>
        <div className="flex gap-2">
          <Button variant="outline" className="flex-1" onClick={onRetake}>Retake</Button>
          <Button asChild className="flex-1"><Link to="/tests">More tests</Link></Button>
        </div>
        {attempt.wrong > 0 && (
          <Button asChild variant="secondary" className="w-full"><Link to="/tests/mistakes">Open Mistake notebook ({attempt.wrong} added)</Link></Button>
        )}
      </div>

      <div className="flex gap-1.5">
        {(["all", "wrong", "skipped"] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)}
            className={cn("rounded-full border px-3 py-1.5 text-xs font-semibold capitalize",
              filter === f ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground")}>{f}</button>
        ))}
      </div>
      {list.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">Nothing here.</p>}
      <ol className="space-y-4">
        {list.map((q) => {
          const picked = attempt.answers[String(q.position)];
          return (
            <li key={q.position} className="space-y-3 rounded-2xl border bg-card p-4">
              <p className="text-xs font-semibold text-muted-foreground">Question {q.position}</p>
              <QuestionHtml html={q.stem} className="font-medium" />
              <Images files={q.question_images} />
              <div className="space-y-1.5">
                {q.options.map((o) => (
                  <div key={o.label} className={cn("flex items-start gap-2 rounded-lg border p-2 text-sm",
                    o.correct ? "border-emerald-500 bg-emerald-500/10" : picked === o.label ? "border-destructive bg-destructive/10" : "")}>
                    <span className="font-bold">{o.label}.</span><span className="flex-1">{o.text}</span>
                    {o.correct && <CheckCircle2 className="h-4 w-4 text-emerald-600" />}
                    {!o.correct && picked === o.label && <XCircle className="h-4 w-4 text-destructive" />}
                  </div>
                ))}
              </div>
              {!picked && <p className="text-xs font-semibold text-muted-foreground">Not answered</p>}
              {q.explanation && (
                <details className="rounded-lg bg-muted/60 p-3 text-sm">
                  <summary className="cursor-pointer font-semibold">Explanation</summary>
                  <div className="mt-2 space-y-3"><ListenButton html={q.explanation} /><QuestionHtml html={q.explanation} /><Images files={q.explanation_images} /></div>
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </Shell>
  );
}
