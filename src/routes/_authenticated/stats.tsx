import {
  fetchDailyFocusTime,
  fetchUserSessions,
  fetchStudyTodos,
  type StudySession,
} from "@/lib/library";
import { formatFocusDuration } from "@/lib/apothecary";
import { ShareableStudyCard } from "@/components/library/ShareableStudyCard";
import { DayActivitySheet } from "@/components/qbank/DayActivitySheet";
import { Sparkles, CheckCircle2, ListTodo, Share2 } from "lucide-react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { AlarmClock, BookOpenCheck, Droplet, NotebookPen, Zap } from "lucide-react";
import { levelFor, levelTitle, useDrops } from "@/lib/drops";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Clock, Flame, RotateCcw, Target } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/qbank/AppHeader";
import { StreakSettings } from "@/components/qbank/StreakSettings";
import { Celebration } from "@/components/qbank/Celebration";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/use-auth";
import { useStreak } from "@/hooks/use-streak";
import { fetchSubjectStats, resetProgress } from "@/lib/profile";
import { formatAverage } from "@/lib/qbank";
import { addDays, dayKey, parseKey, tierFor } from "@/lib/streak";
import { cn } from "@/lib/utils";
import { compareSubjects, subjectLabel } from "@/lib/subjects";

export const Route = createFileRoute("/_authenticated/stats")({
  head: () => ({
    meta: [
      { title: "Progress & streak | Elixir" },
      {
        name: "description",
        content: "Your daily streak, learning timeline and subject-wise quiz progress.",
      },
      { property: "og:title", content: "Progress & streak | Elixir by Nirmaya Care" },
      {
        property: "og:description",
        content: "Your daily streak, learning timeline and subject-wise quiz progress.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: StatsPage,
});

function StatsPage() {
  const { user } = useAuth();
  const s = useStreak(user?.id);
  const tier = tierFor(s.goal);
  const target = s.profile.data?.streak_target_days ?? 30;
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [openDay, setOpenDay] = useState<Date | null>(null);

  const dailyFocus = useQuery({
    queryKey: ["daily_focus_time", user?.id],
    queryFn: () => (user ? fetchDailyFocusTime(user.id) : Promise.resolve(0)),
    enabled: !!user,
  });

  const sessionsQuery = useQuery({
    queryKey: ["user_study_sessions_stats", user?.id],
    queryFn: () => (user ? fetchUserSessions(user.id) : Promise.resolve([])),
    enabled: !!user,
  });

  const todosQuery = useQuery({
    queryKey: ["study_todos_stats", user?.id],
    queryFn: () => (user ? fetchStudyTodos(user.id) : Promise.resolve([])),
    enabled: !!user,
  });

  const todayFocusSecs = dailyFocus.data ?? 0;
  const todayFocusHours = (todayFocusSecs / 3600).toFixed(1);

  const completedSessions = (sessionsQuery.data ?? []).filter((s) => s.status === "completed");
  const crackedSessions = (sessionsQuery.data ?? []).filter((s) => s.status === "abandoned");
  const totalFocusSecs = (sessionsQuery.data ?? []).reduce(
    (acc, s) => acc + (s.duration_seconds || 0),
    0,
  );
  const totalFocusHours = (totalFocusSecs / 3600).toFixed(1);

  const allTodos = todosQuery.data ?? [];
  const completedTodos = allTodos.filter((t) => t.completed).length;
  const todoCompletionPct =
    allTodos.length > 0 ? Math.round((completedTodos / allTodos.length) * 100) : 0;

  return (
    <div className="min-h-screen">
      <AppHeader />
      <Celebration days={s.celebrate} stats={s.celebrationStats} onClose={s.closeCelebration} />
      <main className="mx-auto max-w-5xl px-4 py-10">
        <ProgressHero
          userId={user?.id}
          streak={s.streak.current}
          longest={s.streak.longest}
          today={s.streak.today}
          goal={s.goal}
          tierName={tier.name}
          target={target}
          focusHours={todayFocusHours}
        />

        <div className="mt-6 reveal-up" style={{ animationDelay: "80ms" }}>
          <StreakSettings userId={user?.id} profile={s.profile.data} />
        </div>

        {/* Focus & Apothecary Analytics */}
        <section
          className="reveal-up relative mt-8 space-y-5 overflow-hidden rounded-2xl border bg-card p-6 shadow-sm"
          style={{ animationDelay: "160ms" }}
        >
          <span
            aria-hidden
            className="pointer-events-none absolute -right-16 -top-16 h-44 w-44 rounded-full bg-accent/10 blur-3xl motion-safe:animate-[float-glow_7s_ease-in-out_infinite]"
          />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-4">
            <div>
              <h2 className="font-display text-2xl text-primary flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-accent motion-safe:animate-[twinkle_2.4s_ease-in-out_infinite]" />{" "}
                Focus & Habit Analytics
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Your deep work focus sessions, sealed apothecary vials, and daily task completion.
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShareCardOpen(true)}
              className="h-8 text-xs font-semibold gap-1.5 border-accent/40 text-accent hover:bg-accent/10"
            >
              <Share2 className="h-3.5 w-3.5" /> Share Focus Card
            </Button>
          </div>

          <div className="stagger-in grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={Clock}
              label="Today's focus"
              value={`${todayFocusHours} hrs`}
              bar={Math.min(1, todayFocusSecs / (4 * 3600))}
            />
            <StatCard icon={Sparkles} label="Total focus time" value={`${totalFocusHours} hrs`} />
            <StatCard
              icon={Target}
              label="Apothecary vials"
              value={`${completedSessions.length} sealed`}
            />
            <StatCard
              icon={ListTodo}
              label="Task completion"
              value={`${completedTodos}/${allTodos.length} (${todoCompletionPct}%)`}
              bar={todoCompletionPct / 100}
            />
          </div>
        </section>

        {shareCardOpen && (
          <ShareableStudyCard
            onClose={() => setShareCardOpen(false)}
            todayFocusHours={parseFloat(todayFocusHours)}
            sealedVialsCount={completedSessions.length}
            currentStreak={s.streak.current}
            currentSubject="Focus"
          />
        )}

        <div className="stagger-in mt-8 grid gap-4 sm:grid-cols-2">
          <GoalRing current={s.streak.current} target={target} longest={s.streak.longest} />
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-5">
          <StreakCalendar counts={s.counts} goal={s.goal} onPick={setOpenDay} />
          <Timeline rows={s.daily.data ?? []} goal={s.goal} onPick={setOpenDay} />
        </div>
        <DayActivitySheet day={openDay} onClose={() => setOpenDay(null)} />

        <SubjectStats />
      </main>
    </div>
  );
}

function ProgressHero(p: {
  userId: string | undefined;
  streak: number;
  longest: number;
  today: number;
  goal: number;
  tierName: string;
  target: number;
  focusHours: string;
}) {
  const drops = useDrops(p.userId);
  const lv = levelFor(drops.data?.earned ?? 0);
  const pct = Math.min(1, p.today / Math.max(1, p.goal));
  const R = 46,
    C = 2 * Math.PI * R;
  const links = [
    { to: "/todo", label: "To-do", icon: ListTodo },
    { to: "/alarms", label: "Alarms", icon: AlarmClock },
    { to: "/tests/mistakes", label: "Mistake notebook", icon: NotebookPen },
    { to: "/mistake-vault", label: "Mistake vault", icon: BookOpenCheck },
    { to: "/graphite", label: "Graphite", icon: Sparkles },
  ] as const;
  return (
    <section className="page-in relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#0b3a3c] via-[#0e4c4e] to-[#178C8E] p-6 text-white shadow-xl sm:p-8">
      <span className="pointer-events-none absolute -left-16 -top-20 h-64 w-64 rounded-full bg-[#5fcfcb]/20 blur-3xl motion-safe:animate-pulse" />
      <span className="pointer-events-none absolute -bottom-24 right-0 h-72 w-72 rounded-full bg-amber-300/10 blur-3xl" />
      <p className="relative text-xs font-semibold uppercase tracking-[0.25em] text-[#9fe7e4]">
        Your journey
      </p>
      <h1 className="relative mt-1 font-display text-4xl leading-tight sm:text-5xl">
        Progress & <em>streak</em>
      </h1>
      <div className="relative mt-6 grid items-center gap-6 sm:grid-cols-[auto_1fr]">
        <div className="relative mx-auto h-36 w-36">
          <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
            <circle
              cx="55"
              cy="55"
              r={R}
              fill="none"
              stroke="rgba(255,255,255,.15)"
              strokeWidth="9"
            />
            <circle
              cx="55"
              cy="55"
              r={R}
              fill="none"
              stroke="#fcd34d"
              strokeWidth="9"
              strokeLinecap="round"
              strokeDasharray={C}
              strokeDashoffset={C * (1 - pct)}
              style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)" }}
            />
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <Flame
                className={cn(
                  "mx-auto h-9 w-9 text-amber-300 drop-shadow-[0_0_12px_rgba(252,211,77,.7)]",
                  p.streak > 0 && "motion-safe:animate-[flicker_1.6s_ease-in-out_infinite]",
                )}
                fill="currentColor"
              />
              <p className="font-display text-3xl leading-none tabular-nums">{p.streak}</p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-white/70">
                day streak
              </p>
            </div>
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { l: "Today", v: `${Math.min(p.today, p.goal)}/${p.goal}`, h: p.tierName },
              { l: "Longest", v: `${p.longest}d`, h: `Goal ${p.target}d` },
              { l: "Focus today", v: `${p.focusHours}h`, h: "Apothecary" },
            ].map((x, i) => (
              <div
                key={x.l}
                className="rounded-2xl bg-white/10 px-2 py-3 backdrop-blur animate-in fade-in slide-in-from-bottom-2 fill-mode-both"
                style={{ animationDelay: `${150 + i * 90}ms` }}
              >
                <p className="font-display text-xl tabular-nums sm:text-2xl">{x.v}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-white/70">
                  {x.l}
                </p>
                <p className="mt-0.5 truncate text-[10px] text-[#9fe7e4]">{x.h}</p>
              </div>
            ))}
          </div>
          <Link
            to="/library"
            className="block rounded-2xl bg-white/10 p-3 backdrop-blur transition hover:bg-white/15"
          >
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold">
                <Droplet className="h-4 w-4 text-[#5fcfcb]" fill="currentColor" /> Level {lv.level}{" "}
                · {levelTitle(lv.level)}
              </span>
              <span className="tabular-nums text-white/80">
                {(drops.data?.balance ?? 0).toLocaleString("en-IN")} Drops
              </span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/15">
              <div
                className="relative h-full rounded-full bg-gradient-to-r from-[#5fcfcb] to-[#a7f3ef]"
                style={{
                  width: `${Math.max(3, lv.progress * 100)}%`,
                  transition: "width 1.2s cubic-bezier(.2,.8,.2,1)",
                }}
              >
                <span className="absolute inset-0 motion-safe:animate-[shimmer_2.2s_linear_infinite] bg-gradient-to-r from-transparent via-white/50 to-transparent bg-[length:200%_100%]" />
              </div>
            </div>
            <p className="mt-1 text-[11px] text-white/70">
              {lv.toNext.toLocaleString("en-IN")} Drops to level {lv.level + 1}
            </p>
          </Link>
        </div>
      </div>
      <div className="no-scrollbar relative -mx-1 mt-5 flex gap-2 overflow-x-auto px-1">
        {links.map((l, i) => (
          <Link
            key={l.to}
            to={l.to}
            className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-2 text-xs font-semibold backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/20 animate-in fade-in fill-mode-both"
            style={{ animationDelay: `${300 + i * 60}ms` }}
          >
            <l.icon className="h-3.5 w-3.5 text-[#9fe7e4]" /> {l.label}
          </Link>
        ))}
        <Link
          to="/"
          className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/12 px-3.5 py-2 text-xs font-semibold backdrop-blur transition hover:-translate-y-0.5 hover:bg-white/20"
        >
          <Zap className="h-3.5 w-3.5 text-amber-300" /> Beat the Clock
        </Link>
      </div>
    </section>
  );
}

