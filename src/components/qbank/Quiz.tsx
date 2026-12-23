import { useEffect, useMemo, useRef, useState } from "react";
import { Bookmark, Star, Timer, Flag, StickyNote, Check, X } from "lucide-react";
import { ReportQuestionDialog } from "./ReportQuestionDialog";
import { Button } from "@/components/ui/button";
import { formatAverage, recordAttempt, setBookmark, type Question } from "@/lib/qbank";
import { answerFeedback } from "@/lib/feedback";
import { cn } from "@/lib/utils";
import { QuestionBrand } from "./QuestionBrand";
import { QuestionHtml } from "./QuestionHtml";
import { ListenButton } from "./ListenButton";
import {
  HighlightableSolution,
  NotesSheet,
  StickyNotes,
  useNoteActions,
  useQuestionMarks,
  type NoteDraft,
} from "./SolutionNotes";
import { emptyMarks } from "@/lib/question-notes";
import { splitStemVersions, type StemVersion } from "@/lib/question-versions";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const LETTERS = "ABCDE";
// Each option letter has its own colour in quizzes (tests keep their plain look).
const LETTER_TONES = ["qb-tone-a", "qb-tone-b", "qb-tone-c", "qb-tone-d", "qb-tone-e"];

export type QuizProgress = {
  index: number;
  score: number;
  answered: number;
  spent: { total: number; count: number };
  choices?: Record<string, string | null>;
};

