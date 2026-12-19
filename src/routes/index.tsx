// @refresh reset
import { BusinessLine, LegalLinks, MEDICAL_DISCLAIMER } from "@/components/legal/Legal";
import { canonical, HOME_DESCRIPTION, HOME_JSON_LD, HOME_TITLE } from "@/lib/seo";
import { useLibraryTimer } from "@/contexts/LibraryTimerContext";
import { TodayTodoListSheet } from "@/components/library/TodayTodoListSheet";
import { ForestFocusGoalCard } from "@/components/library/ForestFocusGoalCard";
import { fetchDailyFocusTime, fetchStudyTodos, fetchUserBuddies } from "@/lib/library";
import { fetchProfile } from "@/lib/profile";
import { createFileRoute, Link, useLocation } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import {
  BookOpenCheck,
  Bookmark,
  CircleAlert,
  History,
  Clock,
  Flame,
  PlayCircle,
  Sparkles,
  StickyNote,
  ArrowRight,
} from "lucide-react";
import { openElixirAI } from "@/components/qbank/ElixirAI";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { BlitzCard, BlitzRankLine } from "@/components/qbank/Blitz";
import { BLITZ_TIMER, fetchBlitz, saveBlitz } from "@/lib/blitz";
import { todayKey } from "@/lib/daily";
import { SubjectGrid, type Pick } from "@/components/qbank/SubjectGrid";
import { QuizSettings } from "@/components/qbank/QuizSettings";
import { Quiz } from "@/components/qbank/Quiz";
import { AppHeader } from "@/components/qbank/AppHeader";
import { Celebration } from "@/components/qbank/Celebration";
import { useAuth } from "@/hooks/use-auth";
import { useStreak } from "@/hooks/use-streak";
import { tierFor } from "@/lib/streak";
import { QuestionOfTheDay, QuoteOfTheDay } from "@/components/qbank/Daily";
import { PushToggle } from "@/components/qbank/PushToggle";
import { OfflineDownload } from "@/components/qbank/OfflineDownload";
import { Bookmarks } from "@/components/qbank/Bookmarks";
import { StickyNotesBrowser } from "@/components/qbank/StickyNotesBrowser";
import {
  fetchQuizReviews,
  availableReviews,
  REVIEW_WINDOW_MS,
  saveQuizReview,
  type QuizReview,
} from "@/lib/quiz-reviews";
import { toast } from "sonner";
import { isNativeApp } from "@/lib/native-auth";
import { offlineErrorMessage } from "@/lib/offline-data";
import { GoogleSignInButton } from "@/components/qbank/GoogleSignInButton";
import {
  fetchAccess,
  fetchPlanSubjects,
  lockedSubjects,
  subscriptionActive,
} from "@/lib/subscriptions";
import { Feature, useFeatures } from "@/components/qbank/FeatureGate";
import { OpeningScreen } from "@/components/qbank/OpeningScreen";
import { ExploreLinks } from "@/components/seo/PublicPage";
import { TrialCountdown } from "@/components/qbank/TrialRequest";
import { AmbiencePopover } from "@/components/ambience/AmbiencePopover";

function Landing() {
  return (
    <main
      data-sign-in-landing
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-brand px-6 py-16 text-center text-brand-foreground"
    >
      <h1 className="sr-only">
        Elixir: medical MCQ question bank for NEET PG, INI-CET, FMGE and MBBS
      </h1>
      <img
        src="/elixir-landing-logo.webp"
        alt="Elixir by Nirmaya Care"
        width={801}
        height={738}
        className="h-auto w-56 max-w-[70vw] sm:w-72"
      />
      <p className="mt-6 text-xs font-semibold uppercase tracking-[0.24em] text-brand-foreground/75">
        16,000+ MCQs · 19 subjects
      </p>
      <GoogleSignInButton className="mt-[118px] rounded-full px-8 shadow-lg" />
      <footer className="mt-16 flex max-w-xl flex-col items-center gap-2 px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-brand-foreground/75">
        <p className="text-[11px] leading-snug">{MEDICAL_DISCLAIMER}</p>
        <ExploreLinks className="justify-center text-brand-foreground/90" />
        <LegalLinks className="justify-center text-brand-foreground/90" />
        <BusinessLine className="text-[11px]" />
      </footer>
    </main>
  );
}
import {
  fetchBookmarkIds,
  fetchDeckQuestions,
  fetchDecks,
  fetchMarked,
  fetchQuestionsByIds,
  fetchStats,
  loadSession,
  loadTestPartial,
  saveTestPartial,
  type PartialAttempt,
  saveSession,
  shuffle,
  type Question,
  type SavedSession,
} from "@/lib/qbank";
import type { QuizProgress } from "@/components/qbank/Quiz";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: HOME_TITLE },
      { name: "description", content: HOME_DESCRIPTION },
      { property: "og:title", content: HOME_TITLE },
      { property: "og:description", content: HOME_DESCRIPTION },
      { property: "og:type", content: "website" },
      ...canonical("/").meta,
    ],
    links: canonical("/").links,
    scripts: [{ type: "application/ld+json", children: JSON.stringify(HOME_JSON_LD) }],
  }),
  component: Index,
});

