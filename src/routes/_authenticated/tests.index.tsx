import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, ClipboardList, Clock, Lock, Search } from "lucide-react";
import { AppHeader } from "@/components/qbank/AppHeader";
import { BottomNav } from "@/components/qbank/BottomNav";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { fetchTestsUnlocked, fetchMyAttempts, fetchTests, formatDuration, SERIES, type TestAttempt } from "@/lib/tests";

export const Route = createFileRoute("/_authenticated/tests/")({
  head: () => ({
    meta: [
      { title: "Tests — Elixir" },
      { name: "description", content: "Timed NEET PG grand tests, mini tests and subject tests with detailed solutions." },
    ],
  }),
  component: TestsPage,
});

function TestsPage() {
  const tests = useQuery({ queryKey: ["tests"], queryFn: fetchTests, staleTime: 10 * 60_000 });
  const access = useQuery({ queryKey: ["tests_unlocked"], queryFn: fetchTestsUnlocked });
  const attempts = useQuery({ queryKey: ["test_attempts"], queryFn: fetchMyAttempts });
  const [series, setSeries] = useState<string>(SERIES[0].key);
  const [session, setSession] = useState<string>("all");
  const [q, setQ] = useState("");

  const sessions = useMemo(() => {
    const set = new Set((tests.data ?? []).filter((t) => t.series === series).map((t) => t.session));
    return [...set].sort().reverse();
  }, [tests.data, series]);

  const best = useMemo(() => {
    const map = new Map<string, TestAttempt>();
    for (const a of attempts.data ?? []) if (!map.has(a.test_id)) map.set(a.test_id, a);
    return map;
  }, [attempts.data]);

  const visible = (tests.data ?? []).filter(
    (t) => t.series === series && (session === "all" || t.session === session) &&
      (!q.trim() || t.title.toLowerCase().includes(q.trim().toLowerCase()))
  );
  const grouped = useMemo(() => {
    const g = new Map<string, typeof visible>();
    for (const t of visible) g.set(t.session, [...(g.get(t.session) ?? []), t]);
    return [...g.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [visible]);

  const unlocked = access.data ?? false;

  return (
    <div className="min-h-screen bg-background pb-24">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-5 space-y-4">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold text-primary">
            <ClipboardList className="h-6 w-6" /> Tests
          </h1>
          <p className="text-sm text-muted-foreground">
            Timed mock tests with +4 / −1 marking.
          </p>
        </div>

        {!access.isLoading && !unlocked && (
          <div className="flex items-start gap-3 rounded-xl border border-primary/30 bg-primary/5 p-3 text-sm">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p><span className="font-semibold">Tests are coming soon.</span> You can browse the test list now; tests will open for everyone shortly.</p>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1">
          {SERIES.map((s) => (
            <button key={s.key} type="button" onClick={() => { setSeries(s.key); setSession("all"); }}
              className={cn("rounded-lg px-2 py-2 text-xs font-semibold transition-all",
                series === s.key ? "bg-card text-primary shadow-sm" : "text-muted-foreground hover:text-foreground")}>
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tests" className="pl-9" />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar">
            {["all", ...sessions].map((s) => (
              <button key={s} type="button" onClick={() => setSession(s)}
                className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold",
                  session === s ? "border-primary bg-primary text-primary-foreground" : "bg-card text-muted-foreground")}>
                {s === "all" ? "All years" : s}
              </button>
            ))}
          </div>
        </div>

        {tests.isLoading && <p className="py-10 text-center text-sm text-muted-foreground">Loading tests…</p>}
        {tests.error && <p className="py-10 text-center text-sm text-destructive">Couldn't load tests. Please refresh.</p>}
        {!tests.isLoading && !tests.error && visible.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">No tests match your search.</p>
        )}

        {grouped.map(([sess, list]) => (
          <section key={sess} className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Session {sess}</h2>
            <ul className="space-y-2">
              {list.map((t) => {
                const locked = !unlocked;
                const last = best.get(t.id);
                return (
                  <li key={t.id}>
                    <Link to="/tests/$testId" params={{ testId: t.id }}
                      className="flex items-center gap-3 rounded-xl border bg-card p-3 shadow-xs transition-colors hover:border-primary/50">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <p className="truncate font-semibold">{t.title}</p>
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-3 text-xs text-muted-foreground">
                          <span>{t.num_questions} Qs</span>
                          <span className="inline-flex items-center gap-1"><Clock className="h-3 w-3" />{formatDuration(t.duration_minutes)}</span>
                          <span>{t.total_marks} marks</span>
                        </p>
                      </div>
                      {last ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary">
                          <CheckCircle2 className="h-4 w-4" />{last.score}/{t.total_marks}
                        </span>
                      ) : locked ? (
                        <Lock className="h-4 w-4 text-muted-foreground" />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </main>
      <BottomNav />
    </div>
  );
}
