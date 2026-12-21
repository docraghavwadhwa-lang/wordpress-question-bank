import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookX,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  Lock,
  Pencil,
  Search,
  Target,
  Trophy,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/qbank/AppHeader";
import { BottomNav } from "@/components/qbank/BottomNav";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { fetchAccess } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";
import {
  fetchMyAttempts,
  fetchTests,
  fetchTestsUnlocked,
  formatDuration,
  renameTest,
  SERIES,
  type TestAttempt,
  type TestRow,
} from "@/lib/tests";
import { GRAND_KINDS, grandKind, groupBySubject, sortInSession } from "@/lib/test-order";

export const Route = createFileRoute("/_authenticated/tests/")({
  head: () => ({
    meta: [
      { title: "Tests — Elixir" },
      {
        name: "description",
        content: "Timed NEET PG grand tests, mini tests and subject tests with detailed solutions.",
      },
    ],
  }),
  component: TestsPage,
});

function TestsPage() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const tests = useQuery({ queryKey: ["tests"], queryFn: fetchTests, staleTime: 10 * 60_000 });
  const access = useQuery({ queryKey: ["tests_unlocked"], queryFn: fetchTestsUnlocked });
  const attempts = useQuery({ queryKey: ["test_attempts"], queryFn: fetchMyAttempts });
  const roles = useQuery({ queryKey: ["access", user?.id], queryFn: fetchAccess, enabled: !!user });
  const isAdmin = !!roles.data?.admin;
  const [series, setSeries] = useState<string>(SERIES[0].key);
  const [session, setSession] = useState<string>("all");
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<TestRow | null>(null);
  const [groupBy, setGroupBy] = useState<"subject" | "year">("subject");
  const [open, setOpen] = useState<Set<string>>(new Set());
  const bySubject = series !== "Test Series" && groupBy === "subject";

  const sessions = useMemo(() => {
    const set = new Set(
      (tests.data ?? []).filter((t) => t.series === series).map((t) => t.session),
    );
    return [...set].sort().reverse();
  }, [tests.data, series]);

  const best = useMemo(() => {
    const map = new Map<string, TestAttempt>();
    for (const a of attempts.data ?? []) if (!map.has(a.test_id)) map.set(a.test_id, a);
    return map;
  }, [attempts.data]);

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of tests.data ?? []) m.set(t.series, (m.get(t.series) ?? 0) + 1);
    return m;
  }, [tests.data]);

  const needle = q.trim().toLowerCase();
  const visible = (tests.data ?? []).filter(
    (t) =>
      t.series === series &&
      (session === "all" || t.session === session) &&
      (!needle || t.title.toLowerCase().includes(needle)),
  );
  const grouped = useMemo(() => {
    if (bySubject) return groupBySubject(visible);
    const g = new Map<string, TestRow[]>();
    for (const t of visible) g.set(t.session, [...(g.get(t.session) ?? []), t]);
    return [...g.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([k, v]) => [k, sortInSession(v, series)] as [string, TestRow[]]);
  }, [visible, bySubject, series]);
  // Subject groups start folded so the page is a tidy list of subjects; searching opens them.
  const isOpen = (k: string) => !bySubject || !!needle || open.has(k);
  const toggleGroup = (k: string) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const unlocked = access.data ?? false;
  const seriesTests = (tests.data ?? []).filter((t) => t.series === series);
  const doneHere = seriesTests.filter((t) => best.has(t.id));
  const avg = doneHere.length
    ? Math.round(
        (100 *
          doneHere.reduce((s, t) => s + Math.max(0, best.get(t.id)!.score) / t.total_marks, 0)) /
          doneHere.length,
      )
    : null;

  const card = (t: TestRow, i: number, showYear: boolean) => {
                const last = best.get(t.id);
                const pct = last ? Math.max(0, Math.round((100 * last.score) / t.total_marks)) : 0;
                return (
                  <li
                    key={t.id}
                    className="group relative animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-300"
                    style={{ animationDelay: `${Math.min(i, 10) * 40}ms` }}
                  >
                    <Link
                      to="/tests/$testId"
                      params={{ testId: t.id }}
                      className="flex h-full items-center gap-3 rounded-2xl border bg-card p-4 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md active:scale-[0.99]"
                    >
                      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-secondary text-accent">
                        {last ? (
                          <CheckCircle2 className="h-5 w-5" />
                        ) : (
                          <Target className="h-5 w-5" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className={cn("font-semibold leading-snug", isAdmin && "pr-8")}>
                          {t.title}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                          {showYear && (
                            <span className="rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-primary">
                              {t.session.replace(/\s/g, "")}
                            </span>
                          )}
                          <span className="rounded-full bg-secondary px-2 py-0.5">
                            {t.num_questions} Qs
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-secondary px-2 py-0.5">
                            <Clock className="h-3 w-3" />
                            {formatDuration(t.duration_minutes)}
                          </span>
                          <span className="rounded-full bg-secondary px-2 py-0.5">
                            {t.total_marks} marks
                          </span>
                        </p>
                        {last && (
                          <div className="mt-2 flex items-center gap-2">
                            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-secondary">
                              <span
                                className="block h-full rounded-full bg-accent transition-all duration-700"
                                style={{ width: `${pct}%` }}
                              />
                            </span>
                            <span className="text-xs font-semibold text-primary">
                              {last.score}/{t.total_marks}
                            </span>
                          </div>
                        )}
                      </div>
                      {!unlocked && !last ? (
                        <Lock className="h-4 w-4 shrink-0 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                      )}
                    </Link>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => setEditing(t)}
                        aria-label={`Rename ${t.title}`}
                        title="Rename test"
                        className="absolute right-10 top-3 grid h-8 w-8 place-items-center rounded-full border bg-card text-muted-foreground shadow-sm transition-colors hover:border-primary hover:text-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </li>
                );
  };

  return (
    <div className="min-h-screen bg-background pb-28">
      <AppHeader />
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-5">
        {/* Header */}
        <div className="relative overflow-hidden rounded-3xl border border-[#2aa3a4]/40 bg-gradient-to-br from-[#0b3a3c] via-[#0e4c4e] to-[#178C8E] p-5 text-white shadow-lg shadow-black/20 animate-in fade-in slide-in-from-top-2 duration-500 sm:p-6">
          <span className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-[#5fcfcb]/20 blur-3xl" />
          <div className="relative flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/25">
              <ClipboardList className="h-6 w-6 text-[#5fcfcb]" />
            </span>
            <h1 className="font-display text-3xl leading-none sm:text-4xl">Tests</h1>
          </div>
          <div className="relative mt-5 grid grid-cols-3 gap-2">
            <Stat icon={ClipboardList} value={seriesTests.length} label="Tests" />
            <Stat icon={CheckCircle2} value={doneHere.length} label="Attempted" />
            <Stat icon={Trophy} value={avg == null ? "—" : `${avg}%`} label="Avg score" />
          </div>
        </div>

        <Link
          to="/tests/mistakes"
          className="tile-rise tile-shine group flex items-center gap-4 rounded-2xl border border-rose-400/40 bg-gradient-to-r from-rose-500/10 via-card to-card p-4 transition-all duration-300 hover:-translate-y-0.5 hover:border-rose-400/70 hover:shadow-lg active:scale-[0.99]"
        >
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-rose-500/15 text-rose-600 transition-transform duration-500 group-hover:-rotate-6 dark:text-rose-300">
            <BookX className="h-6 w-6" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display text-lg text-primary">Mistake notebook</span>
            <span className="block text-xs text-muted-foreground">
              Every wrong answer with its solution, as a PDF you can write on in Graphite
            </span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1" />
        </Link>

        {!access.isLoading && !unlocked && (
          <div className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-3 text-sm">
            <Lock className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p>
              <span className="font-semibold">Tests are coming soon.</span> You can browse the test
              list now; tests will open for everyone shortly.
            </p>
          </div>
        )}

        {/* Series switch */}
        <div className="grid grid-cols-3 gap-1 rounded-2xl border bg-card p-1">
          {SERIES.map((s) => (
            <button
              key={s.key}
              type="button"
              onClick={() => {
                setSeries(s.key);
                setSession("all");
              }}
              className={cn(
                "rounded-xl px-2 py-2.5 text-xs font-semibold transition-all duration-200 sm:text-sm",
                series === s.key
                  ? "bg-primary text-primary-foreground shadow-md"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground",
              )}
            >
              {s.label}
              <span
                className={cn(
                  "ml-1.5 rounded-full px-1.5 py-0.5 text-[10px]",
                  series === s.key ? "bg-white/20" : "bg-secondary",
                )}
              >
                {counts.get(s.key) ?? 0}
              </span>
            </button>
          ))}
        </div>

        {/* Search */}
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search tests by name"
              aria-label="Search tests"
              className="h-12 rounded-2xl bg-card pl-11 pr-11 text-base shadow-sm sm:text-sm"
            />
            {q && (
              <button
                type="button"
                onClick={() => setQ("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full text-muted-foreground hover:bg-secondary"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          {series !== "Test Series" && (
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-muted-foreground">Group by</span>
              <div className="relative grid grid-cols-2 rounded-full border bg-card p-0.5">
                <span
                  className={cn(
                    "absolute inset-y-0.5 w-[calc(50%-2px)] rounded-full bg-primary shadow transition-transform duration-300 ease-out",
                    groupBy === "year" ? "translate-x-[calc(100%+2px)]" : "translate-x-0.5",
                  )}
                  aria-hidden
                />
                {(["subject", "year"] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGroupBy(g)}
                    className={cn(
                      "relative z-10 rounded-full px-4 py-1.5 font-semibold capitalize transition-colors",
                      groupBy === g ? "text-primary-foreground" : "text-muted-foreground",
                    )}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          )}
          {sessions.length > 1 && (
            <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
              {["all", ...sessions].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSession(s)}
                  className={cn(
                    "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-200",
                    session === s
                      ? "border-primary bg-primary text-primary-foreground shadow-sm"
                      : "bg-card text-muted-foreground hover:border-primary/50 hover:text-foreground",
                  )}
                >
                  {s === "all" ? "All years" : s}
                </button>
              ))}
            </div>
          )}
        </div>

        {tests.isLoading && (
          <div className="grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-[92px] animate-pulse rounded-2xl border bg-card" />
            ))}
          </div>
        )}
        {tests.error && (
          <p className="py-10 text-center text-sm text-destructive">
            Couldn't load tests. Please refresh.
          </p>
        )}
        {!tests.isLoading && !tests.error && visible.length === 0 && (
          <p className="rounded-2xl border border-dashed py-10 text-center text-sm text-muted-foreground">
            No tests match your search.
          </p>
        )}

        {grouped.map(([key, list], gi) => {
          const done = list.filter((t) => best.has(t.id)).length;
          const expanded = isOpen(key);
          return (
            <section
              key={`${series}-${groupBy}-${key}`}
              className="space-y-3 animate-in fade-in slide-in-from-bottom-2 fill-mode-both duration-500"
              style={{ animationDelay: `${Math.min(gi, 12) * 45}ms` }}
            >
              {bySubject ? (
                <button
                  type="button"
                  onClick={() => toggleGroup(key)}
                  aria-expanded={expanded}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-2xl border bg-card p-3.5 text-left shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md",
                    expanded && "border-primary/40 bg-gradient-to-r from-accent/10 via-card to-card",
                  )}
                >
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary/10 font-display text-lg text-primary transition-transform duration-500 group-hover:rotate-6">
                    {key.charAt(0)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-display text-lg leading-tight text-primary">{key}</span>
                    <span className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                      {list.length} tests{done > 0 && ` · ${done} attempted`}
                      <span className="h-1 w-16 overflow-hidden rounded-full bg-secondary">
                        <span
                          className="block h-full rounded-full bg-accent transition-all duration-700"
                          style={{ width: `${Math.round((100 * done) / list.length)}%` }}
                        />
                      </span>
                    </span>
                  </span>
                  <ChevronRight
                    className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform duration-300", expanded && "rotate-90 text-primary")}
                  />
                </button>
              ) : (
                <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Session {key}
                  <span className="h-px flex-1 bg-border" />
                  <span className="font-semibold normal-case tracking-normal">{list.length} tests</span>
                </h2>
              )}
              {expanded &&
                (series === "Test Series" ? (
                  GRAND_KINDS.map((kind) => {
                    const part = list.filter((t) => grandKind(t.title) === kind.key);
                    if (!part.length) return null;
                    return (
                      <div key={kind.key} className="space-y-2">
                        <p className="flex items-center gap-1.5 pl-1 text-[11px] font-semibold text-accent">
                          <span className="h-1.5 w-1.5 rounded-full bg-accent" />
                          {kind.label}
                        </p>
                        <ul className="grid gap-3 sm:grid-cols-2">{part.map((t, i) => card(t, i, false))}</ul>
                      </div>
                    );
                  })
                ) : (
                  <ul className={cn("grid gap-3 sm:grid-cols-2", bySubject && "pl-2 sm:pl-4")}>
                    {list.map((t, i) => card(t, i, bySubject))}
                  </ul>
                ))}
            </section>
          );
        })}
      </main>
      <RenameDialog
        test={editing}
        onClose={() => setEditing(null)}
        onSaved={(id, title) => {
          qc.setQueryData<TestRow[]>(["tests"], (old) =>
            (old ?? []).map((x) => (x.id === id ? { ...x, title } : x)),
          );
          void qc.invalidateQueries({ queryKey: ["tests"] });
        }}
      />
      <BottomNav />
    </div>
  );
}

function Stat({
  icon: Icon,
  value,
  label,
}: {
  icon: typeof Trophy;
  value: number | string;
  label: string;
}) {
  return (
    <div className="rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/10 backdrop-blur">
      <Icon className="h-4 w-4 text-[#5fcfcb]" />
      <p className="mt-1 font-display text-2xl leading-none">{value}</p>
      <p className="mt-0.5 text-[11px] text-white/70">{label}</p>
    </div>
  );
}

function RenameDialog({
  test,
  onClose,
  onSaved,
}: {
  test: TestRow | null;
  onClose: () => void;
  onSaved: (id: string, title: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [saving, setSaving] = useState(false);
  const [openFor, setOpenFor] = useState<string | null>(null);
  if (test && openFor !== test.id) {
    setOpenFor(test.id);
    setTitle(test.title);
  }
  if (!test && openFor) setOpenFor(null);

  async function save() {
    if (!test) return;
    const next = title.trim();
    if (!next || next === test.title) return onClose();
    setSaving(true);
    try {
      await renameTest(test.id, next);
      onSaved(test.id, next);
      toast.success("Test renamed");
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't rename the test");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={!!test} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rename test</DialogTitle>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <Input
            autoFocus
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Test name"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !title.trim()}>
              {saving ? "Saving…" : "Save"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
