import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { AlarmClock, ChevronLeft, Plus, Trash2, Volume2 } from "lucide-react";
import { AppHeader } from "@/components/qbank/AppHeader";
import { BottomNav } from "@/components/qbank/BottomNav";
import { ElixirTimeWheel, fmtTime } from "@/components/ui/elixir-pickers";
import { ALARM_SOUNDS, askNotificationPermission, cleanLabel, loadAlarms, loadSnoozes, nextRing, previewSound, saveAlarms, saveSnoozes, stopRinging, unlockAlarmAudio, untilText, type Alarm, type AlarmSound, type Snooze } from "@/lib/alarms";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/alarms")({
  head: () => ({ meta: [{ title: "Alarm clock · Elixir" }] }),
  component: AlarmsPage,
});

const DAYS = ["S", "M", "T", "W", "T", "F", "S"];

function Clock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const i = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(i);
  }, []);
  const s = now.getSeconds(), m = now.getMinutes(), h = now.getHours() % 12;
  const hand = (deg: number, len: number, w: number, c: string) => (
    <line x1="60" y1="60" x2={60 + len * Math.sin((deg * Math.PI) / 180)} y2={60 - len * Math.cos((deg * Math.PI) / 180)} stroke={c} strokeWidth={w} strokeLinecap="round" />
  );
  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0 drop-shadow-xl">
        <circle cx="60" cy="60" r="56" fill="#072a2b" stroke="#5fcfcb" strokeOpacity=".5" strokeWidth="2" />
        {Array.from({ length: 12 }, (_, i) => (
          <circle key={i} cx={60 + 47 * Math.sin((i * Math.PI) / 6)} cy={60 - 47 * Math.cos((i * Math.PI) / 6)} r={i % 3 ? 1.4 : 2.6} fill="#5fcfcb" />
        ))}
        {hand(h * 30 + m / 2, 28, 4.5, "#f3fbfb")}
        {hand(m * 6 + s / 10, 40, 3, "#f3fbfb")}
        <g style={{ transform: `rotate(${s * 6}deg)`, transformOrigin: "60px 60px", transition: s === 0 ? "none" : "transform .3s cubic-bezier(.4,2.3,.6,1)" }}>
          <line x1="60" y1="68" x2="60" y2="14" stroke="#5fcfcb" strokeWidth="1.5" strokeLinecap="round" />
        </g>
        <circle cx="60" cy="60" r="3.5" fill="#5fcfcb" />
      </svg>
      <div>
        <p className="font-mono text-4xl font-bold tabular-nums text-[#f3fbfb] sm:text-5xl">
          {now.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}
        </p>
        <p className="mt-1 text-sm text-[#bfe9e7]">{now.toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" })}</p>
      </div>
    </div>
  );
}