/** Counts a number up from zero when it first scrolls into view (respects reduced motion). */
function useCountUp(target: number, ms = 1100) {
  const [v, setV] = useState(0);
  const ref = useRef<HTMLSpanElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      typeof IntersectionObserver === "undefined" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    ) {
      setV(target);
      return;
    }
    let raf = 0;
    const io = new IntersectionObserver(
      ([en]) => {
        if (!en?.isIntersecting) return;
        io.disconnect();
        const t0 = performance.now();
        const tick = (t: number) => {
          const k = Math.min(1, (t - t0) / ms);
          setV(target * (1 - Math.pow(1 - k, 3)));
          if (k < 1) raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [target, ms]);
  return { ref, v };
}
/** Animates every number inside a text such as "12 / 30" or "4.5 hrs". */
function CountText({ text }: { text: string | number }) {
  const str = String(text);
  const parts = str.split(/(\d+(?:\.\d+)?)/);
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <CountNum key={i} n={parseFloat(p)} dp={p.includes(".") ? p.split(".")[1]!.length : 0} />
        ) : (
          p
        ),
      )}
    </>
  );
}
function CountNum({ n, dp }: { n: number; dp: number }) {
  const { ref, v } = useCountUp(n);
  return (
    <span ref={ref} className="tabular-nums">
      {dp ? v.toFixed(dp) : Math.round(v).toLocaleString("en-IN")}
    </span>
  );
}