type ActiveQuiz = {
  runId: string;
  qs: Question[];
  timer: number;
  marks: Set<number>;
  title: string;
  quizKey: string;
  mode: "practice" | "blitz" | "review";
  initial?: QuizProgress | undefined;
  reviewChoices?: Record<string, string | null> | undefined;
  test?: boolean;
};

function Index() {
  const { user, ready } = useAuth();
  const qc = useQueryClient();
  const features = useFeatures();
  const decks = useQuery({ queryKey: ["decks"], queryFn: fetchDecks, enabled: !!user });
  const stats = useQuery({ queryKey: ["stats", user?.id], queryFn: fetchStats, enabled: !!user });
  const marked = useQuery({
    queryKey: ["marked", user?.id],
    queryFn: fetchMarked,
    enabled: !!user,
  });
  const reviews = useQuery({
    queryKey: ["quiz-reviews", user?.id],
    queryFn: () => (user ? fetchQuizReviews(user.id) : Promise.resolve([])),
    enabled: !!user,
  });
  const access = useQuery({
    queryKey: ["access", user?.id],
    queryFn: fetchAccess,
    enabled: !!user,
  });
  const planSubjects = useQuery({
    queryKey: ["plan-subjects"],
    queryFn: fetchPlanSubjects,
    enabled: !!user,
  });
  const streak = useStreak(user?.id);
  const [pick, setPick] = useState<Pick | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string>();
  const [quiz, setQuiz] = useState<ActiveQuiz | null>(null);
  const [completedReview, setCompletedReview] = useState<QuizReview | null>(null);
  const [savedTimer, setSavedTimer] = useState(0);
  const [paused, setPaused] = useState<SavedSession | null>(null);
  const [studyTool, setStudyTool] = useState<"bookmarks" | "mistakes" | "notes" | null>(null);
  const [now, setNow] = useState(() => new Date());
  const day = todayKey(now);
  const qbanks = useLocation().hash === "qbanks";
  const [isApp, setIsApp] = useState(false);
  // Keep every hook together, before any loading or signed-out return.
  // Reset Fast Refresh state above so older mounted hook layouts cannot survive an edit.
  const { openOverlay, isUserOnline } = useLibraryTimer();
  const [todoSheetOpen, setTodoSheetOpen] = useState(false);
  const homeProfile = useQuery({
    queryKey: ["home_profile", user?.id],
    queryFn: () => (user ? fetchProfile(user.id) : Promise.resolve(null)),
    enabled: !!user,
  });
  const dailyFocus = useQuery({
    queryKey: ["daily_focus_time", user?.id],
    queryFn: () => (user ? fetchDailyFocusTime(user.id) : Promise.resolve(0)),
    enabled: !!user,
  });
  const todosQuery = useQuery({
    queryKey: ["study_todos_pill", user?.id],
    queryFn: () => (user ? fetchStudyTodos(user.id) : Promise.resolve([])),
    enabled: !!user,
  });
  const friendsQuery = useQuery({
    queryKey: ["friends_live_pill", user?.id],
    queryFn: () => (user ? fetchUserBuddies(user.id) : Promise.resolve([])),
    enabled: !!user,
  });
  useEffect(() => setIsApp(isNativeApp()), []);
  useEffect(() => {
    if (!ready || (user && decks.isPending)) return;
    (window as unknown as { ElixirLaunch?: { ready: () => void } }).ElixirLaunch?.ready();
  }, [ready, user, decks.isPending]);
  useEffect(() => {
    setSavedTimer(Number(localStorage.getItem("qb_timer") ?? 0) || 0);
    setPaused(loadSession());
    const tool = new URLSearchParams(window.location.search).get("tool");
    if (tool === "bookmarks" || tool === "mistakes" || tool === "notes") setStudyTool(tool);
    if (tool === "blitz") document.getElementById("daily-blitz")?.scrollIntoView();
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  // A test interrupted by closing the app or a crash becomes a reviewable attempt on the next visit.
  useEffect(() => {
    if (!user) return;
    const pending = loadTestPartial();
    if (pending) {
      saveTestPartial(null);
      persistPartialReview(pending);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  /** Keep an unfinished attempt reviewable, as long as at least one question was answered. */
  function persistPartialReview(s: PartialAttempt) {
    if (!user || !features.enabled("reviews") || !s.choices || !Object.keys(s.choices).length)
      return;
    const row: QuizReview = {
      id: crypto.randomUUID(),
      user_id: user.id,
      quiz_key: s.quizKey ?? s.title,
      title: s.title,
      question_ids: s.ids,
      choices: s.choices,
      score: s.score,
      answered: s.answered,
      completed_at: new Date().toISOString(),
    };
    qc.setQueryData<QuizReview[]>(["quiz-reviews", user.id], (old) => [row, ...(old ?? [])]);
    void saveQuizReview(row)
      .then(() => qc.invalidateQueries({ queryKey: ["quiz-reviews", user.id] }))
      .catch(() => toast.error("Review saved on this device; online sync failed."));
  }

  function goHome() {
    const pendingTest = loadTestPartial();
    if (pendingTest) {
      saveTestPartial(null);
      persistPartialReview(pendingTest);
    }
    setQuiz(null);
    setPaused(loadSession());
    void stats.refetch();
    void marked.refetch();
    void reviews.refetch();
  }

  async function launch(
    qs: Question[],
    timer: number,
    title: string,
    mode: ActiveQuiz["mode"],
    initial?: QuizProgress,
    quizKey = title,
    reviewChoices?: Record<string, string | null>,
    test = false,
  ) {
    const marks = user ? await fetchBookmarkIds(user.id) : new Set<number>();
    if (mode === "practice" && !test) {
      // Starting over or opening another Q-bank replaces the paused attempt; keep what was answered reviewable.
      const previous = initial ? null : loadSession();
      if (previous) persistPartialReview(previous);
      saveSession({
        title,
        quizKey,
        ids: qs.map((q) => q.id),
        timer,
        index: initial?.index ?? 0,
        score: initial?.score ?? 0,
        answered: initial?.answered ?? 0,
        spent: initial?.spent ?? { total: 0, count: 0 },
        choices: initial?.choices ?? {},
      });
    }
    setCompletedReview(null);
    setQuiz({
      runId: crypto.randomUUID(),
      qs,
      timer,
      marks,
      title,
      mode,
      initial,
      quizKey,
      reviewChoices,
      test,
    });
  }

  async function start(timer: number, review?: boolean, test = false) {
    if (!pick) return;
    if (
      !features.enabled("qbanks") ||
      (pick.imagesOnly && !features.enabled("image_questions")) ||
      (test && !features.enabled("test_mode")) ||
      (pick.kind === "bookmarks" && !features.enabled("bookmarks")) ||
      (pick.kind === "mistakes" && !features.enabled("mistake_vault"))
    ) {
      setMessage("This feature is currently disabled.");
      return;
    }
    setLoading(true);
    try {
      const all = pick.ids
        ? await fetchQuestionsByIds(pick.ids)
        : pick.path
          ? await fetchDeckQuestions(pick.path)
          : [];
      const qs = pick.imagesOnly ? all.filter((q) => /<img\b/i.test(q.stem)) : all;
      if (!qs.length && all.length) {
        setMessage("No image-based questions in this chapter yet.");
        return;
      }
      if (!qs.length) {
        setMessage("These questions are locked. Choose a Pro plan for access.");
        return;
      }
      localStorage.setItem("qb_timer", String(timer));
      setSavedTimer(timer);
      await launch(
        review ? qs : shuffle(qs),
        review ? 0 : timer,
        pick.title,
        review ? "review" : "practice",
        undefined,
        (pick.imagesOnly ? `images:${pick.path}` : pick.path) ??
          `${pick.kind}:${pick.subtitle ?? pick.title}`,
        undefined,
        !review && test,
      );
      setPick(null);
    } catch (error) {
      setMessage(offlineErrorMessage(error, "Couldn't open these questions. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function resume(restart: boolean) {
    if (!paused) return;
    if (!features.enabled("qbanks")) {
      toast.error("Q-Banks are currently disabled.");
      return;
    }
    setLoading(true);
    try {
      const qs = await fetchQuestionsByIds(paused.ids);
      if (restart)
        await launch(
          shuffle(qs),
          paused.timer,
          paused.title,
          "practice",
          undefined,
          paused.quizKey ?? paused.title,
        );
      else
        await launch(
          qs,
          paused.timer,
          paused.title,
          "practice",
          paused,
          paused.quizKey ?? paused.title,
        );
    } catch (error) {
      toast.error(offlineErrorMessage(error, "Couldn't resume these questions. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  /** Read through the answered part of a paused attempt without ending it. */
  async function reviewPaused() {
    if (!paused || !features.enabled("reviews")) return;
    setLoading(true);
    try {
      const qs = await fetchQuestionsByIds(paused.ids);
      await launch(
        qs,
        0,
        paused.title,
        "review",
        undefined,
        paused.quizKey ?? paused.title,
        paused.choices ?? {},
      );
    } catch (error) {
      toast.error(offlineErrorMessage(error, "Couldn't open this review. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function startBlitz() {
    if (!features.enabled("daily_blitz")) return;
    setLoading(true);
    try {
      await launch(await fetchBlitz(day), BLITZ_TIMER, "Beat the Clock", "blitz");
    } catch (error) {
      toast.error(offlineErrorMessage(error, "Couldn't open Beat the Clock. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  async function openReview(row: QuizReview) {
    if (!features.enabled("reviews")) return;
    if (!user || !availableReviews([row], user.id).length) {
      toast.error("This review has expired.");
      void reviews.refetch();
      return;
    }
    setLoading(true);
    try {
      const qs = await fetchQuestionsByIds(row.question_ids);
      if (qs.length !== row.question_ids.length) throw new Error("Questions unavailable");
      await launch(qs, 0, row.title, "review", undefined, row.quiz_key, row.choices);
    } catch (error) {
      toast.error(offlineErrorMessage(error, "Couldn't open this review. Please try again."));
    } finally {
      setLoading(false);
    }
  }

  // Until sign-in state is known, the opening screen covers the signed-out landing; the landing is what search engines read.
  if (!ready)
    return (
      <>
        <Landing />
        <OpeningScreen />
      </>
    );
  if (isApp && user && decks.isPending) return <OpeningScreen />;
  if (!user) return <Landing />;

  const focusHrs = ((dailyFocus.data ?? 0) / 3600).toFixed(1);
  const goalHrs = homeProfile.data?.daily_focus_goal_minutes
    ? Math.round(homeProfile.data.daily_focus_goal_minutes / 60)
    : 4;

  const todayStr = new Date().toISOString().split("T")[0];
  const pendingTasks = (todosQuery.data ?? []).filter((t: any) => {
    const d = t.created_at ? t.created_at.split("T")[0] : todayStr;
    return d === todayStr && !t.completed;
  }).length;

  const liveFriends = (friendsQuery.data ?? []).filter((b: any) => {
    const uid = b.other_user?.id || (b.requester_id === user?.id ? b.recipient_id : b.requester_id);
    return b.is_studying || (uid && isUserOnline(uid));
  }).length;
  const firstName = (
    (homeProfile.data?.full_name || user?.user_metadata?.["full_name"] || "Doctor") as string
  ).split(" ")[0];

  const tier = tierFor(streak.goal);
  const hoursLeft = Math.ceil((24 * 60 - (now.getHours() * 60 + now.getMinutes())) / 60);
  const needed = Math.max(0, streak.goal - streak.streak.today);
  const lateNight = now.getHours() >= 20 && streak.streak.current > 0 && !streak.streak.todayDone;
  const recent = features.enabled("reviews")
    ? availableReviews(
        [...(completedReview ? [completedReview] : []), ...(reviews.data ?? [])],
        user.id,
        Math.max(now.getTime(), Date.now()) + 300000,
      )
    : [];
  const locked = access.data?.admin
    ? new Set<string>()
    : lockedSubjects(
        access.data?.subscriptions ?? [],
        planSubjects.data ?? [],
        (decks.data ?? []).filter((d) => d.depth === 1).map((d) => d.subject),
      );
  for (const subject of access.data?.offlineSubjects ?? []) locked.delete(subject);
  const pyqUnlocked =
    !!access.data?.admin ||
    (access.data?.subscriptions ?? []).some((s) => subscriptionActive(s)) ||
    (access.data?.offlineSubjects ?? []).length > 0;
  return (
    <div className="min-h-screen">
      <AppHeader onHome={goHome} />
      <Celebration
        days={streak.celebrate}
        stats={streak.celebrationStats}
        onClose={streak.closeCelebration}
      />

      <main className={`mx-auto max-w-5xl px-4 ${isApp ? "py-5" : "py-8 sm:py-12"}`}>
        {!quiz && !qbanks && <TrialCountdown />}
        {quiz ? (
          <Quiz
            key={quiz.runId}
            questions={quiz.qs}
            timer={quiz.timer}
            userId={user.id}
            bookmarks={quiz.marks}
            bookmarksEnabled={features.enabled("bookmarks")}
            mode={quiz.mode}
            test={!!quiz.test}
            goal={streak.goal}
            todayCount={streak.streak.today}
            initial={quiz.initial}
            reviewChoices={quiz.reviewChoices}
            onAnswered={() => void streak.refresh()}
            onProgress={(p) => {
              const cur = loadSession();
              if (quiz.mode === "practice" && !quiz.test && cur) saveSession({ ...cur, ...p });
              if (quiz.test) {
                const choices = p.choices ?? {};
                let score = 0,
                  answered = 0;
                for (const q of quiz.qs) {
                  const c = choices[q.id];
                  if (!c || !q.answer) continue;
                  answered++;
                  if (c === q.answer) score++;
                }
                saveTestPartial(
                  Object.keys(choices).length
                    ? {
                        title: quiz.title,
                        quizKey: quiz.quizKey,
                        ids: quiz.qs.map((q) => q.id),
                        choices,
                        score,
                        answered,
                      }
                    : null,
                );
              }
            }}
            onFinish={(r) => {
              if (quiz.mode === "practice") saveSession(null);
              if (quiz.test) saveTestPartial(null);
              // Ended-early sessions stay reviewable too, as long as at least one question was answered.
              if (
                quiz.mode === "practice" &&
                (r.completed || Object.keys(r.choices).length > 0) &&
                features.enabled("reviews")
              ) {
                const row: QuizReview = {
                  id: crypto.randomUUID(),
                  user_id: user.id,
                  quiz_key: quiz.quizKey,
                  title: quiz.title,
                  question_ids: quiz.qs.map((q) => q.id),
                  choices: r.choices,
                  score: r.score,
                  answered: r.answered,
                  completed_at: new Date().toISOString(),
                };
                setCompletedReview(row);
                qc.setQueryData<QuizReview[]>(["quiz-reviews", user.id], (old) => [
                  row,
                  ...(old ?? []),
                ]);
                void saveQuizReview(row)
                  .then(() => qc.invalidateQueries({ queryKey: ["quiz-reviews", user.id] }))
                  .catch(() => toast.error("Review saved on this device; online sync failed."));
              }
              if (quiz.mode === "blitz")
                void saveBlitz(user.id, day, r.score, r.seconds).then(() =>
                  qc.invalidateQueries({ queryKey: ["blitz-rank", day] }),
                );
            }}
            finishedSlot={
              !features.enabled("reviews") && quiz.mode === "practice" ? undefined : quiz.mode ===
                "blitz" ? (
                <BlitzRankLine day={day} />
              ) : quiz.mode === "practice" ? (
                <section className="mt-6 border-t pt-5">
                  <h3 className="font-display text-xl text-primary">Review attempts</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Available for 72 hours after submission
                  </p>
                  <div className="mt-3 divide-y">
                    {recent
                      .filter((row) => row.quiz_key === quiz.quizKey)
                      .map((row) => (
                        <div key={row.id} className="py-3 text-left">
                          <p className="text-sm font-medium text-primary">{row.title}</p>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {row.score}/{row.answered} correct ·{" "}
                            {Math.max(
                              1,
                              Math.ceil(
                                (Date.parse(row.completed_at) + REVIEW_WINDOW_MS - now.getTime()) /
                                  3600000,
                              ),
                            )}
                            h left
                          </p>
                          <Button
                            className="mt-2"
                            variant="outline"
                            disabled={loading}
                            onClick={() => void openReview(row)}
                          >
                            Review attempt
                          </Button>
                        </div>
                      ))}
                  </div>
                </section>
              ) : undefined
            }
            onExit={goHome}
          />
        ) : qbanks ? (
          <>
            <div
              className={
                isApp
                  ? "mb-5"
                  : "mb-10 flex flex-wrap items-end justify-between gap-4 border-b pb-8"
              }
            >
              <div>
                {!isApp && (
                  <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
                    The question bank
                  </p>
                )}
                <h1
                  className={
                    isApp
                      ? "text-3xl text-primary"
                      : "text-5xl leading-none text-primary sm:text-6xl"
                  }
                >
                  {isApp ? (
                    "Q-Banks"
                  ) : (
                    <>
                      Choose a <em>subject</em>
                    </>
                  )}
                </h1>
              </div>
            </div>
            {decks.isLoading && <p className="text-muted-foreground">Loading subjects…</p>}
            {decks.error && (
              <p className="text-destructive">
                {offlineErrorMessage(decks.error, "Couldn't load subjects. Please refresh.")}
              </p>
            )}
            {decks.data && (
              <SubjectGrid
                imagesEnabled={features.enabled("image_questions")}
                bookmarksEnabled={features.enabled("bookmarks")}
                mistakesEnabled={features.enabled("mistake_vault")}
                decks={decks.data}
                marked={marked.data}
                locked={locked}
                pyqUnlocked={pyqUnlocked}
                onPick={(p) => {
                  setMessage(undefined);
                  setPick(p);
                }}
              />
            )}
          </>
        ) : (
          <>
            {/* Home Greeting & Prominent Forest-Style Focus Goal Hero Module */}
            <div className="mb-5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <h1 className="font-display text-2xl sm:text-3xl text-primary">Hi, {firstName}</h1>
                <AmbiencePopover label="Ambient Sounds" />
              </div>

              {/* Prominent Forest-Style Focus Goal Module */}
              <ForestFocusGoalCard
                focusHrs={focusHrs}
                goalHrs={goalHrs}
                onOpenSanctuary={openOverlay}
              />

              {/* Action Pills Row: Tasks, Study Together, Elixir AI, and Friends Live */}
              <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                {/* Pill 1: Today's To Do List */}
                <button
                  type="button"
                  onClick={() => setTodoSheetOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-card text-foreground border border-border/80 hover:bg-muted/80 transition-all shrink-0 cursor-pointer shadow-sm"
                >
                  <span className="text-emerald-500 font-bold">✓</span>
                  <span>{pendingTasks} Tasks</span>
                </button>

                {/* Pill 2: Study Together (Navigates directly to Study Rooms) */}
                <Link
                  to="/friends"
                  search={{ tab: "rooms" }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-amber-500/15 dark:bg-[#5fcfcb]/15 text-amber-900 dark:text-[#5fcfcb] border border-amber-600/30 dark:border-[#5fcfcb]/40 hover:bg-amber-500/25 dark:hover:bg-[#5fcfcb]/25 transition-all shrink-0 shadow-sm"
                >
                  <Flame className="h-3.5 w-3.5 text-amber-600 dark:text-[#5fcfcb]" />
                  <span>Study Together</span>
                </Link>

                {/* Pill 3: Elixir AI (Ask Your Doubt) */}
                <Link
                  to="/ai"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-gradient-to-r from-[#0b3a3c] to-[#072a2b] dark:from-[#2aa3a4]/25 dark:to-[#2aa3a4]/25 text-[#f1fbfd] dark:text-[#2aa3a4] border border-[#2aa3a4]/50 hover:border-[#2aa3a4] hover:shadow-xs transition-all shrink-0 cursor-pointer shadow-sm"
                >
                  <Sparkles className="h-3.5 w-3.5 text-[#2aa3a4] shrink-0" />
                  <span>Elixir AI (Beta)</span>
                </Link>

                {/* Pill 4: Friends Live status pill */}
                <Link
                  to="/friends"
                  search={{ tab: "friends" }}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-all shrink-0 shadow-xs"
                >
                  <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>👥 {liveFriends} Friends live</span>
                </Link>
              </div>
            </div>

            {/* Graphite feature spotlight */}
            <Link
              to="/graphite"
              className="group relative mb-5 flex items-center gap-4 overflow-hidden rounded-3xl border border-[#2aa3a4]/40 bg-gradient-to-br from-[#0b3a3c] via-[#0e4c4e] to-[#178C8E] p-5 text-white shadow-lg shadow-black/20 transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99] sm:p-6"
            >
              <span className="pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full bg-[#5fcfcb]/25 blur-3xl transition-transform duration-700 group-hover:scale-125" />
              <span className="relative min-w-0 flex-1">
                <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#5fcfcb] ring-1 ring-white/15">
                  <Sparkles className="h-3 w-3" /> New
                </span>
                <span className="block font-display text-3xl leading-none sm:text-4xl">
                  Graphite
                </span>
                <span className="mt-3 flex flex-wrap gap-1.5">
                  {["Notebooks", "PDFs", "Flashcards"].map((t) => (
                    <span
                      key={t}
                      className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/90"
                    >
                      {t}
                    </span>
                  ))}
                </span>
                <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#5fcfcb] px-4 py-2 text-sm font-semibold text-[#0b3a3c] shadow transition-transform group-hover:translate-x-1">
                  Open Graphite <ArrowRight className="h-4 w-4" />
                </span>
              </span>
              <span
                className="relative mr-1 hidden h-32 w-24 shrink-0 min-[360px]:block sm:h-36 sm:w-28"
                aria-hidden
              >
                <span className="absolute inset-0 translate-x-3 -translate-y-1 rotate-6 rounded-xl bg-[#5fcfcb]/40 transition-transform duration-500 group-hover:rotate-12" />
                <span
                  className="absolute inset-0 rotate-[-3deg] overflow-hidden rounded-xl bg-[#fbfdfd] shadow-xl transition-transform duration-500 group-hover:-rotate-6"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(to bottom, transparent 0 11px, rgba(23,140,142,0.22) 11px 12px)",
                    backgroundPosition: "0 18px",
                  }}
                >
                  <span className="absolute inset-y-0 left-4 w-px bg-rose-300/80" />
                  <svg viewBox="0 0 100 60" className="absolute left-5 top-6 w-16 text-[#0b3a3c]">
                    <path
                      d="M4 30 C 18 6, 30 54, 46 28 S 74 10, 96 32"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="4"
                      strokeLinecap="round"
                      className="graphite-ink"
                    />
                  </svg>
                  <span className="absolute bottom-5 left-6 h-2.5 w-12 rounded-sm bg-[#178C8E]/80" />
                </span>
              </span>
            </Link>

            {/* Slide-up bottom sheet for Today's To Do List */}
            {user && (
              <TodayTodoListSheet
                isOpen={todoSheetOpen}
                onClose={() => setTodoSheetOpen(false)}
                currentUserId={user.id}
              />
            )}

            {lateNight && (
              <div className="mb-4 flex items-center gap-3 rounded-xl border border-destructive/40 bg-danger-soft px-5 py-4">
                <Clock className="h-5 w-5 shrink-0 text-destructive" />
                <p className="font-medium text-foreground">
                  Your {streak.streak.current}-day streak expires in {hoursLeft}{" "}
                  {hoursLeft === 1 ? "hour" : "hours"} — complete {needed}{" "}
                  {needed === 1 ? "question" : "questions"} to save it
                </p>
              </div>
            )}
            <Feature name="progress">
              <Link
                to="/stats"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card px-5 py-4 transition-colors hover:border-accent/60"
              >
                <span className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-accent/15">
                    <Flame className="h-5 w-5 text-accent" />
                  </span>
                  <span>
                    <span className="block font-display text-xl text-primary">
                      {streak.streak.current}-day streak
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {tier.name} · today {Math.min(streak.streak.today, streak.goal)}/{streak.goal}{" "}
                      questions
                    </span>
                  </span>
                </span>
                <span className="h-2 w-40 overflow-hidden rounded-full bg-secondary">
                  <span
                    className="block h-full rounded-full bg-accent transition-all"
                    style={{
                      width: `${Math.min(100, (100 * streak.streak.today) / streak.goal)}%`,
                    }}
                  />
                </span>
              </Link>
            </Feature>
            <Feature name="daily_blitz">
              <div id="daily-blitz" className="mb-4">
                <BlitzCard day={day} loading={loading} onStart={() => void startBlitz()} />
              </div>
            </Feature>
            {paused && features.enabled("qbanks") && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-accent/50 bg-card px-5 py-4">
                <span className="flex items-center gap-3">
                  <PlayCircle className="h-6 w-6 text-accent" />
                  <span>
                    <span className="block font-display text-lg text-primary">
                      Paused: {paused.title}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      Question {paused.index + 1} of {paused.ids.length}
                    </span>
                  </span>
                </span>
                <span className="flex gap-2">
                  <Button
                    variant="ghost"
                    className="text-destructive"
                    disabled={loading}
                    onClick={() => {
                      persistPartialReview(paused);
                      saveSession(null);
                      setPaused(null);
                    }}
                  >
                    Delete
                  </Button>
                  {features.enabled("reviews") && !!Object.keys(paused.choices ?? {}).length && (
                    <Button
                      variant="outline"
                      disabled={loading}
                      onClick={() => void reviewPaused()}
                    >
                      Review
                    </Button>
                  )}
                  <Button variant="outline" disabled={loading} onClick={() => void resume(true)}>
                    Restart
                  </Button>
                  <Button disabled={loading} onClick={() => void resume(false)}>
                    Continue
                  </Button>
                </span>
              </div>
            )}
            <div className="mb-12">
              <div className={isApp ? "flex flex-col" : ""}>
                <Feature name="qotd">
                  <QuestionOfTheDay />
                </Feature>
                {isApp && (
                  <Feature name="reminders">
                    <div className="mt-3">
                      <PushToggle />
                    </div>
                  </Feature>
                )}
                <div className={isApp ? "order-first mb-5" : "mt-4"}>
                  {isApp && (
                    <div className="mb-3 flex items-center justify-between">
                      <h2 className="font-display text-xl text-primary">Revision tools</h2>
                      <Link
                        to="/"
                        hash="qbanks"
                        onClick={goHome}
                        className="text-xs font-semibold text-accent"
                      >
                        All Q-Banks →
                      </Link>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2.5 sm:gap-3" aria-label="Study tools">
                    {/* Elixir AI Doubt Solver Card */}
                    <Link
                      to="/ai"
                      className="h-auto min-h-24 justify-start gap-3 whitespace-normal px-4 py-4 text-left border rounded-xl border-[#2aa3a4]/40 bg-gradient-to-br from-[#0b3a3c]/15 via-card to-card hover:border-[#2aa3a4] transition-all cursor-pointer col-span-full flex items-center"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-[#0b3a3c] text-[#2aa3a4] border border-[#2aa3a4]/30 shadow-xs">
                        <Sparkles className="h-5 w-5 text-[#2aa3a4]" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="block font-display text-lg text-primary">
                            Elixir AI (Beta)
                          </span>
                          <span className="rounded-full bg-[#2aa3a4]/20 px-2 py-0.5 text-[10px] font-bold text-[#0b3a3c] dark:text-[#2aa3a4] border border-[#2aa3a4]/30">
                            Ask Your Doubt
                          </span>
                        </span>
                        <span className="block text-xs font-normal text-muted-foreground mt-0.5">
                          Instant clinical doubt resolution for MBBS concepts
                        </span>
                      </span>
                    </Link>
                    <Feature name="bookmarks">
                      <Button
                        variant="study"
                        className="h-auto min-h-28 flex-col items-start justify-between gap-3 whitespace-normal rounded-2xl p-3 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] sm:p-4"
                        data-active={studyTool === "bookmarks"}
                        onClick={() =>
                          setStudyTool((v) => (v === "bookmarks" ? null : "bookmarks"))
                        }
                        aria-expanded={studyTool === "bookmarks"}
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-secondary text-accent">
                          <Bookmark />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-display text-base text-primary sm:text-lg">
                            Bookmarks
                          </span>
                          <span className="block text-xs font-normal text-muted-foreground">
                            {marked.data?.bookmarks.length ?? 0} saved
                          </span>
                        </span>
                      </Button>
                      {features.enabled("bookmarks") && studyTool === "bookmarks" && (
                        <div className="col-span-full -mt-1">
                          <Bookmarks
                            kind={studyTool}
                            marked={marked.data?.[studyTool]}
                            loading={marked.isLoading}
                            error={!!marked.error}
                            onPick={(p) => {
                              setMessage(undefined);
                              setPick(p);
                            }}
                          />
                        </div>
                      )}
                    </Feature>
                    <Feature name="mistake_vault">
                      <Button
                        variant="study"
                        className="h-auto min-h-28 flex-col items-start justify-between gap-3 whitespace-normal rounded-2xl p-3 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] sm:p-4"
                        data-active={studyTool === "mistakes"}
                        onClick={() => setStudyTool((v) => (v === "mistakes" ? null : "mistakes"))}
                        aria-expanded={studyTool === "mistakes"}
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-secondary text-destructive">
                          <CircleAlert />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-display text-base text-primary sm:text-lg">
                            Mistake vault
                          </span>
                          <span className="block text-xs font-normal text-muted-foreground">
                            {marked.data?.mistakes.length ?? 0} to revisit
                          </span>
                        </span>
                      </Button>
                      {features.enabled("mistake_vault") && studyTool === "mistakes" && (
                        <div className="col-span-full -mt-1">
                          <Bookmarks
                            kind={studyTool}
                            marked={marked.data?.[studyTool]}
                            loading={marked.isLoading}
                            error={!!marked.error}
                            onPick={(p) => {
                              setMessage(undefined);
                              setPick(p);
                            }}
                          />
                        </div>
                      )}
                    </Feature>
                    <Feature name="qbanks">
                      <Button
                        variant="study"
                        className="h-auto min-h-28 flex-col items-start justify-between gap-3 whitespace-normal rounded-2xl p-3 text-left transition-all duration-200 hover:-translate-y-0.5 active:scale-[0.97] sm:p-4"
                        data-active={studyTool === "notes"}
                        onClick={() => setStudyTool((v) => (v === "notes" ? null : "notes"))}
                        aria-expanded={studyTool === "notes"}
                      >
                        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-secondary text-accent">
                          <StickyNote />
                        </span>
                        <span className="min-w-0">
                          <span className="block font-display text-base text-primary sm:text-lg">
                            Sticky notes
                          </span>
                          <span className="block text-xs font-normal text-muted-foreground">
                            By subject
                          </span>
                        </span>
                      </Button>
                      {studyTool === "notes" && user && (
                        <div className="col-span-full -mt-1">
                          <StickyNotesBrowser userId={user.id} decks={decks.data ?? []} />
                        </div>
                      )}
                    </Feature>
                  </div>
                </div>
              </div>
              <Feature name="offline_downloads">
                <OfflineDownload />
              </Feature>
            </div>
            <QuoteOfTheDay />
          </>
        )}
      </main>

      <QuizSettings
        key={pick?.title ?? "none"}
        allowTest={features.enabled("test_mode")}
        pick={pick}
        initialTimer={savedTimer}
        loading={loading}
        message={message}
        onCancel={() => setPick(null)}
        onStart={start}
        attempts={
          pick
            ? recent
                .filter(
                  (row) =>
                    row.quiz_key ===
                    ((pick.imagesOnly ? `images:${pick.path}` : pick.path) ??
                      `${pick.kind}:${pick.subtitle ?? pick.title}`),
                )
                .map((row) => ({
                  id: row.id,
                  label: `${new Date(row.completed_at).toLocaleString([], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} · ${row.score}/${row.answered} correct`,
                }))
            : []
        }
        onReview={(id) => {
          const row = recent.find((r) => r.id === id);
          if (row) {
            setPick(null);
            void openReview(row);
          }
        }}
      />
    </div>
  );
}
