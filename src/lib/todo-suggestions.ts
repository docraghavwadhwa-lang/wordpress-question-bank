// Smart to-do suggestions, built strictly from the user's own history in Elixir:
// Q-bank attempts and mistakes, bookmarks, streak, Beat the Clock, Apothecary focus,
// tests and the Mistake notebook, and Graphite notebooks.
import { supabase } from "@/integrations/supabase/client";
import { fetchUserStudySessions } from "@/lib/library";
import { fetchDaily, fetchProfile } from "@/lib/profile";
import { fetchMyAttempts } from "@/lib/tests";
import { fetchBlitzRank } from "@/lib/blitz";
import { makeStore } from "@/lib/graphite/store";
import { computeStreaks } from "@/lib/streak";

export type SuggestionKind = "mistakes" | "stale" | "weak" | "bookmarks" | "streak" | "blitz" | "focus" | "test" | "test-mistakes" | "notes";

export type Suggestion = {
  /** Stable per day, so a dismissed or added suggestion doesn't come back the same day. */
  key: string;
  kind: SuggestionKind;
  title: string;
  /** Why we suggest it, quoting the history it came from. */
  reason: string;
  link: string;
  priority: 1 | 2 | 3;
  score: number;
};

type SubjectRow = {
  subject: string;
  last_at: string | null;
  attempts_7d: number;
  attempted: number;
  correct: number;
  mistakes: number;
  bookmarks: number;
};

const DAY = 86_400_000;
const daysSince = (iso: string | number | null | undefined) =>
  iso == null ? Infinity : Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
const ago = (d: number) => (d === 0 ? "today" : d === 1 ? "yesterday" : `${d} days ago`);
const today = () => new Date().toLocaleDateString("en-CA");
const settle = async <T,>(p: Promise<T>): Promise<T | null> => {
  try {
    return await p;
  } catch {
    return null;
  }
};

