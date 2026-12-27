import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Flag, Quote, Sparkles, Stethoscope, Zap } from "lucide-react";
import { ReportQuestionDialog } from "./ReportQuestionDialog";
import { fetchQuestionOfDay, quoteForDay, todayKey, type QotdKind } from "@/lib/daily";
import { cn } from "@/lib/utils";
import { QuestionHtml } from "./QuestionHtml";
import { ListenButton } from "./ListenButton";

const LETTERS = "ABCDE";

/** Question of the day — answered locally only; never recorded as an attempt. */
export function QuestionOfTheDay() {
  const key = todayKey();
  const [kind, setKind] = useState<QotdKind>(() => {
    if (typeof localStorage === "undefined") return "vignette";
    return localStorage.getItem("qb_qotd_kind") === "oneliner" ? "oneliner" : "vignette";
  });
  const q = useQuery({
    queryKey: ["qotd", key, kind],
    queryFn: () => fetchQuestionOfDay(key, kind),
    staleTime: Infinity,
    placeholderData: (prev) => prev,
  });
  const [chosen, setChosen] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const store = `qb_qotd_${key}_${kind}`;
  function chooseKind(k: QotdKind) {
    setKind(k);
    try {
      localStorage.setItem("qb_qotd_kind", k);
    } catch {
      /* ignore */
    }
  }
  useEffect(() => setChosen(localStorage.getItem(store)), [store]);

  function pick(L: string) {
    if (chosen) return;
    setChosen(L);
    localStorage.setItem(store, L);
  }

  if (q.isLoading && !q.data) return <div className="h-48 animate-pulse rounded-2xl border bg-card" />;
  if (!q.data) return null;
  const d = q.data;
  const done = !!chosen;
  const subject = d.subject === "Obstetrics & Gyenacology" ? "Obstetrics & Gynaecology" : d.subject;

  return (
    <section className="qotd-card relative overflow-hidden rounded-2xl border bg-card p-6 animate-in fade-in slide-in-from-bottom-3 duration-500 sm:p-8">
      <span aria-hidden className="qotd-border" />
      <span aria-hidden className="qotd-glow pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-accent/15 blur-3xl" />
      <span aria-hidden className="qotd-glow qotd-glow-2 pointer-events-none absolute -bottom-20 -left-16 h-44 w-44 rounded-full bg-primary/10 blur-3xl" />
      <span aria-hidden className="qotd-dots pointer-events-none absolute inset-0">
        <i /><i /><i /><i /><i />
      </span>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="relative flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          <Sparkles className="qotd-spark h-4 w-4" /> <span className="qotd-kicker">Question of the day</span>
        </p>
        <span className="rounded-full bg-secondary px-3 py-1 text-xs font-medium text-primary animate-in fade-in zoom-in-90 duration-500">
          {subject}
        </span>
      </div>
      <div
        role="tablist"
        aria-label="Question style"
        className="relative mt-4 inline-grid grid-cols-2 rounded-full border bg-secondary/70 p-1 text-xs font-semibold"
      >
        <span
          aria-hidden
          className={cn(
            "absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-primary shadow-md transition-transform duration-300 ease-out",
            kind === "oneliner" && "translate-x-full",
          )}
        />
        {(
          [
            ["vignette", "Clinical vignette", Stethoscope],
            ["oneliner", "Single liner", Zap],
          ] as const
        ).map(([k, label, Icon]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={kind === k}
            onClick={() => chooseKind(k)}
            className={cn(
              "relative z-10 flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 transition-colors duration-300",
              kind === k ? "text-primary-foreground" : "text-primary hover:text-accent",
            )}
          >
            <Icon className={cn("h-3.5 w-3.5 transition-transform duration-500", kind === k && "scale-110")} />
            {label}
          </button>
        ))}
      </div>
      <QuestionHtml
        key={`${kind}-${d.id}`}
        html={d.stem}
        className="relative mt-4 text-lg leading-relaxed animate-in fade-in slide-in-from-left-2 fill-mode-both duration-500 [animation-delay:120ms]"
      />
      <div key={`opts-${kind}-${d.id}`} className={cn("mt-5 grid gap-2.5 sm:grid-cols-2", q.isFetching && "opacity-60 transition-opacity")}>
        {d.options.map((o, k) => {
          const L = LETTERS[k] ?? String(k);
          const right = done && d.answer === L;
          const wrong = done && chosen === L && d.answer !== L;
          return (
            <div
              key={L}
              role="button"
              tabIndex={done ? -1 : 0}
              aria-disabled={done}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  pick(L);
                }
              }}
              onClick={() => pick(L)}
              style={{ animationDelay: `${200 + k * 70}ms` }}
              className={cn(
                "qotd-opt relative flex items-start gap-3 overflow-hidden rounded-xl border bg-card/80 px-4 py-3 text-left text-sm leading-snug transition-all duration-300 animate-in fade-in slide-in-from-bottom-2 fill-mode-both",
                !done && "cursor-pointer hover:-translate-y-0.5 hover:border-accent hover:bg-secondary hover:shadow-md active:scale-[0.98]",
                right && "qotd-right border-success bg-success-soft",
                wrong && "qotd-wrong border-destructive bg-danger-soft",
                done && !right && !wrong && "opacity-60",
              )}
            >
              <span
                className={cn(
                  "grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors duration-300",
                  right
                    ? "bg-success text-white"
                    : wrong
                      ? "bg-destructive text-white"
                      : "bg-secondary text-primary",
                )}
              >
                {L}
              </span>
              <QuestionHtml html={o} className="min-w-0 flex-1 break-words" />
            </div>
          );
        })}
      </div>
      {done && d.explanation && (
        <details className="qotd-explain mt-4 rounded-xl bg-secondary p-4 text-sm animate-in fade-in slide-in-from-top-2 duration-500">
          <summary className="cursor-pointer font-medium text-primary">See explanation</summary>
          <div className="mt-3 animate-in fade-in duration-300">
            <ListenButton html={d.explanation} />
            <QuestionHtml html={d.explanation} className="mt-3 leading-relaxed" />
          </div>
        </details>
      )}
      <div className="mt-4 flex justify-end border-t border-border/40 pt-3">
        <button
          type="button"
          onClick={() => setReportOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          title="Report an issue with this question"
        >
          <Flag className="h-3.5 w-3.5" /> Report question
        </button>
      </div>
      <ReportQuestionDialog
        questionId={d.id}
        isOpen={reportOpen}
        onClose={() => setReportOpen(false)}
      />
    </section>
  );
}

export function QuoteOfTheDay() {
  const quote = quoteForDay(todayKey());
  return (
    <section className="relative mt-10 border-l-2 border-primary bg-secondary/60 px-6 py-7 text-primary sm:px-10">
      <Quote className="h-6 w-6 text-gold" strokeWidth={1.5} />
      <blockquote className="mt-3 max-w-3xl font-display text-2xl italic leading-snug sm:text-3xl">
        “{quote}”
      </blockquote>
      <div className="mt-4 h-px w-12 bg-primary/30" />
    </section>
  );
}
