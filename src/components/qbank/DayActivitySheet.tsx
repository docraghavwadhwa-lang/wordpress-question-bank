// Learning-timeline day view: tap a date to see what was studied, hour by hour.
import { useQuery } from "@tanstack/react-query";
import { BookOpenCheck, Clock, FlaskConical, Timer, Trophy, Zap } from "lucide-react";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { fetchDayActivity, type DayActivity } from "@/lib/profile";
import { formatFocusDuration } from "@/lib/apothecary";
import { subjectLabel } from "@/lib/subjects";
import { cn } from "@/lib/utils";

type Item = { at: Date; end?: Date | undefined; kind: "questions" | "focus" | "test" | "blitz"; title: string; detail: string; tone: string };

const time = (d: Date) => d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
const dur = (s: number) => (s >= 60 ? formatFocusDuration(s) : `${s}s`);

function items(a: DayActivity): Item[] {
  const out: Item[] = [];
  for (const q of a.questions) {
    const pct = q.questions ? Math.round((100 * q.correct) / q.questions) : 0;
    out.push({
      at: new Date(q.first_at),
      end: new Date(q.last_at),
      kind: "questions",
      title: `${subjectLabel(q.subject)}${q.chapter ? ` · ${q.chapter}` : ""}`,
      detail: `${q.questions} question${q.questions === 1 ? "" : "s"} · ${pct}% correct · ${dur(q.seconds)}`,
      tone: pct >= 70 ? "bg-success" : "bg-accent",
    });
  }
  for (const s of a.sessions) {
    out.push({
      at: new Date(s.started_at),
      end: s.ended_at ? new Date(s.ended_at) : undefined,
      kind: "focus",
      title: `Apothecary focus${s.subject ? ` · ${s.subject}` : ""}`,
      detail: `${dur(s.seconds ?? 0)}${s.deep ? " · deep focus" : ""}${s.status === "completed" ? " · vial sealed" : s.status ? ` · ${s.status}` : ""}`,
      tone: "bg-[#5fcfcb]",
    });
  }
  for (const t of a.tests) {
    out.push({ at: new Date(t.at), kind: "test", title: t.title, detail: `Score ${t.score ?? 0} · ${t.correct ?? 0} right, ${t.wrong ?? 0} wrong${t.seconds ? ` · ${dur(t.seconds)}` : ""}`, tone: "bg-primary" });
  }
  for (const b of a.blitz) {
    out.push({ at: new Date(b.at), kind: "blitz", title: "Beat the Clock", detail: `Score ${b.score} in ${dur(b.seconds)}`, tone: "bg-amber-500" });
  }
  return out.sort((x, y) => x.at.getTime() - y.at.getTime());
}

const ICON = { questions: BookOpenCheck, focus: FlaskConical, test: Trophy, blitz: Zap } as const;

function partOfDay(h: number) {
  return h < 5 ? "Late night" : h < 12 ? "Morning" : h < 17 ? "Afternoon" : h < 21 ? "Evening" : "Night";
}

export function DayActivitySheet({ day, onClose }: { day: Date | null; onClose: () => void }) {
  const q = useQuery({ queryKey: ["day-activity", day?.toDateString()], queryFn: () => fetchDayActivity(day!), enabled: !!day });
  const list = q.data ? items(q.data) : [];
  const totalQ = q.data?.questions.reduce((n, r) => n + r.questions, 0) ?? 0;
  const focus = q.data?.sessions.reduce((n, r) => n + (r.seconds ?? 0), 0) ?? 0;
  const hours = Array.from({ length: 24 }, (_, h) => list.filter((i) => i.at.getHours() === h).length);
  const maxH = Math.max(1, ...hours);
  let lastPart = "";

  return (
    <Sheet open={!!day} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader className="text-left">
          <SheetTitle className="font-display text-2xl text-primary">
            {day?.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}
          </SheetTitle>
          <SheetDescription>What you studied, and when.</SheetDescription>
        </SheetHeader>

        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            { icon: BookOpenCheck, v: totalQ, l: "questions" },
            { icon: Timer, v: focus ? formatFocusDuration(focus) : "0m", l: "focus" },
            { icon: Clock, v: list.length, l: "sessions" },
          ].map((s, i) => (
            <div key={s.l} className="rounded-2xl border bg-secondary/40 p-3 text-center animate-in fade-in zoom-in-95 fill-mode-both duration-500" style={{ animationDelay: `${i * 70}ms` }}>
              <s.icon className="mx-auto h-4 w-4 text-accent" />
              <div className="mt-1 font-display text-xl text-primary tabular-nums">{s.v}</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">{s.l}</div>
            </div>
          ))}
        </div>

        {list.length > 0 && (
          <div className="mt-5" aria-label="Activity by hour">
            <div className="flex h-14 items-end gap-[3px]">
              {hours.map((n, h) => (
                <span
                  key={h}
                  title={`${h}:00 — ${n} ${n === 1 ? "activity" : "activities"}`}
                  className={cn("flex-1 origin-bottom rounded-t-sm animate-[bar-rise_0.6s_cubic-bezier(.2,.8,.2,1)_both]", n ? "bg-accent" : "bg-secondary")}
                  style={{ height: `${n ? 20 + (80 * n) / maxH : 8}%`, animationDelay: `${h * 18}ms` }}
                />
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-muted-foreground"><span>12 am</span><span>6 am</span><span>12 pm</span><span>6 pm</span><span>11 pm</span></div>
          </div>
        )}

        {q.isLoading && <div className="mt-6 space-y-3">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-secondary" />)}</div>}
        {q.isError && <p className="mt-6 text-sm text-destructive">Couldn't load this day. Check your connection and try again.</p>}
        {q.data && !list.length && <p className="mt-6 rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing studied on this day.</p>}

        <ol className="mt-5 space-y-0">
          {list.map((it, n) => {
            const Icon = ICON[it.kind];
            const part = partOfDay(it.at.getHours());
            const header = part !== lastPart;
            lastPart = part;
            return (
              <li key={n} className="animate-in fade-in slide-in-from-right-3 fill-mode-both duration-500" style={{ animationDelay: `${120 + n * 50}ms` }}>
                {header && <p className="mb-2 mt-3 text-[11px] font-bold uppercase tracking-wider text-accent">{part}</p>}
                <div className="relative border-l-2 border-border pb-4 pl-5">
                  <span className={cn("absolute -left-[9px] top-1 grid h-4 w-4 place-items-center rounded-full ring-4 ring-background", it.tone)} />
                  <div className="flex items-center gap-2 text-xs font-semibold tabular-nums text-muted-foreground">
                    {time(it.at)}
                    {it.end && it.end.getTime() - it.at.getTime() > 60_000 && <span>– {time(it.end)}</span>}
                  </div>
                  <div className="mt-0.5 flex items-start gap-2">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">{it.title}</p>
                      <p className="text-xs text-muted-foreground">{it.detail}</p>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </SheetContent>
    </Sheet>
  );
}
