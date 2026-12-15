import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Bookmark, CheckCircle2, ChevronLeft, ChevronRight, Clock, Grid3x3, Lock, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/qbank/AppHeader";
import { QuestionHtml } from "@/components/qbank/QuestionHtml";
import { WebOnlyPurchaseNotice } from "@/components/legal/Legal";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { isNativeApp } from "@/lib/native-auth";
import { cn } from "@/lib/utils";
import {
  fetchHasPaidAccess, fetchTest, fetchTestQuestions, formatClock, formatDuration, MARKS_CORRECT, MARKS_WRONG,
  saveAttempt, scoreAnswers, testImageUrl, type TestAttempt, type TestQuestion, type TestRow,
} from "@/lib/tests";

export const Route = createFileRoute("/_authenticated/tests/$testId")({
  head: () => ({ meta: [{ title: "Test — Elixir" }] }),
  component: TestPage,
});

type Progress = { startedAt: number; answers: Record<string, string>; marked: number[]; current: number };
const storeKey = (id: string) => `elixir-test-progress:${id}`;
function loadProgress(id: string): Progress | null {
  try { const raw = localStorage.getItem(storeKey(id)); return raw ? (JSON.parse(raw) as Progress) : null; } catch { return null; }
}
function saveProgress(id: string, p: Progress | null) {
  try { if (p) localStorage.setItem(storeKey(id), JSON.stringify(p)); else localStorage.removeItem(storeKey(id)); } catch { /* storage full or blocked */ }
}

