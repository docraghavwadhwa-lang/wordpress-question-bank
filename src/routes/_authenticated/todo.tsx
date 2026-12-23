import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import {
  AlarmClock,
  BookOpenCheck,
  Bookmark,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Flame,
  ListChecks,
  NotebookPen,
  Plus,
  RefreshCw,
  Sparkles,
  Star,
  Sun,
  Timer,
  Trash2,
  TrendingUp,
  X,
  Zap,
  ClipboardList,
} from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/qbank/AppHeader";
import { BottomNav } from "@/components/qbank/BottomNav";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { useLibraryTimer } from "@/contexts/LibraryTimerContext";
import {
  addStudyTodo,
  deleteStudyTodo,
  fetchStudyTodos,
  toggleStudyTodo,
  updateStudyTodo,
  type StudyTodo,
} from "@/lib/library";
import {
  buildSuggestions,
  dismissedKeys,
  dismissSuggestion,
  type Suggestion,
  type SuggestionKind,
} from "@/lib/todo-suggestions";
import { cn } from "@/lib/utils";
import { ElixirDatePicker, ElixirTimePicker } from "@/components/ui/elixir-pickers";
import { askNotificationPermission } from "@/lib/alarms";

export const Route = createFileRoute("/_authenticated/todo")({
  head: () => ({ meta: [{ title: "To-do · Elixir" }] }),
  component: TodoPage,
});

type View = "today" | "important" | "planned" | "all" | "done";
const VIEWS: { key: View; label: string; icon: typeof Sun }[] = [
  { key: "today", label: "My day", icon: Sun },
  { key: "important", label: "Important", icon: Star },
  { key: "planned", label: "Planned", icon: CalendarDays },
  { key: "all", label: "All", icon: ListChecks },
  { key: "done", label: "Completed", icon: CheckCircle2 },
];
const KIND_ICON: Record<SuggestionKind, typeof Sun> = {
  mistakes: BookOpenCheck,
  stale: Clock,
  weak: TrendingUp,
  bookmarks: Bookmark,
  streak: Flame,
  blitz: Zap,
  focus: Timer,
  test: ClipboardList,
  "test-mistakes": ClipboardList,
  notes: NotebookPen,
};
const PRIORITY = [
  { v: 0, label: "None", dot: "bg-muted-foreground/30" },
  { v: 1, label: "Low", dot: "bg-sky-500" },
  { v: 2, label: "Medium", dot: "bg-amber-500" },
  { v: 3, label: "High", dot: "bg-rose-500" },
];