function AlarmsPage() {
  const [alarms, setAlarms] = useState<Alarm[]>([]);
  const [adding, setAdding] = useState(false);
  const [hearing, setHearing] = useState<AlarmSound | null>(null);
  useEffect(() => () => stopRinging(), []);
  const [draft, setDraft] = useState<Alarm>({ id: "", time: "06:00", label: "", days: [], enabled: true, sound: "chime" });
  const [snoozes, setSnoozes] = useState<Snooze[]>([]);
  useEffect(() => {
    const load = () => { setAlarms(loadAlarms()); setSnoozes(loadSnoozes()); };
    load();
    window.addEventListener("elixir-alarms", load);
    const i = window.setInterval(load, 30_000);
    return () => {
      window.removeEventListener("elixir-alarms", load);
      window.clearInterval(i);
    };
  }, []);
  const save = (l: Alarm[]) => {
    setAlarms(l);
    saveAlarms(l);
  };
  const next = alarms.map((a) => nextRing(a)).filter(Boolean).sort((a, b) => a!.getTime() - b!.getTime())[0];

  return (
    <div className="min-h-screen bg-background pb-28">
      <AppHeader />
      <main className="mx-auto max-w-3xl px-4 py-5">
        <Link to="/todo" className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ChevronLeft className="h-4 w-4" /> To-do
        </Link>
        <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-[#0e4c4e] via-[#0a3a3c] to-[#072a2b] p-6 shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-500">
          <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-[#5fcfcb]/15 blur-3xl" />
          <Clock />
          <p className="relative mt-4 rounded-full bg-white/10 px-4 py-2 text-sm text-[#d7f3f2]">
            {next ? <>Next alarm <b>{untilText(next)}</b> · {next.toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" })}</> : "No alarms set"}
          </p>
        </section>

        <div className="mt-6 flex items-center justify-between">
          <h2 className="font-display text-2xl text-primary">Alarms</h2>
          <button
            type="button"
            onClick={() => {
              setDraft({ id: "", time: "06:00", label: "", days: [], enabled: true, sound: "chime" });
              setAdding((v) => !v);
              unlockAlarmAudio();
              void askNotificationPermission();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow transition hover:scale-[1.03]"
          >
            <Plus className={cn("h-4 w-4 transition-transform", adding && "rotate-45")} /> {adding ? "Close" : "New alarm"}
          </button>
        </div>

        {adding && (
          <div className="mt-3 rounded-3xl border bg-card p-5 shadow-sm animate-in fade-in zoom-in-95 duration-300">
            <ElixirTimeWheel value={draft.time} onChange={(time) => setDraft({ ...draft, time })} />
            <input
              value={draft.label}
              onChange={(e) => setDraft({ ...draft, label: e.target.value })}
              placeholder="Label (e.g. Morning revision)"
              className="mt-4 w-full rounded-full border bg-background px-4 py-2.5 text-sm outline-none focus:border-accent"
            />
            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex gap-1.5">
                {DAYS.map((d, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setDraft({ ...draft, days: draft.days.includes(i) ? draft.days.filter((x) => x !== i) : [...draft.days, i] })}
                    className={cn("grid h-8 w-8 place-items-center rounded-full text-xs font-bold transition", draft.days.includes(i) ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}
                  >
                    {d}
                  </button>
                ))}
              </div>
            </div>
            <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Sound · tap to hear it</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {ALARM_SOUNDS.map((o) => {
                const on = draft.sound === o.value;
                const live = hearing === o.value;
                return (
                  <button
                    key={o.value}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setDraft({ ...draft, sound: o.value });
                      setHearing(o.value);
                      previewSound(o.value, () => setHearing((h) => (h === o.value ? null : h)));
                    }}
                    className={cn(
                      "flex items-center gap-2.5 rounded-2xl border px-3 py-2.5 text-left text-sm font-semibold transition-all active:scale-[0.97]",
                      on ? "border-accent bg-accent/10 text-primary shadow-sm ring-1 ring-accent/40" : "bg-background text-muted-foreground hover:border-accent/50",
                    )}
                  >
                    <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-full transition-colors", on ? "bg-accent text-accent-foreground" : "bg-muted")}>
                      {live ? <span className="listen-bars" aria-hidden><i /><i /><i /><i /></span> : <Volume2 className="h-4 w-4" />}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{o.label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => {
                save([...alarms, { ...draft, id: crypto.randomUUID() }]);
                setAdding(false);
              }}
              className="mt-4 w-full rounded-full bg-primary py-3 text-sm font-bold text-primary-foreground"
            >
              Save alarm for {fmtTime(draft.time)}
            </button>
          </div>
        )}

        {snoozes.length > 0 && (
          <ul className="mt-3 space-y-2">
            {snoozes.map((z) => (
              <li key={z.id} className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-accent/10 px-4 py-2.5 text-sm animate-in fade-in">
                <AlarmClock className="h-4 w-4 text-accent motion-safe:animate-[wiggle_1s_ease-in-out_infinite]" />
                <span className="min-w-0 flex-1 truncate"><b>{z.title || "Alarm"}</b> rings again at {new Date(z.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</span>
                <button type="button" onClick={() => saveSnoozes(snoozes.filter((x) => x.id !== z.id))} className="text-xs font-semibold text-muted-foreground hover:text-foreground">Cancel</button>
              </li>
            ))}
          </ul>
        )}
        <ul className="mt-3 space-y-2.5">
          {alarms
            .slice()
            .sort((a, b) => a.time.localeCompare(b.time))
            .map((a, i) => {
              const n = nextRing(a);
              return (
                <li
                  key={a.id}
                  style={{ animationDelay: `${i * 50}ms` }}
                  className={cn("flex items-center gap-4 rounded-3xl border bg-card p-4 transition animate-in fade-in slide-in-from-bottom-2 fill-mode-both", !a.enabled && "opacity-60")}
                >
                  <AlarmClock className={cn("h-6 w-6 shrink-0", a.enabled ? "text-accent" : "text-muted-foreground")} />
                  <div className="min-w-0 flex-1">
                    <p className="font-mono text-2xl font-bold tabular-nums">{fmtTime(a.time)}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {cleanLabel(a.label) || "Alarm"} · {a.days.length ? (a.days.length === 7 ? "Every day" : a.days.sort().map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")) : "Once"}
                      {n && ` · ${untilText(n)}`}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={a.enabled}
                    onClick={() => save(alarms.map((x) => (x.id === a.id ? { ...x, enabled: !x.enabled, lastRang: undefined } : x)))}
                    className={cn("relative h-7 w-12 shrink-0 rounded-full transition-colors", a.enabled ? "bg-primary" : "bg-muted")}
                  >
                    <span className={cn("absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all duration-300", a.enabled ? "left-6" : "left-1")} />
                  </button>
                  <button type="button" onClick={() => save(alarms.filter((x) => x.id !== a.id))} aria-label="Delete alarm" className="rounded-full p-2 text-muted-foreground hover:bg-muted hover:text-rose-500">
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              );
            })}
        </ul>
        {!alarms.length && !adding && <p className="mt-6 text-center text-sm text-muted-foreground">Set an alarm to start your study day on time.</p>}
        <p className="mt-6 text-center text-xs text-muted-foreground">Alarms ring while Elixir is open on this device.</p>
      </main>
      <BottomNav />
    </div>
  );
}