function TestPage() {
  const { testId } = Route.useParams();
  const test = useQuery({ queryKey: ["test", testId], queryFn: () => fetchTest(testId) });
  const paid = useQuery({ queryKey: ["tests_paid_access"], queryFn: fetchHasPaidAccess });
  const unlocked = !!test.data && (test.data.is_free || !!paid.data);
  const questions = useQuery({
    queryKey: ["test_questions", testId],
    queryFn: () => fetchTestQuestions(testId),
    enabled: unlocked,
    staleTime: Infinity,
  });
  const [mode, setMode] = useState<"intro" | "running" | "result">("intro");
  const [progress, setProgress] = useState<Progress | null>(null);
  const [result, setResult] = useState<TestAttempt | null>(null);
  const [native, setNative] = useState(false);
  useEffect(() => {
    setNative(isNativeApp());
    const saved = loadProgress(testId);
    if (saved) setProgress(saved);
  }, [testId]);

  if (test.isLoading || paid.isLoading) return <Shell><p className="py-16 text-center text-sm text-muted-foreground">Loading test…</p></Shell>;
  if (!test.data) return <Shell><p className="py-16 text-center text-sm text-muted-foreground">This test doesn't exist.</p></Shell>;

  if (!unlocked) {
    return (
      <Shell>
        <div className="mx-auto max-w-md space-y-4 rounded-2xl border bg-card p-6 text-center">
          <Lock className="mx-auto h-8 w-8 text-primary" />
          <h1 className="text-xl font-bold">{test.data.title}</h1>
          <p className="text-sm text-muted-foreground">This test is part of Elixir Pro. The first test in every set is free to try.</p>
          {native ? <WebOnlyPurchaseNotice className="text-left" /> : <Button asChild className="w-full"><Link to="/plans">Go Pro</Link></Button>}
        </div>
      </Shell>
    );
  }

  if (mode === "running" && progress && questions.data) {
    return (
      <Runner test={test.data} questions={questions.data} progress={progress}
        onChange={(p) => { setProgress(p); saveProgress(testId, p); }}
        onSubmitted={(a) => { saveProgress(testId, null); setProgress(null); setResult(a); setMode("result"); }} />
    );
  }

  if (mode === "result" && result && questions.data) {
    return <Results test={test.data} questions={questions.data} attempt={result} onRetake={() => { setResult(null); setMode("intro"); }} />;
  }

  const t = test.data;
  const resumable = progress && Date.now() < progress.startedAt + t.duration_minutes * 60_000;
  const start = () => {
    const p: Progress = resumable && progress ? progress : { startedAt: Date.now(), answers: {}, marked: [], current: 0 };
    setProgress(p); saveProgress(testId, p); setMode("running");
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

function Runner({ test, questions, progress, onChange, onSubmitted }: {
  test: TestRow; questions: TestQuestion[]; progress: Progress;
  onChange: (p: Progress) => void; onSubmitted: (a: TestAttempt) => void;
}) {
  const qc = useQueryClient();
  const endsAt = progress.startedAt + test.duration_minutes * 60_000;
  const [now, setNow] = useState(Date.now());
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);
  const q = questions[progress.current]!;
  const key = String(q.position);
  const marked = new Set(progress.marked);
  const answered = Object.keys(progress.answers).length;

  const submit = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true; setSubmitting(true);
    const s = scoreAnswers(questions, progress.answers);
    try {
      const a = await saveAttempt({
        test_id: test.id, answers: progress.answers, ...s,
        time_taken_seconds: Math.round((Math.min(Date.now(), endsAt) - progress.startedAt) / 1000),
        started_at: new Date(progress.startedAt).toISOString(),
      });
      qc.invalidateQueries({ queryKey: ["test_attempts"] });
      onSubmitted(a);
    } catch (e) {
      submittedRef.current = false; setSubmitting(false);
      toast.error(e instanceof Error ? e.message : "Couldn't submit. Check your connection and try again.");
    }
  }, [questions, progress, test.id, endsAt, qc, onSubmitted]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(() => { if (now >= endsAt) void submit(); }, [now, endsAt, submit]);

  const go = (i: number) => { onChange({ ...progress, current: Math.max(0, Math.min(questions.length - 1, i)) }); window.scrollTo({ top: 0 }); };
  const pick = (label: string) => {
    const answers = { ...progress.answers };
    if (answers[key] === label) delete answers[key]; else answers[key] = label;
    onChange({ ...progress, answers });
  };
  const toggleMark = () => {
    const m = new Set(progress.marked);
    if (m.has(q.position)) m.delete(q.position); else m.add(q.position);
    onChange({ ...progress, marked: [...m] });
  };
  const remaining = (endsAt - now) / 1000;

  return (
    <div className="min-h-screen bg-background pb-28">
      <header className="sticky top-0 z-30 border-b bg-card/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2.5">
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">{test.title}</p>
          <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-mono text-sm font-bold tabular-nums",
            remaining < 300 ? "bg-destructive/15 text-destructive" : "bg-muted")}>
            <Clock className="h-3.5 w-3.5" />{formatClock(remaining)}
          </span>
          <Button size="sm" variant="outline" onClick={() => setPaletteOpen(true)} aria-label="All questions"><Grid3x3 className="h-4 w-4" /></Button>
          <Button size="sm" onClick={() => setConfirmOpen(true)} disabled={submitting}>Submit</Button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 px-4 py-5">
        <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
          <span>Question {progress.current + 1} of {questions.length}</span>
          <button type="button" onClick={toggleMark} className={cn("inline-flex items-center gap-1", marked.has(q.position) && "text-amber-600")}>
            <Bookmark className={cn("h-4 w-4", marked.has(q.position) && "fill-current")} />
            {marked.has(q.position) ? "Marked for review" : "Mark for review"}
          </button>
        </div>
        <QuestionHtml html={q.stem} className="text-base font-medium" />
        <Images files={q.question_images} />
        <div className="space-y-2">
          {q.options.map((o) => {
            const sel = progress.answers[key] === o.label;
            return (
              <button key={o.label} type="button" onClick={() => pick(o.label)}
                className={cn("flex w-full items-start gap-3 rounded-xl border bg-card p-3 text-left text-sm transition-colors",
                  sel ? "border-primary bg-primary/10" : "hover:border-primary/40")}>
                <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold",
                  sel ? "border-primary bg-primary text-primary-foreground" : "")}>{o.label}</span>
                <span className="pt-0.5">{o.text}</span>
              </button>
            );
          })}
        </div>
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2.5">
          <Button variant="outline" onClick={() => go(progress.current - 1)} disabled={progress.current === 0}><ChevronLeft className="h-4 w-4" />Previous</Button>
          <span className="text-xs text-muted-foreground">{answered} answered</span>
          {progress.current < questions.length - 1
            ? <Button onClick={() => go(progress.current + 1)}>Next<ChevronRight className="h-4 w-4" /></Button>
            : <Button onClick={() => setConfirmOpen(true)} disabled={submitting}>Finish</Button>}
        </div>
      </nav>

      <Sheet open={paletteOpen} onOpenChange={setPaletteOpen}>
        <SheetContent side="bottom" className="max-h-[80vh] overflow-y-auto">
          <SheetHeader><SheetTitle>Questions</SheetTitle></SheetHeader>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-primary" />Answered</span>
            <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded bg-amber-500" />Marked</span>
            <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border" />Not answered</span>
          </div>
          <div className="mt-4 grid grid-cols-8 gap-1.5 sm:grid-cols-10">
            {questions.map((qq, i) => {
              const a = !!progress.answers[String(qq.position)], m = marked.has(qq.position);
              return (
                <button key={qq.position} type="button" onClick={() => { go(i); setPaletteOpen(false); }}
                  className={cn("h-9 rounded-md border text-xs font-semibold",
                    m ? "border-amber-500 bg-amber-500 text-white" : a ? "border-primary bg-primary text-primary-foreground" : "bg-card",
                    i === progress.current && "ring-2 ring-ring ring-offset-1")}>
                  {i + 1}
                </button>
              );
            })}
          </div>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Submit test?</AlertDialogTitle>
            <AlertDialogDescription>
              You've answered {answered} of {questions.length} questions{marked.size ? ` and marked ${marked.size} for review` : ""}. You can't change answers after submitting.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep going</AlertDialogCancel>
            <AlertDialogAction onClick={() => void submit()}>Submit</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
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
                  <div className="mt-2"><QuestionHtml html={q.explanation} /><Images files={q.explanation_images} /></div>
                </details>
              )}
            </li>
          );
        })}
      </ol>
    </Shell>
  );
}
