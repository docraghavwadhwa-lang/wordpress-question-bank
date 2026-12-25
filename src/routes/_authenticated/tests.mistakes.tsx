import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookX, CheckCircle2, ChevronDown, ChevronLeft, Download, Loader2, PenLine, RefreshCw, Search, XCircle } from "lucide-react";
import { toast } from "sonner";
import { AppHeader } from "@/components/qbank/AppHeader";
import { BottomNav } from "@/components/qbank/BottomNav";
import { ListenButton } from "@/components/qbank/ListenButton";
import { QuestionHtml } from "@/components/qbank/QuestionHtml";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { TestShield } from "@/components/security/TestShield";
import { exportPdf } from "@/lib/graphite/io";
import { makeStore } from "@/lib/graphite/store";
import { groupMistakes, loadMistakes, NOTEBOOK_ID, seriesLabel, syncMistakeNotebook, type Mistake } from "@/lib/mistake-notebook";
import { SERIES, testImageUrl } from "@/lib/tests";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/tests/mistakes")({
  head: () => ({ meta: [{ title: "Mistake notebook · Elixir" }] }),
  component: () => <TestShield><MistakeNotebookPage /></TestShield>,
});

function MistakeNotebookPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const store = useMemo(() => (user ? makeStore(user.id) : null), [user]);
  const mistakes = useQuery({ queryKey: ["test-mistakes", user?.id], queryFn: loadMistakes, enabled: !!user, staleTime: 60_000 });
  const [series, setSeries] = useState<string>("all");
  const [q, setQ] = useState("");
  const [hideFixed, setHideFixed] = useState(false);
  const [sync, setSync] = useState<{ state: "idle" | "syncing" | "ready"; done?: number; total?: number; added?: number }>({ state: "idle" });
  const [busy, setBusy] = useState<"pdf" | "open" | null>(null);
  const syncing = useRef<Promise<unknown> | null>(null);

  const runSync = () => {
    if (!store || !mistakes.data) return Promise.resolve();
    if (syncing.current) return syncing.current;
    setSync({ state: "syncing" });
    const p = syncMistakeNotebook(store, mistakes.data, (done, total) => setSync({ state: "syncing", done, total }))
      .then((r) => setSync({ state: "ready", added: r.added }))
      .catch((e) => { console.error(e); setSync({ state: "idle" }); toast.error("Couldn't update the notebook. Please try again."); })
      .finally(() => { syncing.current = null; });
    syncing.current = p;
    return p;
  };
  // Keep the Graphite notebook up to date whenever the list loads.
  useEffect(() => { if (mistakes.data?.length) void runSync(); }, [mistakes.data, store]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = (mistakes.data ?? []).filter((m) =>
    (series === "all" || m.test.series === series) && (!hideFixed || !m.fixed) &&
    (!q.trim() || `${m.test.title} ${m.q.stem} ${m.q.explanation ?? ""}`.toLowerCase().includes(q.trim().toLowerCase())));
  const groups = groupMistakes(list);
  const all = mistakes.data ?? [];
  const fixed = all.filter((m) => m.fixed).length;
  const testsCount = new Set(all.map((m) => m.test.id)).size;

  async function openInGraphite() {
    setBusy("open");
    await runSync();
    setBusy(null);
    void navigate({ to: "/graphite", search: { nb: NOTEBOOK_ID } });
  }
  async function downloadPdf() {
    if (!store) return;
    setBusy("pdf");
    try {
      await runSync();
      const pages = await store.pages(NOTEBOOK_ID);
      await exportPdf(store, "Elixir Mistake notebook", pages);
    } catch (e) {
      console.error(e);
      toast.error("Couldn't create the PDF. Please try again.");
    } finally { setBusy(null); }
  }

  return (
    <div className="min-h-screen bg-background pb-28">
      <AppHeader />
      <main className="mx-auto max-w-4xl space-y-5 px-4 py-5">
        <Link to="/tests" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary"><ChevronLeft className="h-4 w-4" /> Tests</Link>
        <header className="relative overflow-hidden rounded-3xl border border-rose-400/30 bg-gradient-to-br from-[#0b3a3c] via-[#3a1f2b] to-[#9f1239] p-5 text-white shadow-lg shadow-black/20 page-in sm:p-6">
          <span className="pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full bg-rose-400/25 blur-3xl" />
          <div className="relative flex items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20 tile-float"><BookX className="h-7 w-7 text-rose-200" /></span>
            <div className="min-w-0">
              <h1 className="font-display text-3xl leading-none sm:text-4xl">Mistake notebook</h1>
              <p className="mt-1.5 text-sm text-white/75">Every wrong answer from your tests, with solutions. Grows after each test.</p>
            </div>
          </div>
          <div className="relative mt-5 grid grid-cols-3 gap-2">
            {[{ v: all.length, l: "Mistakes" }, { v: testsCount, l: "Tests" }, { v: fixed, l: "Fixed later" }].map((s) => (
              <div key={s.l} className="rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/10">
                <p className="font-display text-2xl leading-none">{mistakes.isLoading ? "…" : s.v}</p>
                <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-white/65">{s.l}</p>
              </div>
            ))}
          </div>
          <div className="relative mt-4 flex flex-wrap gap-2">
            <Button onClick={() => void openInGraphite()} disabled={!all.length || !!busy} className="rounded-full bg-white text-[#0b3a3c] hover:bg-white/90">
              {busy === "open" ? <Loader2 className="h-4 w-4 animate-spin" /> : <PenLine className="h-4 w-4" />} Open in Graphite
            </Button>
            <Button onClick={() => void downloadPdf()} disabled={!all.length || !!busy} variant="outline" className="rounded-full border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white">
              {busy === "pdf" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />} Download PDF
            </Button>
          </div>
          <p className="relative mt-3 flex items-center gap-1.5 text-xs text-white/70">
            {sync.state === "syncing" ? <><RefreshCw className="h-3 w-3 animate-spin" /> Updating notebook{sync.total ? ` · ${sync.done}/${sync.total} new pages` : "…"}</>
              : sync.state === "ready" ? <><CheckCircle2 className="h-3 w-3" /> Notebook up to date{sync.added ? ` · ${sync.added} new` : ""}. Your handwritten notes stay on their pages.</>
              : "Write on the PDF with Graphite's pens, highlighters and tape."}
          </p>
        </header>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your mistakes" className="h-11 rounded-full pl-9" />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1 sm:pb-0">
            {[{ key: "all", label: "All" }, ...SERIES].map((s) => (
              <button key={s.key} type="button" onClick={() => setSeries(s.key)}
                className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors", series === s.key ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}>
                {s.label}
              </button>
            ))}
            <button type="button" onClick={() => setHideFixed((v) => !v)}
              className={cn("shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors", hideFixed ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted")}>
              Hide fixed
            </button>
          </div>
        </div>

        {mistakes.isLoading ? (
          <div className="space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-muted" />)}</div>
        ) : mistakes.error ? (
          <p className="text-destructive">Couldn't load your mistakes. Please try again.</p>
        ) : !all.length ? (
          <div className="rounded-3xl border border-dashed bg-card/60 p-8 text-center">
            <p className="font-display text-xl text-primary">No mistakes yet</p>
            <p className="mt-1 text-sm text-muted-foreground">Finish a test and every question you get wrong will appear here, with its solution.</p>
            <Button asChild className="mt-4 rounded-full"><Link to="/tests">Take a test</Link></Button>
          </div>
        ) : !list.length ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No mistakes match.</p>
        ) : (
          groups.map((g) => (
            <section key={g.series} className="space-y-3">
              <h2 className="text-xs font-bold uppercase tracking-[0.16em] text-muted-foreground">{seriesLabel(g.series)}</h2>
              {g.tests.map((t) => (
                <details key={t.test.id} open className="group/test overflow-hidden rounded-2xl border bg-card">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 hover:bg-muted/50">
                    <span className="min-w-0 font-display text-lg text-primary">{t.test.title}</span>
                    <span className="flex shrink-0 items-center gap-2 text-xs">
                      <span className="rounded-full bg-destructive/10 px-2 py-0.5 font-semibold text-destructive">{t.items.length}</span>
                      <ChevronDown className="h-4 w-4 transition-transform group-open/test:rotate-180" />
                    </span>
                  </summary>
                  <ol className="space-y-3 border-t p-3">
                    {t.items.map((m, i) => <MistakeCard key={m.key} m={m} delay={i} />)}
                  </ol>
                </details>
              ))}
            </section>
          ))
        )}
      </main>
      <BottomNav />
    </div>
  );
}