/** The streak target as an animated ring with milestone ticks. */
function GoalRing({
  current,
  target,
  longest,
}: {
  current: number;
  target: number;
  longest: number;
}) {
  const pct = Math.min(1, current / Math.max(1, target));
  const r = 46,
    c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setShown(pct), 120);
    return () => clearTimeout(t);
  }, [pct]);
  const left = Math.max(0, target - current);
  return (
    <div className="group relative overflow-hidden rounded-2xl border bg-card p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lg animate-in fade-in slide-in-from-bottom-2 fill-mode-both sm:col-span-2">
      <span
        aria-hidden
        className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-amber-400/10 blur-3xl motion-safe:animate-[float-glow_7s_ease-in-out_infinite]"
      />
      <div className="relative flex items-center gap-5">
        <div className="relative h-28 w-28 shrink-0">
          <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
            <circle cx="55" cy="55" r={r} fill="none" stroke="var(--secondary)" strokeWidth="10" />
            <circle
              cx="55"
              cy="55"
              r={r}
              fill="none"
              stroke="url(#goal-grad)"
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={`${c * shown} ${c}`}
              style={{ transition: "stroke-dasharray 1.4s cubic-bezier(.2,.8,.2,1)" }}
            />
            {[0.25, 0.5, 0.75].map((m) => {
              const a = m * 2 * Math.PI;
              return (
                <circle
                  key={m}
                  cx={55 + r * Math.cos(a)}
                  cy={55 + r * Math.sin(a)}
                  r="3"
                  className={cn(
                    "transition-colors duration-700",
                    pct >= m ? "fill-white" : "fill-muted-foreground/40",
                  )}
                />
              );
            })}
            <defs>
              <linearGradient id="goal-grad" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#5fcfcb" />
                <stop offset="100%" stopColor="#f59e0b" />
              </linearGradient>
            </defs>
          </svg>
          <div className="absolute inset-0 grid place-items-center text-center">
            <div>
              <Flame
                className={cn(
                  "mx-auto h-5 w-5 text-amber-500",
                  current > 0 && "motion-safe:animate-[flame-flicker_1.6s_ease-in-out_infinite]",
                )}
              />
              <div className="font-display text-xl leading-none text-primary">
                <CountText text={Math.round(pct * 100)} />%
              </div>
            </div>
          </div>
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {target}-day streak target
          </div>
          <div className="font-display text-3xl text-primary">
            <CountText text={`${Math.min(current, target)} / ${target}`} /> days
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            {left
              ? `${left} more day${left === 1 ? "" : "s"} to reach your target`
              : "Target reached — set a bigger one in streak settings"}{" "}
            · Longest {longest}d
          </p>
          <div className="mt-3 flex gap-1">
            {Array.from({ length: Math.min(target, 30) }, (_, i) => {
              const on = i < Math.round((current / target) * Math.min(target, 30));
              return (
                <span
                  key={i}
                  className={cn(
                    "h-1.5 flex-1 rounded-full transition-colors",
                    on ? "bg-gradient-to-r from-[#5fcfcb] to-amber-400" : "bg-secondary",
                  )}
                  style={{ transitionDelay: `${i * 30}ms`, transitionDuration: "600ms" }}
                />
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({
  icon: Icon,
  label,
  value,
  bar,
}: {
  icon: typeof Flame;
  label: string;
  value: string;
  bar?: number;
}) {
  return (
    <div className="group rounded-2xl border bg-card p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-lg animate-in fade-in slide-in-from-bottom-2 fill-mode-both">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-full bg-accent/15 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
          <Icon className="h-5 w-5 text-accent" strokeWidth={1.8} />
        </span>
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="font-display text-2xl text-primary">
            <CountText text={value} />
          </div>
        </div>
      </div>
      {bar !== undefined && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary">
          <div
            className="bar-grow relative h-full overflow-hidden rounded-full bg-accent"
            style={{
              width: `${Math.min(100, bar * 100)}%`,
              transition: "width 1s cubic-bezier(.2,.8,.2,1)",
            }}
          >
            <span className="absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/40 to-transparent motion-safe:animate-[shimmer_2.8s_ease-in-out_infinite]" />
          </div>
        </div>
      )}
    </div>
  );
}

const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function StreakCalendar({
  counts,
  goal,
  onPick,
}: {
  counts: Map<string, number>;
  goal: number;
  onPick: (d: Date) => void;
}) {
  const [page, setPage] = useState(0);
  const today = new Date();
  const lastSat = addDays(today, 6 - today.getDay() + page * 28);
  const first = addDays(lastSat, -27);
  const days = Array.from({ length: 28 }, (_, i) => addDays(first, i));
  const met = (d: Date) => (counts.get(dayKey(d)) ?? 0) >= goal;
  const fmt = (d: Date) => d.toLocaleDateString(undefined, { day: "numeric", month: "short" });

  return (
    <section className="reveal-up rounded-2xl border bg-card p-5 lg:col-span-3">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display text-2xl text-primary">
          <Flame className="h-5 w-5 text-accent motion-safe:animate-[flame-flicker_1.6s_ease-in-out_infinite]" />{" "}
          Streak tracker
        </h2>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setPage(page - 1)}
            aria-label="Earlier"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-32 text-center text-sm font-medium">
            {fmt(first)} – {fmt(lastSat)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setPage(page + 1)}
            disabled={page >= 0}
            aria-label="Later"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-7 gap-y-2 text-center">
        {DOW.map((d) => (
          <div
            key={d}
            className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
          >
            {d}
          </div>
        ))}
        {days.map((d, i) => {
          const n = counts.get(dayKey(d)) ?? 0;
          const ok = met(d);
          const future = d > today;
          const isToday = dayKey(d) === dayKey(today);
          const left = ok && i % 7 !== 0 && met(addDays(d, -1));
          const right = ok && i % 7 !== 6 && met(addDays(d, 1));
          const pct = Math.min(1, n / goal);
          return (
            <button
              type="button"
              disabled={future}
              onClick={() => onPick(d)}
              aria-label={`${d.toDateString()}: ${n} questions. Show what you studied`}
              key={`${page}-${i}`}
              className="group relative flex h-11 items-center justify-center animate-in fade-in zoom-in-75 fill-mode-both duration-300 disabled:cursor-default"
              style={{ animationDelay: `${i * 12}ms` }}
              title={`${n} questions — tap for details`}
            >
              {left && (
                <span className="absolute left-0 top-1/2 h-7 w-1/2 -translate-y-1/2 bg-success-soft" />
              )}
              {right && (
                <span className="absolute right-0 top-1/2 h-7 w-1/2 -translate-y-1/2 bg-success-soft" />
              )}
              <span
                className={cn(
                  "relative grid h-9 w-9 place-items-center rounded-full text-sm transition-transform duration-200 group-hover:scale-110 group-active:scale-95",
                  ok && isToday && "motion-safe:animate-[streak-glow_2.2s_ease-in-out_infinite]",
                  ok && "bg-primary font-semibold text-primary-foreground",
                  !ok && !future && "text-foreground",
                  future && "text-muted-foreground/50",
                  isToday && !ok && "ring-2 ring-accent",
                )}
                style={
                  !ok && n > 0
                    ? {
                        background: `conic-gradient(var(--accent) ${pct * 360}deg, var(--secondary) 0)`,
                      }
                    : undefined
                }
              >
                {!ok && n > 0 ? (
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-card">
                    {d.getDate()}
                  </span>
                ) : (
                  d.getDate()
                )}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-full bg-primary" /> Goal met
        </span>
        <span className="flex items-center gap-1.5">
          <span
            className="h-3 w-3 rounded-full"
            style={{ background: "conic-gradient(var(--accent) 180deg, var(--secondary) 0)" }}
          />{" "}
          Partly done
        </span>
        <span className="ml-auto">Tap a date to see your day</span>
      </div>
    </section>
  );
}

function Timeline({
  rows,
  goal,
  onPick,
}: {
  rows: { day: string; questions: number; correct: number; seconds: number }[];
  goal: number;
  onPick: (d: Date) => void;
}) {
  const recent = [...rows].reverse().slice(0, 14);
  return (
    <section
      className="reveal-up rounded-2xl border bg-card p-5 lg:col-span-2"
      style={{ animationDelay: "90ms" }}
    >
      <h2 className="font-display text-2xl text-primary">Learning timeline</h2>
      <p className="text-xs text-muted-foreground">
        Tap a day to see what you studied, hour by hour.
      </p>
      {!recent.length && (
        <p className="mt-4 text-sm text-muted-foreground">
          Answer your first question and your timeline starts here.
        </p>
      )}
      <ol className="mt-4 max-h-[22rem] space-y-0 overflow-y-auto pr-1">
        {recent.map((r, n) => {
          const ok = r.questions >= goal;
          return (
            <li
              key={r.day}
              className="relative border-l-2 border-border pl-5 animate-in fade-in slide-in-from-left-2 fill-mode-both duration-500"
              style={{ animationDelay: `${n * 45}ms` }}
            >
              <span
                className={cn(
                  "absolute -left-[7px] top-3 h-3 w-3 rounded-full border-2 border-card",
                  ok ? "bg-primary" : "bg-accent",
                  n === 0 && "motion-safe:animate-[streak-glow_2.2s_ease-in-out_infinite]",
                )}
              />
              <button
                type="button"
                onClick={() => onPick(parseKey(r.day))}
                className="mb-2 w-full rounded-xl px-2 py-2 text-left transition-all hover:bg-secondary/60 hover:translate-x-0.5 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold text-primary">
                    {parseKey(r.day).toLocaleDateString(undefined, {
                      weekday: "short",
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                  {ok && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-success">
                      Goal met
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {r.questions} questions ·{" "}
                  {r.questions ? Math.round((100 * r.correct) / r.questions) : 0}% correct ·{" "}
                  {formatAverage(r.seconds, r.questions)} avg
                </p>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-secondary">
                  <div
                    className={cn("bar-grow h-full rounded-full", ok ? "bg-primary" : "bg-accent")}
                    style={{
                      width: `${Math.min(100, (100 * r.questions) / goal)}%`,
                      animationDelay: `${150 + n * 45}ms`,
                    }}
                  />
                </div>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Gauge({ value, total }: { value: number; total: number }) {
  const r = 70;
  const c = 2 * Math.PI * r;
  const arc = c * 0.75;
  const pct = total ? Math.min(1, value / total) : 0;
  return (
    <div className="flex shrink-0 flex-col items-center">
      <div className="relative h-40 w-40">
        <svg viewBox="0 0 180 180" className="h-full w-full rotate-[135deg]">
          <circle
            cx="90"
            cy="90"
            r={r}
            fill="none"
            stroke="var(--secondary)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${arc} ${c}`}
          />
          <circle
            cx="90"
            cy="90"
            r={r}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="14"
            strokeLinecap="round"
            strokeDasharray={`${arc * pct} ${c}`}
            className="gauge-sweep"
            style={{
              ["--arc" as string]: `${arc * pct}`,
              ["--c" as string]: `${c}`,
              transition: "stroke-dasharray 1.2s cubic-bezier(.2,.8,.2,1)",
            }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl text-primary tabular-nums">
            <CountText text={value} />
          </span>
          <span className="text-xs text-muted-foreground">of {total}</span>
        </div>
      </div>
      <span className="-mt-3 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
        Questions completed
      </span>
    </div>
  );
}

function verdict(acc: number, attempted: number) {
  if (!attempted)
    return {
      t: "Let's begin",
      d: "Start a chapter to see how you're doing.",
      tone: "bg-secondary",
    };
  if (acc >= 80)
    return {
      t: "Excellent",
      d: "Your performance is brilliant — you're on your way to owning your dream.",
      tone: "bg-success-soft",
    };
  if (acc >= 60)
    return {
      t: "Good going",
      d: "Solid work. Revise the explanations of the ones you missed.",
      tone: "bg-success-soft",
    };
  return {
    t: "Keep pushing",
    d: "Every wrong answer is a lesson. Re-attempt this subject after revision.",
    tone: "bg-secondary/60",
  };
}

function SubjectStats() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["subject-stats"], queryFn: fetchSubjectStats });
  const [tab, setTab] = useState<string>("Overall");
  const rows = [...(q.data ?? [])].sort((a, b) => compareSubjects(a.subject, b.subject));
  const cur = useMemo(() => {
    if (tab === "Overall")
      return rows.reduce(
        (a, r) => ({
          total: a.total + r.total,
          attempted: a.attempted + r.attempted,
          correct: a.correct + r.correct,
        }),
        { total: 0, attempted: 0, correct: 0 },
      );
    return rows.find((r) => r.subject === tab) ?? { total: 0, attempted: 0, correct: 0 };
  }, [rows, tab]);
  const acc = cur.attempted ? Math.round((100 * cur.correct) / cur.attempted) : 0;
  const v = verdict(acc, cur.attempted);
  const all = tab === "Overall";

  async function reset() {
    try {
      await resetProgress(all ? null : tab);
      await qc.invalidateQueries({ queryKey: ["subject-stats"] });
      await qc.invalidateQueries({ queryKey: ["stats"] });
      toast.success(all ? "All progress reset" : `${tab} reset`);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <section className="mt-10">
      <h2 className="font-display text-3xl text-primary">Statistics</h2>
      <p className="text-sm text-muted-foreground">Based on your latest answer to each question.</p>
      <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-2">
        {["Overall", ...rows.map((r) => r.subject)].map((t) => (
          <Button
            variant="study"
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={cn(
              "shrink-0 rounded-full border px-4 py-1.5 text-sm transition-colors",
              tab === t
                ? "border-primary bg-primary text-primary-foreground"
                : "bg-card hover:border-primary/50",
            )}
          >
            {t === "Overall" ? t : subjectLabel(t)}
          </Button>
        ))}
      </div>
      <div className="mt-4 rounded-2xl border bg-card p-6">
        <div className="flex flex-col-reverse items-center gap-6 md:flex-row md:justify-between">
          <div className="grid w-full min-w-0 flex-1 grid-cols-2 gap-x-3 sm:grid-cols-3 gap-y-5">
            <Num label="Attempted" value={cur.attempted} />
            <Num label="Correct" value={cur.correct} tone="success" />
            <Num label="Accuracy" value={`${acc}%`} hero />
            <Num label="Wrong" value={cur.attempted - cur.correct} tone="wrong" />
            <Num label="Remaining" value={Math.max(0, cur.total - cur.attempted)} />
            <Num
              label="Completed"
              value={`${cur.total ? Math.round((100 * cur.attempted) / cur.total) : 0}%`}
            />
          </div>
          <Gauge value={cur.attempted} total={cur.total} />
        </div>
        <div className={cn("mt-6 border-l-2 border-primary/50 px-5 py-4", v.tone)}>
          <div className="text-xs font-semibold uppercase tracking-wider text-primary">{v.t}</div>
          <p className="text-sm text-foreground">{v.d}</p>
        </div>
        <div className="mt-5 flex justify-end">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="outline" size="sm" disabled={!cur.attempted}>
                <RotateCcw className="h-4 w-4" /> {all ? "Reset all progress" : `Reset ${tab}`}
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {all ? "Reset all your progress?" : `Reset ${tab}?`}
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Your {all ? "" : `${tab} `}statistics will start again from zero so you can
                  re-attempt the quizzes fresh. Your streak and timeline stay as they are.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction onClick={reset}>Reset</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>
    </section>
  );
}

function Num({
  label,
  value,
  tone,
  hero,
}: {
  label: string;
  value: number | string;
  tone?: "success" | "wrong";
  hero?: boolean;
}) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-md px-3 py-2",
        tone === "success" && "bg-success-soft",
        tone === "wrong" && "bg-danger-soft",
      )}
    >
      <div
        className={cn(
          "break-words font-display leading-tight tabular-nums",
          hero ? "text-4xl text-primary" : "text-2xl sm:text-3xl",
          tone === "success"
            ? "text-success"
            : tone === "wrong"
              ? "text-destructive"
              : "text-primary",
        )}
      >
        <CountText text={value} />
      </div>
      <div className="truncate text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