export async function buildSuggestions(userId: string): Promise<Suggestion[]> {
  const day = today();
  const [subjects, daily, profile, sessions, attempts, blitz, notebooks] = await Promise.all([
    settle(
      (supabase as unknown as { rpc: (n: string) => Promise<{ data: SubjectRow[] | null; error: unknown }> })
        .rpc("qb_learning_history")
        .then((r) => {
          if (r.error) throw r.error;
          return r.data ?? [];
        }),
    ),
    settle(fetchDaily()),
    settle(fetchProfile(userId)),
    settle(fetchUserStudySessions(userId)),
    settle(fetchMyAttempts()),
    settle(fetchBlitzRank(day)),
    settle(makeStore(userId).notebooks()),
  ]);
  const out: Suggestion[] = [];
  const add = (s: Omit<Suggestion, "key"> & { id: string }) => out.push({ ...s, key: `${s.kind}:${s.id}:${day}` });

  const subs = (subjects ?? []).filter((s) => s.subject);

  // 1. Open Q-bank mistakes — the subject with the most.
  const withMistakes = subs.filter((s) => s.mistakes > 0).sort((a, b) => b.mistakes - a.mistakes);
  for (const s of withMistakes.slice(0, 2)) {
    const d = daysSince(s.last_at);
    add({
      id: s.subject,
      kind: "mistakes",
      title: `Revise ${s.mistakes} ${s.mistakes === 1 ? "mistake" : "mistakes"} in ${s.subject}`,
      reason: `Still wrong on your last try · last practised ${ago(d)}`,
      link: "/mistake-vault",
      priority: s.mistakes >= 10 ? 1 : 2,
      score: 60 + Math.min(30, s.mistakes) + Math.min(20, d),
    });
  }

  // 2. Subjects practised before but not revisited for a while (forgetting curve: 7+ days).
  const stale = subs
    .filter((s) => s.attempted >= 5 && daysSince(s.last_at) >= 7)
    .sort((a, b) => daysSince(b.last_at) - daysSince(a.last_at));
  for (const s of stale.slice(0, 2)) {
    const d = daysSince(s.last_at);
    const acc = s.attempted ? Math.round((s.correct / s.attempted) * 100) : 0;
    add({
      id: s.subject,
      kind: "stale",
      title: `Revisit ${s.subject}`,
      reason: `Last practised ${ago(d)} · ${acc}% accuracy on ${s.attempted} questions`,
      link: "/#qbanks",
      priority: d >= 21 ? 1 : 2,
      score: 50 + Math.min(40, d),
    });
  }

  // 3. Weakest subject with enough attempts.
  const weak = subs
    .filter((s) => s.attempted >= 20 && s.correct / s.attempted < 0.6)
    .sort((a, b) => a.correct / a.attempted - b.correct / b.attempted)[0];
  if (weak && !out.some((o) => o.key.startsWith(`stale:${weak.subject}:`) || o.key.startsWith(`mistakes:${weak.subject}:`)))
    add({
      id: weak.subject,
      kind: "weak",
      title: `Strengthen ${weak.subject}`,
      reason: `Your lowest accuracy: ${Math.round((weak.correct / weak.attempted) * 100)}% over ${weak.attempted} questions`,
      link: "/#qbanks",
      priority: 2,
      score: 55,
    });

  // 4. Bookmarks saved but not gone through.
  const bm = subs.reduce((n, s) => n + s.bookmarks, 0);
  if (bm > 0) {
    const top = [...subs].sort((a, b) => b.bookmarks - a.bookmarks)[0]!;
    add({
      id: "all",
      kind: "bookmarks",
      title: `Go through your ${bm} bookmarked ${bm === 1 ? "question" : "questions"}`,
      reason: `Most are in ${top.subject} (${top.bookmarks})`,
      link: "/bookmarks",
      priority: 3,
      score: 35 + Math.min(20, bm),
    });
  }

  // 5. Streak — today's goal.
  if (daily) {
    const goal = profile?.streak_goal ?? 20;
    const st = computeStreaks(new Map(daily.map((d) => [d.day, d.questions])), goal, new Date());
    if (!st.todayDone && (st.current > 0 || st.longest > 0)) {
      const left = Math.max(0, goal - st.today);
      add({
        id: "today",
        kind: "streak",
        title: `Answer ${left} more ${left === 1 ? "question" : "questions"} today`,
        reason: st.current > 0 ? `Keeps your ${st.current}-day streak alive` : `Your best streak was ${st.longest} days — start a new one`,
        link: "/#qbanks",
        priority: st.current >= 3 ? 1 : 2,
        score: 80 + Math.min(15, st.current),
      });
    }
  }

  // 6. Beat the Clock — only if they've played before and haven't today.
  const playedBefore = typeof localStorage !== "undefined" && !!localStorage.getItem("elixir-blitz-played");
  if (blitz === null && playedBefore)
    add({ id: "today", kind: "blitz", title: "Play today's Beat the Clock", reason: "You've played before · new set every day", link: "/#daily-blitz", priority: 3, score: 30 });
  if (blitz && typeof localStorage !== "undefined") localStorage.setItem("elixir-blitz-played", "1");

  // 7. Apothecary focus — usual subject and today's goal.
  if (sessions?.length) {
    const done = sessions.filter((s) => s.status === "completed");
    const todaySecs = done
      .filter((s) => daysSince(s.ended_at || s.started_at) === 0)
      .reduce((n, s) => n + (s.duration_seconds || 0), 0);
    const goalMin = profile?.daily_focus_goal_minutes ?? 240;
    if (done.length && todaySecs < goalMin * 60) {
      const bySubject = new Map<string, number>();
      done.slice(0, 30).forEach((s) => bySubject.set(s.subject, (bySubject.get(s.subject) ?? 0) + (s.duration_seconds || 0)));
      const usual = [...bySubject].sort((a, b) => b[1] - a[1])[0]?.[0];
      const last = daysSince(done[0]?.ended_at || done[0]?.started_at);
      add({
        id: "today",
        kind: "focus",
        title: `Do a focus session${usual ? ` on ${usual}` : ""} in Apothecary`,
        reason: `${Math.round(todaySecs / 60)} of ${goalMin} min done today · last session ${ago(last)}`,
        link: "sanctuary",
        priority: 2,
        score: 45 + Math.min(20, last * 3),
      });
    }
  }

  // 8. Tests — gap since last test, and wrong answers to review.
  if (attempts?.length) {
    const last = daysSince(attempts[0]!.submitted_at ?? attempts[0]!.started_at);
    if (last >= 7)
      add({ id: "gap", kind: "test", title: "Take a test", reason: `Your last test was ${ago(last)}`, link: "/tests", priority: last >= 14 ? 1 : 2, score: 50 + Math.min(30, last) });
    const recent = attempts[0]!;
    const wrong = recent.wrong ?? 0;
    if (wrong > 0 && last <= 14)
      add({
        id: recent.id,
        kind: "test-mistakes",
        title: `Review ${wrong} wrong ${wrong === 1 ? "answer" : "answers"} from your last test`,
        reason: `In your Mistake notebook · test taken ${ago(last)}`,
        link: "/tests/mistakes",
        priority: 1,
        score: 70,
      });
  }

  // 9. Graphite — notes not reopened for a while.
  const nbs = (notebooks ?? []).filter((n) => !n.trashedAt && n.pageCount > 0 && n.id !== "elixir-mistake-notebook");
  const old = nbs.filter((n) => daysSince(n.openedAt) >= 5).sort((a, b) => a.openedAt - b.openedAt)[0];
  if (old)
    add({
      id: old.id,
      kind: "notes",
      title: `Revisit your notes: ${old.title}`,
      reason: `Graphite · last opened ${ago(daysSince(old.openedAt))}`,
      link: `/graphite?nb=${encodeURIComponent(old.id)}`,
      priority: 3,
      score: 25 + Math.min(20, daysSince(old.openedAt)),
    });

  return out.sort((a, b) => b.score - a.score);
}

const DISMISS_KEY = "elixir-todo-dismissed";
export function dismissedKeys(userId: string): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(`${DISMISS_KEY}:${userId}`) ?? "[]") as string[]);
  } catch {
    return new Set();
  }
}
export function dismissSuggestion(userId: string, key: string) {
  const s = dismissedKeys(userId);
  s.add(key);
  try {
    localStorage.setItem(`${DISMISS_KEY}:${userId}`, JSON.stringify([...s].slice(-200)));
  } catch {
    /* storage blocked */
  }
}