const iso = (d: Date) => d.toLocaleDateString("en-CA");
const todayIso = () => iso(new Date());
const addDays = (n: number) => iso(new Date(Date.now() + n * 86_400_000));
const hhmm = (d: Date) =>
  `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
function dueLabel(d: string) {
  if (d === todayIso()) return "Today";
  if (d === addDays(1)) return "Tomorrow";
  if (d === addDays(-1)) return "Yesterday";
  return new Date(d + "T00:00").toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
/** "Revise renal tomorrow !" → due tomorrow, important. */
function parseQuick(text: string): { task: string; due: string | null; important: boolean } {
  let t = ` ${text} `;
  let due: string | null = null;
  const rules: [RegExp, () => string][] = [
    [/\s(today|tonight)\s/i, () => todayIso()],
    [/\s(tomorrow|tmrw)\s/i, () => addDays(1)],
    [/\snext week\s/i, () => addDays(7)],
    [/\sin (\d{1,2}) days?\s/i, () => addDays(Number(RegExp.$1))],
  ];
  for (const [re, f] of rules)
    if (re.test(t)) {
      due = f();
      t = t.replace(re, " ");
      break;
    }
  const important = /\s!\s|!$/.test(t.trimEnd());
  t = t.replace(/\s!(\s|$)/g, " ");
  return { task: t.trim().replace(/\s+/g, " "), due, important };
}

function TodoPage() {
  const { user } = useAuth();
  const uid = user?.id;
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { openOverlay } = useLibraryTimer();
  const [view, setView] = useState<View>("today");
  const [text, setText] = useState("");
  const [editing, setEditing] = useState<StudyTodo | null>(null);
  const [justDone, setJustDone] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<Set<string>>(() =>
    uid ? dismissedKeys(uid) : new Set(),
  );
  const input = useRef<HTMLInputElement>(null);

  const todos = useQuery({
    queryKey: ["todos", uid],
    queryFn: () => fetchStudyTodos(uid!),
    enabled: !!uid,
  });
  const sugg = useQuery({
    queryKey: ["todo-suggestions", uid],
    queryFn: () => buildSuggestions(uid!),
    enabled: !!uid,
    staleTime: 5 * 60_000,
  });
  const list = todos.data ?? [];
  const setList = (f: (l: StudyTodo[]) => StudyTodo[]) =>
    qc.setQueryData<StudyTodo[]>(["todos", uid], (l) => f(l ?? []));

  const t0 = todayIso();
  const createdDay = (t: StudyTodo) => (t.created_at ? iso(new Date(t.created_at)) : t0);
  const inView = (t: StudyTodo, v: View) => {
    if (v === "done") return t.completed;
    if (t.completed && v !== "today") return false;
    if (v === "today")
      return t.due_date
        ? t.due_date <= t0 && (!t.completed || iso(new Date(t.completed_at ?? 0)) === t0)
        : createdDay(t) === t0 || (!t.completed && false);
    if (v === "important") return !!t.important;
    if (v === "planned") return !!t.due_date;
    return true;
  };
  const counts = useMemo(
    () =>
      Object.fromEntries(
        VIEWS.map((v) => [
          v.key,
          list.filter((t) => inView(t, v.key) && (v.key === "done" || !t.completed)).length,
        ]),
      ),
    [list],
  ); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = list.filter((t) => inView(t, view));
  const open = shown.filter((t) => !t.completed);
  const doneHere = view === "done" ? shown : shown.filter((t) => t.completed);

  // Today's progress (My day).
  const myDay = list.filter((t) => inView(t, "today"));
  const pct = myDay.length
    ? Math.round((myDay.filter((t) => t.completed).length / myDay.length) * 100)
    : 0;

  const groups = useMemo(() => {
    if (view !== "planned" && view !== "all") return [{ label: "", items: open }];
    const g: Record<string, StudyTodo[]> = {
      Overdue: [],
      Today: [],
      Tomorrow: [],
      Upcoming: [],
      "No date": [],
    };
    for (const t of open) {
      const d = t.due_date;
      if (!d) g["No date"]!.push(t);
      else if (d < t0) g["Overdue"]!.push(t);
      else if (d === t0) g["Today"]!.push(t);
      else if (d === addDays(1)) g["Tomorrow"]!.push(t);
      else g["Upcoming"]!.push(t);
    }
    Object.values(g).forEach((l) =>
      l.sort(
        (a, b) =>
          (a.due_date ?? "9").localeCompare(b.due_date ?? "9") ||
          (b.priority ?? 0) - (a.priority ?? 0),
      ),
    );
    return Object.entries(g)
      .filter(([, l]) => l.length)
      .map(([label, items]) => ({ label, items }));
  }, [open, view, t0]);

  const activeSources = new Set(list.filter((t) => !t.completed && t.source).map((t) => t.source));
  const suggestions = (sugg.data ?? [])
    .filter((s) => !dismissed.has(s.key) && !activeSources.has(s.key))
    .slice(0, 5);

  async function add(raw: string, extras: Parameters<typeof addStudyTodo>[2] = {}) {
    if (!uid) return;
    const p = parseQuick(raw);
    if (!p.task) return;
    const due =
      extras.due_date !== undefined ? extras.due_date : (p.due ?? (view === "today" ? t0 : null));
    const t = await addStudyTodo(uid, p.task, {
      important: view === "important" || p.important,
      due_date: due,
      ...extras,
      ...(extras.due_date === undefined ? { due_date: due } : {}),
    });
    setList((l) => [t, ...l]);
  }
  async function acceptSuggestion(s: Suggestion) {
    await add(s.title, {
      source: s.key,
      link: s.link,
      priority: 4 - s.priority,
      due_date: t0,
      notes: s.reason,
    });
    toast.success("Added to My day", { description: s.title });
  }
  async function toggle(t: StudyTodo) {
    const completed = !t.completed;
    if (completed) {
      setJustDone(t.id);
      setTimeout(() => setJustDone(null), 700);
    }
    setList((l) =>
      l.map((x) =>
        x.id === t.id
          ? { ...x, completed, completed_at: completed ? new Date().toISOString() : null }
          : x,
      ),
    );
    await toggleStudyTodo(t.id, completed);
  }
  async function setAlarm(t: StudyTodo, at: Date) {
    void askNotificationPermission();
    await patch(t, { remind_at: at.toISOString(), ...(t.due_date ? {} : { due_date: iso(at) }) });
    window.dispatchEvent(new Event("elixir-todos"));
    toast.success(
      `Alarm set for ${at.toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" })}`,
    );
  }
  async function patch(t: StudyTodo, p: Partial<StudyTodo>) {
    setList((l) => l.map((x) => (x.id === t.id ? { ...x, ...p } : x)));
    if (editing?.id === t.id) setEditing({ ...t, ...p });
    await updateStudyTodo(t.id, p);
  }
  async function remove(t: StudyTodo) {
    setList((l) => l.filter((x) => x.id !== t.id));
    setEditing(null);
    await deleteStudyTodo(t.id);
    toast("Task deleted", {
      action: {
        label: "Undo",
        onClick: () =>
          void add(t.task, {
            due_date: t.due_date ?? null,
            important: !!t.important,
            priority: t.priority ?? 0,
            notes: t.notes ?? null,
            source: t.source ?? null,
            link: t.link ?? null,
          }),
      },
    });
  }
  function go(link: string) {
    if (link === "sanctuary") return openOverlay();
    void navigate({ to: link as "/" });
  }

  const greeting =
    new Date().getHours() < 12
      ? "Good morning"
      : new Date().getHours() < 17
        ? "Good afternoon"
        : "Good evening";
  const ViewIcon = VIEWS.find((v) => v.key === view)!.icon;

  return (
    <div className="min-h-screen bg-background pb-28">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-4 py-5">
        <Link
          to="/"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-primary"
        >
          <ChevronLeft className="h-4 w-4" /> Home
        </Link>

        {/* Header */}
        <header className="page-in relative mt-3 overflow-hidden rounded-3xl border border-[#2aa3a4]/40 bg-gradient-to-br from-[#0b3a3c] via-[#0e4c4e] to-[#178C8E] p-5 text-white shadow-lg shadow-black/20 sm:p-6">
          <span className="pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full bg-[#5fcfcb]/25 blur-3xl" />
          <div className="relative flex items-center gap-4">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9fe7e4]">
                {greeting}
              </p>
              <h1 className="mt-1 font-display text-3xl leading-none sm:text-4xl">To-do</h1>
              <p className="mt-2 text-sm text-white/75">
                {new Date().toLocaleDateString(undefined, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                })}
              </p>
            </div>
            <ProgressRing
              pct={pct}
              label={`${myDay.filter((t) => t.completed).length}/${myDay.length}`}
            />
          </div>
          <Link
            to="/alarms"
            className="relative mt-4 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/25"
          >
            <AlarmClock className="h-3.5 w-3.5" /> Alarm clock
          </Link>
        </header>

        <div className="mt-5 grid gap-5 md:grid-cols-[220px_1fr]">
          {/* Smart lists */}
          <nav className="page-in no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 md:mx-0 md:flex-col md:gap-1 md:overflow-visible md:px-0">
            {VIEWS.map((v) => (
              <button
                key={v.key}
                onClick={() => setView(v.key)}
                className={cn(
                  "flex shrink-0 items-center gap-2.5 rounded-xl border px-3 py-2 text-sm font-medium transition-all duration-200 md:border-transparent",
                  view === v.key
                    ? "border-accent/40 bg-accent/12 text-primary shadow-sm md:border-accent/30"
                    : "bg-card text-muted-foreground hover:bg-muted md:bg-transparent",
                )}
              >
                <v.icon className={cn("h-4 w-4", view === v.key && "text-accent")} />
                <span className="flex-1 text-left">{v.label}</span>
                {!!counts[v.key] && (
                  <span className="rounded-full bg-muted px-1.5 text-[11px] tabular-nums">
                    {counts[v.key]}
                  </span>
                )}
              </button>
            ))}
          </nav>

          <section className="min-w-0 space-y-5">
            {/* Quick add */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const v = text;
                setText("");
                void add(v);
                input.current?.focus();
              }}
              className="page-in flex items-center gap-2 rounded-2xl border bg-card p-1.5 pl-3 shadow-sm transition-shadow focus-within:border-accent/60 focus-within:shadow-md focus-within:shadow-accent/10"
            >
              <Plus className="h-4 w-4 shrink-0 text-accent" />
              <input
                ref={input}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  view === "important"
                    ? "Add an important task"
                    : "Add a task — try “Revise renal tomorrow !”"
                }
                className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground/70"
                enterKeyHint="done"
              />
              <button
                disabled={!text.trim()}
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-foreground transition-all active:scale-90 disabled:opacity-40"
              >
                <Check className="h-4 w-4" />
              </button>
            </form>

            {/* Smart suggestions */}
            {view !== "done" && (
              <div className="page-in rounded-2xl border border-accent/25 bg-gradient-to-br from-accent/8 via-card to-card p-4 [animation-delay:80ms]">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-lg bg-accent/15 text-accent">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-primary">Suggested for you</p>
                    <p className="text-[11px] text-muted-foreground">
                      From your quizzes, tests, Apothecary, Graphite and streak
                    </p>
                  </div>
                  <button
                    onClick={() => void sugg.refetch()}
                    aria-label="Refresh suggestions"
                    className="grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                  >
                    <RefreshCw className={cn("h-4 w-4", sugg.isFetching && "animate-spin")} />
                  </button>
                </div>
                <div className="mt-3 space-y-2">
                  {sugg.isPending &&
                    [0, 1, 2].map((i) => (
                      <div key={i} className="h-14 animate-pulse rounded-xl bg-muted/60" />
                    ))}
                  {!sugg.isPending && !suggestions.length && (
                    <p className="rounded-xl bg-muted/40 px-3 py-3 text-xs text-muted-foreground">
                      You're on top of everything. New suggestions appear as you practise.
                    </p>
                  )}
                  {suggestions.map((s, i) => {
                    const Icon = KIND_ICON[s.kind];
                    return (
                      <div
                        key={s.key}
                        className="todo-row flex items-center gap-3 rounded-xl border bg-card px-3 py-2.5"
                        style={{ animationDelay: `${i * 50}ms` }}
                      >
                        <span
                          className={cn(
                            "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                            s.priority === 1
                              ? "bg-rose-500/12 text-rose-600 dark:text-rose-300"
                              : "bg-accent/12 text-accent",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <button onClick={() => go(s.link)} className="min-w-0 flex-1 text-left">
                          <p className="truncate text-sm font-medium text-foreground">{s.title}</p>
                          <p className="truncate text-[11px] text-muted-foreground">{s.reason}</p>
                        </button>
                        <button
                          onClick={() => void acceptSuggestion(s)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 text-xs font-semibold text-accent-foreground transition-transform active:scale-95"
                        >
                          <Plus className="h-3.5 w-3.5" /> Add
                        </button>
                        <button
                          onClick={() => {
                            if (!uid) return;
                            dismissSuggestion(uid, s.key);
                            setDismissed(new Set(dismissedKeys(uid)));
                          }}
                          aria-label="Dismiss suggestion"
                          className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Tasks */}
            <div className="page-in space-y-4 [animation-delay:140ms]">
              <div className="flex items-center gap-2 text-primary">
                <ViewIcon className="h-4 w-4 text-accent" />
                <h2 className="font-display text-xl">{VIEWS.find((v) => v.key === view)!.label}</h2>
              </div>
              {todos.isPending && <div className="h-16 animate-pulse rounded-2xl bg-muted/60" />}
              {!todos.isPending && !open.length && !doneHere.length && (
                <div className="grid place-items-center rounded-2xl border border-dashed px-6 py-10 text-center">
                  <span className="grid h-12 w-12 place-items-center rounded-2xl bg-accent/12 text-accent tile-float">
                    <ListChecks className="h-6 w-6" />
                  </span>
                  <p className="mt-3 font-medium text-primary">
                    {view === "done" ? "Nothing completed yet" : "Nothing here yet"}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Add a task above or pick a suggestion.
                  </p>
                </div>
              )}
              {groups.map((g) => (
                <div key={g.label || "list"} className="space-y-2">
                  {g.label && (
                    <p
                      className={cn(
                        "text-[11px] font-semibold uppercase tracking-wider",
                        g.label === "Overdue" ? "text-rose-500" : "text-muted-foreground",
                      )}
                    >
                      {g.label} · {g.items.length}
                    </p>
                  )}
                  {g.items.map((t, i) => (
                    <TodoRow
                      key={t.id}
                      t={t}
                      i={i}
                      flash={justDone === t.id}
                      onToggle={() => void toggle(t)}
                      onStar={() => void patch(t, { important: !t.important })}
                      onOpen={() => setEditing(t)}
                      {...(t.link ? { onGo: () => go(t.link!) } : {})}
                    />
                  ))}
                </div>
              ))}
              {view !== "done" && !!doneHere.length && (
                <details className="group space-y-2" open={doneHere.length <= 3}>
                  <summary className="cursor-pointer list-none text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Completed · {doneHere.length}
                  </summary>
                  <div className="mt-2 space-y-2">
                    {doneHere.map((t, i) => (
                      <TodoRow
                        key={t.id}
                        t={t}
                        i={i}
                        flash={false}
                        onToggle={() => void toggle(t)}
                        onStar={() => void patch(t, { important: !t.important })}
                        onOpen={() => setEditing(t)}
                      />
                    ))}
                  </div>
                </details>
              )}
              {view === "done" &&
                doneHere.map((t, i) => (
                  <TodoRow
                    key={t.id}
                    t={t}
                    i={i}
                    flash={false}
                    onToggle={() => void toggle(t)}
                    onStar={() => void patch(t, { important: !t.important })}
                    onOpen={() => setEditing(t)}
                  />
                ))}
            </div>
          </section>
        </div>
      </main>

      {/* Details */}
      <Sheet open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <SheetContent side="right" className="w-full max-w-md overflow-y-auto">
          {editing && (
            <>
              <SheetHeader>
                <SheetTitle className="font-display text-2xl text-primary">Task details</SheetTitle>
              </SheetHeader>
              <div className="mt-5 space-y-5">
                <input
                  defaultValue={editing.task}
                  key={editing.id}
                  onBlur={(e) =>
                    e.target.value.trim() &&
                    e.target.value !== editing.task &&
                    void patch(editing, { task: e.target.value.trim() })
                  }
                  className="w-full rounded-xl border bg-card px-3 py-2.5 text-base font-medium outline-none focus:border-accent"
                />
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Due
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { l: "Today", v: t0 },
                      { l: "Tomorrow", v: addDays(1) },
                      { l: "Next week", v: addDays(7) },
                      { l: "No date", v: null },
                    ].map((o) => (
                      <button
                        key={o.l}
                        onClick={() => void patch(editing, { due_date: o.v })}
                        className={cn(
                          "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                          editing.due_date === o.v
                            ? "border-accent bg-accent/12 text-primary"
                            : "hover:bg-muted",
                        )}
                      >
                        {o.l}
                      </button>
                    ))}
                    <ElixirDatePicker
                      value={editing.due_date ?? null}
                      onChange={(v) => void patch(editing, { due_date: v })}
                      placeholder="Pick a date"
                    />
                  </div>
                </div>
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <AlarmClock className="h-3.5 w-3.5" /> Alarm
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {[
                      { l: "In 30 min", v: () => new Date(Date.now() + 30 * 60_000) },
                      { l: "In 1 hour", v: () => new Date(Date.now() + 60 * 60_000) },
                      {
                        l: "This evening",
                        v: () => {
                          const d = new Date();
                          d.setHours(19, 0, 0, 0);
                          return d;
                        },
                      },
                      {
                        l: "Tomorrow 8 AM",
                        v: () => {
                          const d = new Date(Date.now() + 86_400_000);
                          d.setHours(8, 0, 0, 0);
                          return d;
                        },
                      },
                    ].map((o) => (
                      <button
                        key={o.l}
                        type="button"
                        onClick={() => void setAlarm(editing, o.v())}
                        className="rounded-full border px-3 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
                      >
                        {o.l}
                      </button>
                    ))}
                    <ElixirTimePicker
                      value={editing.remind_at ? hhmm(new Date(editing.remind_at)) : null}
                      onChange={(v) => {
                        if (!v) return void patch(editing, { remind_at: null });
                        const [h, m] = v.split(":").map(Number) as [number, number];
                        const d = new Date(`${editing.due_date ?? t0}T00:00`);
                        d.setHours(h, m, 0, 0);
                        if (d < new Date()) d.setDate(d.getDate() + 1);
                        void setAlarm(editing, d);
                      }}
                    />
                  </div>
                  {editing.remind_at && (
                    <p className="mt-2 flex items-center justify-between rounded-xl bg-accent/10 px-3 py-2 text-xs font-medium text-primary animate-in fade-in">
                      <span>
                        Rings{" "}
                        {new Date(editing.remind_at).toLocaleString("en-IN", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          hour: "numeric",
                          minute: "2-digit",
                        })}
                      </span>
                      <button
                        type="button"
                        onClick={() => void patch(editing, { remind_at: null })}
                        className="font-semibold text-muted-foreground hover:text-foreground"
                      >
                        Remove
                      </button>
                    </p>
                  )}
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    Alarms ring while Elixir is open on this device.
                  </p>
                </div>
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Priority
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {PRIORITY.map((p) => (
                      <button
                        key={p.v}
                        onClick={() => void patch(editing, { priority: p.v })}
                        className={cn(
                          "flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium",
                          (editing.priority ?? 0) === p.v
                            ? "border-accent bg-accent/12 text-primary"
                            : "hover:bg-muted",
                        )}
                      >
                        <span className={cn("h-2 w-2 rounded-full", p.dot)} />
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  onClick={() => void patch(editing, { important: !editing.important })}
                  className="flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-sm"
                >
                  <Star
                    className={cn(
                      "h-4 w-4",
                      editing.important ? "fill-amber-400 text-amber-400" : "text-muted-foreground",
                    )}
                  />
                  {editing.important ? "Marked important" : "Mark as important"}
                </button>
                <div>
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Notes
                  </p>
                  <Textarea
                    key={editing.id + "n"}
                    defaultValue={editing.notes ?? ""}
                    rows={4}
                    placeholder="Add notes"
                    onBlur={(e) =>
                      e.target.value !== (editing.notes ?? "") &&
                      void patch(editing, { notes: e.target.value || null })
                    }
                  />
                </div>
                {editing.link && (
                  <button
                    onClick={() => {
                      setEditing(null);
                      go(editing.link!);
                    }}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent px-3 py-2.5 text-sm font-semibold text-accent-foreground"
                  >
                    <AlarmClock className="h-4 w-4" /> Start now
                  </button>
                )}
                <div className="flex items-center justify-between border-t pt-4 text-xs text-muted-foreground">
                  <span>
                    Created{" "}
                    {new Date(editing.created_at).toLocaleDateString(undefined, {
                      day: "numeric",
                      month: "short",
                    })}
                  </span>
                  <button
                    onClick={() => void remove(editing)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 font-medium text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-4 w-4" /> Delete
                  </button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <BottomNav />
    </div>
  );
}

function TodoRow({
  t,
  i,
  flash,
  onToggle,
  onStar,
  onOpen,
  onGo,
}: {
  t: StudyTodo;
  i: number;
  flash: boolean;
  onToggle: () => void;
  onStar: () => void;
  onOpen: () => void;
  onGo?: () => void;
}) {
  const overdue = !t.completed && t.due_date && t.due_date < todayIso();
  const pr = PRIORITY.find((p) => p.v === (t.priority ?? 0));
  return (
    <div
      className={cn(
        "todo-row group flex items-center gap-3 rounded-2xl border bg-card px-3 py-3 shadow-sm transition-all duration-300 hover:border-accent/40 hover:shadow-md",
        t.completed && "opacity-60",
        flash && "todo-done",
      )}
      style={{ animationDelay: `${Math.min(i, 8) * 35}ms` }}
    >
      <button
        onClick={onToggle}
        aria-label={t.completed ? "Mark not done" : "Mark done"}
        className={cn(
          "todo-check grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition-all duration-300",
          t.completed
            ? "border-accent bg-accent text-accent-foreground"
            : "border-muted-foreground/40 hover:border-accent",
        )}
      >
        {t.completed && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
      </button>
      <button onClick={onOpen} className="min-w-0 flex-1 text-left">
        <p
          className={cn(
            "text-sm font-medium text-foreground transition-all",
            t.completed && "text-muted-foreground line-through",
          )}
        >
          {t.task}
        </p>
        <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-muted-foreground">
          {t.due_date && (
            <span
              className={cn(
                "inline-flex items-center gap-1",
                overdue && "font-semibold text-rose-500",
              )}
            >
              <CalendarDays className="h-3 w-3" />
              {dueLabel(t.due_date)}
            </span>
          )}
          {t.remind_at && !t.completed && (
            <span className="inline-flex items-center gap-1 text-accent">
              <AlarmClock className="h-3 w-3" />
              {new Date(t.remind_at).toLocaleTimeString("en-IN", {
                hour: "numeric",
                minute: "2-digit",
              })}
            </span>
          )}
          {!!t.priority && pr && (
            <span className="inline-flex items-center gap-1">
              <span className={cn("h-1.5 w-1.5 rounded-full", pr.dot)} />
              {pr.label}
            </span>
          )}
          {t.source && (
            <span className="inline-flex items-center gap-1 text-accent">
              <Sparkles className="h-3 w-3" />
              Suggested
            </span>
          )}
          {t.notes && !t.source && <span className="truncate">{t.notes}</span>}
        </span>
      </button>
      {onGo && !t.completed && (
        <button
          onClick={onGo}
          className="hidden h-8 shrink-0 items-center rounded-lg border px-2.5 text-xs font-medium text-primary hover:bg-muted sm:inline-flex"
        >
          Start
        </button>
      )}
      <button
        onClick={onStar}
        aria-label="Important"
        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-transform active:scale-75"
      >
        <Star
          className={cn(
            "h-4 w-4 transition-colors",
            t.important
              ? "fill-amber-400 text-amber-400"
              : "text-muted-foreground/50 group-hover:text-muted-foreground",
          )}
        />
      </button>
    </div>
  );
}

function ProgressRing({ pct, label }: { pct: number; label: string }) {
  const r = 30,
    c = 2 * Math.PI * r;
  return (
    <div className="relative grid h-20 w-20 shrink-0 place-items-center">
      <svg viewBox="0 0 72 72" className="absolute inset-0 -rotate-90">
        <circle cx="36" cy="36" r={r} fill="none" stroke="rgba(255,255,255,.15)" strokeWidth="6" />
        <circle
          cx="36"
          cy="36"
          r={r}
          fill="none"
          stroke="#5fcfcb"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className="transition-[stroke-dashoffset] duration-700 ease-out"
        />
      </svg>
      <span className="text-center">
        <span className="block font-display text-lg leading-none">{label}</span>
        <span className="text-[10px] uppercase tracking-wider text-white/65">today</span>
      </span>
    </div>
  );
}