export function Quiz({
  questions,
  timer,
  userId,
  bookmarks,
  bookmarksEnabled = true,
  mode = "practice",
  goal,
  todayCount = 0,
  initial,
  onProgress,
  onFinish,
  onExit,
  onAnswered,
  finishedSlot,
  reviewChoices,
  test = false,
}: {
  questions: Question[];
  timer: number;
  userId: string | null;
  bookmarks: Set<number>;
  bookmarksEnabled?: boolean;
  mode?: "practice" | "blitz" | "review";
  goal?: number;
  todayCount?: number;
  initial?: QuizProgress | undefined;
  onProgress?: (p: QuizProgress) => void;
  onFinish?: (r: {
    score: number;
    answered: number;
    seconds: number;
    choices: Record<string, string | null>;
    completed: boolean;
  }) => void;
  onExit: () => void;
  onAnswered?: () => void;
  finishedSlot?: React.ReactNode;
  reviewChoices?: Record<string, string | null> | undefined;
  /** Test mode: answers stay hidden until the whole test is submitted. */
  test?: boolean;
}) {
  const review = mode === "review";
  const [i, setI] = useState(initial?.index ?? 0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [done, setDone] = useState(review);
  const [timedOut, setTimedOut] = useState(false);
  const isBlitz = mode === "blitz";
  // Beat the Clock always runs like a test: answers stay hidden until the end, no jumping between questions.
  const testLike = test || isBlitz;
  const isTotalTimer = test || isBlitz;
  // Time left on each question, so going back (or ahead) never restarts the 30-second clock.
  const remaining = useRef<Record<string, number>>({});
  const totalTimerSeconds = isBlitz ? timer : timer * questions.length;
  const [left, setLeft] = useState(isTotalTimer ? totalTimerSeconds : timer);
  const testStart = useRef(Date.now());
  const [score, setScore] = useState(initial?.score ?? 0);
  const [answered, setAnswered] = useState(initial?.answered ?? 0);
  const [spent, setSpent] = useState(initial?.spent ?? { total: 0, count: 0 });
  const [choices, setChoices] = useState<Record<string, string | null>>(initial?.choices ?? {});
  const [marks, setMarks] = useState(bookmarks);
  const [reportOpen, setReportOpen] = useState(false);
  const [finished, setFinished] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);
  const skipped = questions
    .map((question, index) => ({ question, index }))
    .filter(({ question }) => !Object.prototype.hasOwnProperty.call(choices, question.id));
  const [today, setToday] = useState(todayCount);
  const [xp, setXp] = useState<number[]>([]);
  const t0 = useRef(Date.now());
  const q = questions[i] as Question;
  const [stemVersion, setStemVersion] = useState<StemVersion>("vignette");
  const versions = useMemo(() => splitStemVersions(q?.stem), [q?.stem]);
  const chooseVersion = (v: StemVersion) => setStemVersion(v);
  const questionIds = useMemo(() => questions.map((question) => question.id), [questions]);
  const { marks: studyMarks, update: updateMarks } = useQuestionMarks(userId, questionIds);
  const noteActions = useNoteActions(updateMarks);
  const [notesOpen, setNotesOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState<NoteDraft | null>(null);
  const noteTotal = Object.values(studyMarks).reduce((n, m) => n + m.notes.length, 0);

  useEffect(() => {
    t0.current = Date.now();
    const saved = review ? reviewChoices : choices;
    setChosen(saved?.[q?.id] ?? null);
    setDone(review || (!testLike && Object.prototype.hasOwnProperty.call(saved ?? {}, q?.id)));
    setTimedOut(
      !testLike &&
        !review &&
        remaining.current[q?.id] === 0 &&
        saved?.[q?.id] == null &&
        Object.prototype.hasOwnProperty.call(saved ?? {}, q?.id),
    );
    setStemVersion("vignette");
    if (!isTotalTimer) setLeft(remaining.current[q?.id] ?? timer);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [i, timer, review]);

  useEffect(() => {
    if (!isTotalTimer && !review && q) remaining.current[q.id] = left;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  useEffect(() => {
    if (!review) onProgress?.({ index: i, score, answered, spent, choices });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, score, answered, spent, choices]);

  useEffect(() => {
    if (!timer || (done && !isTotalTimer) || finished || review) return;
    if (left <= 0 && isTotalTimer) {
      if (test) {
        submitTest();
      } else {
        finishBlitz(false);
      }
      return;
    }
    if (left <= 0) {
      setTimedOut(true);
      answer(null);
      return;
    }
    const id = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, timer, done, finished]);

  function finish(reachedEnd = i + 1 === questions.length && done) {
    setFinished(true);
    const totalSeconds = isBlitz
      ? Math.min(timer, Math.round((Date.now() - testStart.current) / 1000))
      : spent.total;
    onFinish?.({ score, answered, seconds: totalSeconds, choices, completed: reachedEnd });
  }

  /** Beat the Clock: score every pick at the end (picks are never shown while playing). */
  function finishBlitz(completed: boolean) {
    let sc = 0,
      ans = 0;
    for (const question of questions) {
      const letter = choices[question.id];
      if (!letter || !question.answer) continue;
      ans++;
      if (letter === question.answer) sc++;
    }
    const seconds = Math.min(timer, Math.round((Date.now() - testStart.current) / 1000));
    setScore(sc);
    setAnswered(ans);
    setSpent({ total: seconds, count: ans || 1 });
    setFinished(true);
    onFinish?.({ score: sc, answered: ans, seconds, choices, completed });
  }

  /** Move on without answering; a skipped question isn't scored or recorded. */
  function skip() {
    if (i + 1 === questions.length) setSubmitOpen(true);
    else setI(i + 1);
  }
  function complete() {
    if (!review && mode === "practice" && skipped.length) setSubmitOpen(true);
    else finish(true);
  }
  function next() {
    if (i + 1 === questions.length) complete();
    else setI(i + 1);
  }

  /** Score every answer at once, record the attempts, then show results. */
  function submitTest() {
    let sc = 0,
      ans = 0;
    const per = Math.max(
      1,
      (Date.now() - testStart.current) / 1000 / Math.max(1, Object.keys(choices).length),
    );
    for (const question of questions) {
      const letter = choices[question.id];
      if (!letter || !question.answer) continue;
      ans++;
      const ok = letter === question.answer;
      if (ok) sc++;
      if (userId)
        void recordAttempt(userId, question.id, letter, ok, per).then(() => onAnswered?.());
    }
    const seconds = (Date.now() - testStart.current) / 1000;
    setScore(sc);
    setAnswered(ans);
    setSpent({ total: seconds, count: ans || 1 });
    setSubmitOpen(false);
    setFinished(true);
    onFinish?.({ score: sc, answered: ans, seconds, choices, completed: true });
  }

  function answer(letter: string | null) {
    if (testLike) {
      if (!letter) return;
      setChosen(letter);
      setChoices((c) => ({ ...c, [q.id]: letter }));
      return;
    }
    if (done) return;
    setDone(true);
    setChosen(letter);
    setChoices((c) => ({ ...c, [q.id]: letter }));
    let secs = (Date.now() - t0.current) / 1000;
    if (timer) secs = Math.min(timer, Math.max(1, timer - left));
    remaining.current[q.id] = left;
    setSpent((s) => ({ total: s.total + secs, count: s.count + 1 }));
    const correct = !!letter && letter === q.answer;
    if (q.answer && (letter || timer)) setAnswered((a) => a + 1);
    if (letter && q.answer) {
      answerFeedback(correct);
      setToday((t) => t + 1);
    }
    if (correct) {
      setScore((s) => s + 1);
      const k = Date.now();
      setXp((x) => [...x, k]);
      setTimeout(() => setXp((x) => x.filter((v) => v !== k)), 1100);
    }
    // Beat the Clock never reaches here (it runs as a test), so its answers never count towards streaks.
    if (userId && letter && q.answer)
      void recordAttempt(userId, q.id, letter, correct, secs).then(() => onAnswered?.());
  }

  function toggleMark() {
    if (!userId || !bookmarksEnabled) return;
    const on = !marks.has(q.id);
    const next = new Set(marks);
    if (on) next.add(q.id);
    else next.delete(q.id);
    setMarks(next);
    void setBookmark(userId, q.id, on);
  }

  if (finished || !q) {
    const pct = answered ? Math.round((100 * score) / answered) : 0;
    return (
      <div className="mx-auto max-w-lg rounded-2xl border bg-card p-8 text-center shadow-sm">
        <h2 className="text-3xl text-primary">
          {review
            ? "Review complete"
            : mode === "blitz"
              ? "Beat the Clock complete"
              : "Session complete"}
        </h2>
        {!review && (
          <>
            <p className="mt-6 text-5xl font-semibold text-primary">{pct}%</p>
            <p className="mt-2 text-lg">
              Score: {score} / {answered}
            </p>
            <p className="mt-1 text-muted-foreground">
              Average time per question: {formatAverage(spent.total, spent.count)}
            </p>
          </>
        )}
        {mode === "practice" && <RateQbank />}
        {finishedSlot}
        <Button className="mt-8" onClick={onExit}>
          Back to subjects
        </Button>
      </div>
    );
  }

  const crumbs = q.deck_path.split(" > ").slice(1).join(" › ");
  const last = i + 1 === questions.length;

  return (
    <div
      className={cn(
        "quiz-card relative mx-auto max-w-3xl overflow-hidden rounded-2xl border bg-card p-5 shadow-sm sm:p-8",
        !test && "quiz-card-color",
        done &&
          !review &&
          !testLike &&
          (chosen && chosen === q.answer
            ? "quiz-card-right"
            : chosen || timedOut
              ? "quiz-card-wrong"
              : ""),
      )}
    >
      {!test && <span aria-hidden className="quiz-orbs" />}
      <span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-muted">
        <span
          className="block h-full rounded-r-full bg-gradient-to-r from-primary to-[#5fcfcb] transition-[width] duration-500 ease-out"
          style={{ width: `${((i + 1) / Math.max(questions.length, 1)) * 100}%` }}
        />
      </span>
      <span key={q.id} aria-hidden className="quiz-card-sweep" />
      <QuestionBrand />
      {!isBlitz && (
        <div
          className="qb-palette mb-5 flex gap-1.5 overflow-x-auto pb-2"
          aria-label="Question palette"
        >
          {questions.map((question, n) => {
            const saved = review ? reviewChoices : choices;
            const attempted = Object.prototype.hasOwnProperty.call(saved ?? {}, question.id);
            const correct = saved?.[question.id] === question.answer;
            return (
              <Button
                key={question.id}
                variant="outline"
                size="sm"
                onClick={() => setI(n)}
                aria-label={`Go to question ${n + 1}`}
                aria-current={n === i ? "step" : undefined}
                className={cn(
                  "qb-pal-btn h-9 min-w-9 shrink-0 px-2 tabular-nums",
                  attempted &&
                    (test
                      ? "border-primary bg-secondary text-primary"
                      : correct
                        ? "border-success bg-success-soft text-success"
                        : "border-destructive bg-danger-soft text-destructive"),
                  n === i && "qb-pal-current ring-2 ring-ring ring-offset-2 ring-offset-card",
                )}
                style={{ animationDelay: `${Math.min(n, 30) * 18}ms` }}
              >
                {n + 1}
              </Button>
            );
          })}
        </div>
      )}
      {isBlitz && (
        <div className="mb-5 flex gap-1" aria-hidden>
          {questions.map((question, n) => (
            <span
              key={question.id}
              className={cn(
                "h-1.5 flex-1 rounded-full transition-all duration-500",
                n < i
                  ? "bg-amber-400"
                  : n === i
                    ? "bg-amber-400/60 motion-safe:animate-pulse"
                    : "bg-muted",
              )}
            />
          ))}
        </div>
      )}
      <div className="pointer-events-none absolute right-6 top-14 z-10">
        {xp.map((k) => (
          <span
            key={k}
            className="qb-xp absolute right-0 font-display text-xl font-semibold text-success"
          >
            +1 Drop 💧
          </span>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden>
        {xp.map((k) => (
          <span key={k} className="quiz-burst">
            {Array.from({ length: 10 }, (_, n) => (
              <i
                key={n}
                style={{
                  ["--a" as string]: `${n * 36}deg`,
                  ["--c" as string]: ["#5fcfcb", "#fbbf24", "#22c55e", "#f472b6", "#60a5fa"][n % 5],
                }}
              />
            ))}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
        <span className="font-semibold text-primary">
          {mode === "blitz" && "Beat the Clock · "}
          {review && "Reading · "}
          {test && "Test · "}
          <>
            Question {i + 1} of {questions.length}
          </>
        </span>
        {timer > 0 && !review && (
          <span
            className={cn(
              "inline-flex items-center gap-1 font-semibold",
              left <= 10 && "text-destructive",
            )}
          >
            <Timer className="h-4 w-4" />{" "}
            {isTotalTimer && !isBlitz
              ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`
              : `${left}s`}
          </span>
        )}
        <span className="min-w-0 flex-1 truncate">{crumbs}</span>
        {userId && (review || noteTotal > 0) && (
          <button
            type="button"
            onClick={() => setNotesOpen(true)}
            title="Sticky notes"
            aria-label={`Sticky notes (${noteTotal})`}
            className="relative rounded-full p-2 text-accent hover:bg-muted"
          >
            <StickyNote className="h-5 w-5" />
            {noteTotal > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-none text-accent-foreground tabular-nums">
                {noteTotal > 99 ? "99+" : noteTotal}
              </span>
            )}
          </button>
        )}
        {userId && bookmarksEnabled && (
          <button
            type="button"
            onClick={toggleMark}
            aria-pressed={marks.has(q.id)}
            title={marks.has(q.id) ? "Remove bookmark" : "Bookmark this question"}
            className="rounded-full p-2 text-accent hover:bg-muted"
          >
            <Bookmark className={cn("h-5 w-5", marks.has(q.id) && "fill-current")} />
          </button>
        )}
      </div>
      {timer > 0 && !review && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full bg-accent transition-all duration-1000 ease-linear")}
            style={{
              width: `${Math.max(0, Math.min(100, (100 * left) / (isTotalTimer ? totalTimerSeconds : timer)))}%`,
            }}
          />
        </div>
      )}
      {versions && (
        <div
          role="tablist"
          aria-label="Question version"
          className="mt-5 inline-flex rounded-full border border-border bg-muted p-1"
        >
          {(
            [
              ["vignette", "Clinical vignette"],
              ["oneLiner", "Single liner"],
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              type="button"
              role="tab"
              aria-selected={stemVersion === v}
              onClick={() => chooseVersion(v)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all",
                stemVersion === v
                  ? "bg-card text-primary shadow-sm ring-1 ring-accent/40"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <QuestionHtml
        key={`stem-${q.id}-${stemVersion}`}
        html={
          versions ? (stemVersion === "oneLiner" ? versions.oneLiner : versions.vignette) : q.stem
        }
        className={cn(versions ? "mt-4" : "mt-5", "quiz-stem-in text-lg leading-relaxed")}
      />

      <div key={`opts-${q.id}`} className="mt-6 space-y-2.5">
        {q.options.length
          ? q.options.map((o, k) => {
              const L = LETTERS[k] ?? String(k);
              const right = done && q.answer === L;
              const wrong = done && chosen === L && q.answer !== L;
              return (
                <div
                  key={L}
                  role="button"
                  tabIndex={done ? -1 : 0}
                  aria-disabled={done}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      answer(L);
                    }
                  }}
                  onClick={() => answer(L)}
                  style={{ animationDelay: `${k * 45}ms` }}
                  className={cn(
                    "quiz-opt group flex w-full items-center gap-3 rounded-2xl border bg-card px-3 py-3 text-left leading-snug shadow-sm transition-all duration-200 sm:px-4",
                    !done &&
                      "cursor-pointer hover:-translate-y-px hover:border-accent/70 hover:shadow-md active:scale-[0.99]",
                    done && !right && !wrong && "opacity-70",
                    right && "quiz-opt-right border-success bg-success-soft",
                    wrong && "quiz-opt-wrong border-destructive bg-danger-soft",
                    testLike && chosen === L && "border-primary bg-secondary ring-1 ring-primary",
                  )}
                >
                  <span className="sr-only">{L}.</span>
                  <span
                    aria-hidden="true"
                    className={cn(
                      "grid h-8 w-8 shrink-0 place-items-center rounded-full border text-sm font-bold transition-colors duration-200",
                      right
                        ? "border-success bg-success text-white"
                        : wrong
                          ? "border-destructive bg-destructive text-white"
                          : testLike && chosen === L
                            ? "border-primary bg-primary text-primary-foreground"
                            : test
                              ? "border-border bg-muted/60 text-primary group-hover:border-accent group-hover:text-accent"
                              : cn("qb-letter", LETTER_TONES[k]),
                    )}
                  >
                    {right ? (
                      <Check className="h-4 w-4" strokeWidth={3} />
                    ) : wrong ? (
                      <X className="h-4 w-4" strokeWidth={3} />
                    ) : (
                      L
                    )}
                  </span>
                  <QuestionHtml html={o} className="min-w-0 flex-1 break-words" />
                </div>
              );
            })
          : !done && <Button onClick={() => answer(null)}>Show answer</Button>}
      </div>

      {done && (
        <div key={`exp-${q.id}`} className="quiz-exp-in mt-6 space-y-3">
          {review && reviewChoices && (
            <p className="text-sm font-medium text-primary">
              Your answer: {chosen ?? "Not answered"} · Correct answer: {q.answer ?? "Not set"}
            </p>
          )}
          {timedOut && <p className="font-semibold text-destructive">Time's up!</p>}
          {!q.answer && (
            <p className="rounded-lg bg-muted px-4 py-2 text-sm">
              No answer key is set for this question. Read the explanation.
            </p>
          )}
          {q.explanation && <ListenButton html={q.explanation} />}
          {q.explanation &&
            (userId ? (
              <HighlightableSolution
                html={q.explanation}
                highlights={studyMarks[String(q.id)]?.highlights ?? []}
                onChange={(highlights) => updateMarks(q.id, (m) => ({ ...m, highlights }))}
                onNote={(quote) =>
                  setNoteDraft({ text: "", color: "teal", ...(quote ? { quote } : {}) })
                }
                className="rounded-xl bg-secondary p-4 text-sm leading-relaxed sm:p-5"
              />
            ) : (
              <QuestionHtml
                html={q.explanation}
                className="rounded-xl bg-secondary p-4 text-sm leading-relaxed sm:p-5"
              />
            ))}
          {userId && (
            <StickyNotes
              marks={studyMarks[String(q.id)] ?? emptyMarks()}
              draft={noteDraft}
              setDraft={setNoteDraft}
              onSave={(draft) => {
                noteActions.save(q.id, draft);
                setNoteDraft(null);
              }}
              onDelete={(note) => noteActions.remove(q.id, note)}
              explanation={q.explanation}
            />
          )}
        </div>
      )}
      {userId && (
        <NotesSheet
          open={notesOpen}
          onOpenChange={setNotesOpen}
          questions={questions}
          marks={studyMarks}
          current={i}
          onJump={setI}
        />
      )}

      {/* Report Question Action */}
      <div className="mt-6 flex items-center justify-between border-t border-border/40 pt-3">
        <span className="text-xs text-muted-foreground/70 font-mono">Question #{q.id}</span>
        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-destructive transition-colors py-1 px-2.5 rounded-md hover:bg-destructive/10 cursor-pointer"
          title="Report an issue or error with this question"
        >
          <Flag className="h-3.5 w-3.5" />
          <span>Report Question</span>
        </button>
      </div>

      <ReportQuestionDialog
        questionId={q.id}
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
      />

      {isBlitz ? (
        <div className="mt-8 flex flex-wrap justify-end gap-3">
          {!chosen && !last && (
            <Button variant="ghost" onClick={() => setI(i + 1)}>
              Skip
            </Button>
          )}
          {last ? (
            <Button onClick={() => finishBlitz(true)}>Submit</Button>
          ) : (
            <Button disabled={!chosen} onClick={() => setI(i + 1)}>
              Next
            </Button>
          )}
        </div>
      ) : test ? (
        <>
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            <Button variant="outline" disabled={i === 0} onClick={() => setI(i - 1)}>
              Previous
            </Button>
            <div className="flex gap-2">
              {!last && (
                <Button variant="outline" onClick={() => setI(i + 1)}>
                  Next
                </Button>
              )}
              <Button onClick={() => setSubmitOpen(true)}>Submit test</Button>
            </div>
          </div>
          <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
            <DialogContent className="max-w-sm">
              <DialogTitle className="font-display text-2xl text-primary">Submit test?</DialogTitle>
              <DialogDescription>
                {questions.length - Object.keys(choices).length} of {questions.length} questions
                unanswered. Answers and explanations appear after you submit.
              </DialogDescription>
              <Button onClick={submitTest}>Submit test</Button>
              <Button variant="outline" onClick={() => setSubmitOpen(false)}>
                Keep going
              </Button>
            </DialogContent>
          </Dialog>
        </>
      ) : (
        <>
          <div className="mt-8 flex flex-wrap justify-between gap-3">
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => finish()}>
                End session
              </Button>
              {review && i > 0 && (
                <Button variant="outline" onClick={() => setI(i - 1)}>
                  Previous
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              {!done && !review && (
                <Button variant="ghost" onClick={skip}>
                  Skip
                </Button>
              )}
              <Button disabled={!done} onClick={next}>
                {last ? "Finish" : "Next"}
              </Button>
            </div>
          </div>
          <Dialog open={submitOpen} onOpenChange={setSubmitOpen}>
            <DialogContent className="max-w-sm">
              <DialogTitle className="font-display text-2xl text-primary">
                Ready to submit?
              </DialogTitle>
              <DialogDescription>
                {skipped.length} skipped {skipped.length === 1 ? "question" : "questions"} left in
                this Q-bank.
              </DialogDescription>
              <Button
                onClick={() => {
                  setSubmitOpen(false);
                  finish(true);
                }}
              >
                Submit
              </Button>
              <Button variant="outline" onClick={() => setSubmitOpen(false)}>
                Cancel
              </Button>
            </DialogContent>
          </Dialog>
        </>
      )}
    </div>
  );
}

/** Students can rate a Q-bank after finishing it; the displayed Q-bank rating stays fixed at 5 stars. */
function RateQbank() {
  const [stars, setStars] = useState(0);
  return (
    <div className="mt-6 rounded-xl bg-secondary p-4">
      <p className="text-sm font-medium text-primary">
        {stars ? "Thanks for rating this quiz!" : "How was this quiz?"}
      </p>
      <div className="mt-2 flex justify-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            onClick={() => setStars(n)}
            className="rounded p-1"
          >
            <Star
              className={cn(
                "h-7 w-7 text-gold transition-transform hover:scale-110",
                n <= stars && "fill-current",
              )}
            />
          </button>
        ))}
      </div>
    </div>
  );
}