function MistakeCard({ m, delay }: { m: Mistake; delay: number }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="tile-rise rounded-xl border bg-background p-3 sm:p-4" style={{ animationDelay: `${Math.min(delay, 10) * 40}ms` }}>
      <div className="mb-2 flex items-center gap-2 text-xs">
        <span className="font-semibold text-muted-foreground">Q{m.q.position}</span>
        {m.fixed ? <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-semibold text-emerald-700 dark:text-emerald-300">Fixed later</span>
          : m.timesWrong > 1 && <span className="rounded-full bg-destructive/10 px-2 py-0.5 font-semibold text-destructive">Wrong {m.timesWrong}×</span>}
      </div>
      <QuestionHtml html={m.q.stem} className="text-sm font-medium leading-relaxed" />
      {m.q.question_images.map((f) => <img key={f} src={testImageUrl(f)} alt="" className="mt-2 max-h-64 rounded-lg border" loading="lazy" />)}
      <div className="mt-3 grid gap-1.5">
        {m.q.options.map((o) => (
          <div key={o.label} className={cn("flex items-start gap-2 rounded-lg border p-2 text-sm",
            o.correct ? "border-emerald-500 bg-emerald-500/10" : o.label === m.picked ? "border-destructive bg-destructive/10" : "")}>
            <span className="font-bold">{o.label}.</span><span className="flex-1">{o.text}</span>
            {o.correct && <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />}
            {!o.correct && o.label === m.picked && <XCircle className="h-4 w-4 shrink-0 text-destructive" />}
          </div>
        ))}
      </div>
      {m.q.explanation && (
        <div className="mt-3">
          <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-center justify-between rounded-lg bg-muted/60 px-3 py-2 text-sm font-semibold">
            Solution <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <div className="mt-2 space-y-3 animate-in fade-in slide-in-from-top-1">
              <ListenButton html={m.q.explanation} />
              <QuestionHtml html={m.q.explanation} className="rounded-lg bg-secondary p-3 text-sm leading-relaxed" />
              {m.q.explanation_images.map((f) => <img key={f} src={testImageUrl(f)} alt="" className="max-h-64 rounded-lg border" loading="lazy" />)}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
