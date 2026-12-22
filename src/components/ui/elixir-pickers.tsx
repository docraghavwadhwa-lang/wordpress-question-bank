// Elixir's own pickers. The app never shows the device's built-in dropdown, date or time controls.
import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronLeft, ChevronRight, CalendarDays, Clock } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/* ---------------- Select ---------------- */
export type ElixirOption<T extends string> = { value: T; label: string; hint?: string };

export function ElixirSelect<T extends string>({
  value,
  onChange,
  options,
  className,
  ariaLabel,
  placeholder = "Choose…",
}: {
  value: T;
  onChange: (v: T) => void;
  options: ElixirOption<T>[];
  className?: string;
  ariaLabel?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((o) => o.value === value);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          className={cn(
            "inline-flex h-9 items-center justify-between gap-2 rounded-full border bg-card px-3 text-sm font-medium transition hover:border-accent/60 focus-visible:border-accent focus-visible:outline-none",
            open && "border-accent ring-2 ring-accent/20",
            className,
          )}
        >
          <span className="truncate">{current?.label ?? placeholder}</span>
          <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-300", open && "rotate-180 text-accent")} />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={6}
        className="z-[80] max-h-72 w-auto min-w-[var(--radix-popover-trigger-width)] overflow-y-auto rounded-2xl border bg-popover p-1.5 shadow-xl"
      >
        <div role="listbox">
          {options.map((o, i) => (
            <button
              key={o.value}
              type="button"
              role="option"
              aria-selected={o.value === value}
              onClick={() => {
                onChange(o.value);
                setOpen(false);
              }}
              style={{ animationDelay: `${Math.min(i, 12) * 18}ms` }}
              className={cn(
                "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm transition animate-in fade-in slide-in-from-top-1 fill-mode-both",
                o.value === value ? "bg-primary font-semibold text-primary-foreground" : "hover:bg-muted",
              )}
            >
              <span>
                {o.label}
                {o.hint && <span className="block text-[11px] font-normal opacity-70">{o.hint}</span>}
              </span>
              {o.value === value && <Check className="h-4 w-4 shrink-0" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/* ---------------- Calendar ---------------- */
const pad = (n: number) => String(n).padStart(2, "0");
export const isoDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const WEEK = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];

export function ElixirCalendar({ value, onChange }: { value: string | null; onChange: (iso: string) => void }) {
  const today = isoDay(new Date());
  const start = value ? new Date(`${value}T00:00`) : new Date();
  const [month, setMonth] = useState(new Date(start.getFullYear(), start.getMonth(), 1));
  const [dir, setDir] = useState(0);
  const days = useMemo(() => {
    const first = (month.getDay() + 6) % 7;
    const n = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  }, [month]);
  const shift = (k: number) => {
    setDir(k);
    setMonth(new Date(month.getFullYear(), month.getMonth() + k, 1));
  };
  return (
    <div className="w-[17.5rem] select-none">
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted">
          <ChevronLeft className="h-4 w-4" />
        </button>
        <p className="font-display text-lg text-primary">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</p>
        <button type="button" onClick={() => shift(1)} aria-label="Next month" className="grid h-8 w-8 place-items-center rounded-full hover:bg-muted">
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        {WEEK.map((w) => (
          <span key={w} className="py-1">
            {w}
          </span>
        ))}
      </div>
      <div
        key={month.toISOString()}
        className={cn("grid grid-cols-7 gap-0.5 animate-in fade-in duration-300", dir > 0 ? "slide-in-from-right-4" : dir < 0 ? "slide-in-from-left-4" : "")}
      >
        {days.map((d, i) => {
          if (!d) return <span key={`b${i}`} />;
          const k = isoDay(d);
          const sel = k === value;
          return (
            <button
              key={k}
              type="button"
              onClick={() => onChange(k)}
              className={cn(
                "relative grid h-9 place-items-center rounded-full text-sm transition-all duration-200",
                sel ? "scale-105 bg-primary font-bold text-primary-foreground shadow-md" : "hover:bg-accent/15",
                k === today && !sel && "font-bold text-accent",
                k < today && !sel && "text-muted-foreground/60",
              )}
            >
              {d.getDate()}
              {k === today && <span className={cn("absolute bottom-1 h-1 w-1 rounded-full", sel ? "bg-primary-foreground" : "bg-accent")} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ElixirDatePicker({
  value,
  onChange,
  className,
  placeholder = "Pick a date",
}: {
  value: string | null;
  onChange: (iso: string | null) => void;
  className?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const label = value ? new Date(`${value}T00:00`).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" }) : placeholder;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium transition hover:border-accent/60",
            open && "border-accent ring-2 ring-accent/20",
            className,
          )}
        >
          <CalendarDays className="h-3.5 w-3.5 text-accent" /> {label}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="z-[80] w-auto rounded-3xl border bg-popover p-3 shadow-xl">
        <ElixirCalendar
          value={value}
          onChange={(v) => {
            onChange(v);
            setOpen(false);
          }}
        />
        {value && (
          <button type="button" onClick={() => (onChange(null), setOpen(false))} className="mt-2 w-full rounded-full py-1.5 text-xs font-semibold text-muted-foreground hover:bg-muted">
            Clear date
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}

/* ---------------- Time (wheel columns) ---------------- */
const ROW = 40;
const REPS = 7; // the list repeats so it scrolls round in a loop, like a clock
/** An endlessly looping scroll wheel, styled after a clock's time picker. */
function Wheel({ items, value, onChange, label }: { items: string[]; value: string; onChange: (v: string) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const n = items.length;
  const mid = Math.floor(REPS / 2) * n;
  const [top, setTop] = useState(0);
  const settle = useRef<number | undefined>(undefined);
  const raf = useRef(0);
  const last = useRef(value);
  const centre = (el: HTMLDivElement) => Math.round(el.scrollTop / ROW);
  // Put the current value in the middle copy on mount and when it changes from outside.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const i = items.indexOf(value);
    if (i < 0) return;
    const cur = centre(el);
    if (el.scrollTop > 0 && items[((cur % n) + n) % n] === value) return;
    el.scrollTop = (mid + i) * ROW;
    setTop(el.scrollTop);
    last.current = value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, items]);
  const onScroll = () => {
    const el = ref.current;
    if (!el) return;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => setTop(el.scrollTop));
    const idx = centre(el);
    const v = items[((idx % n) + n) % n]!;
    if (v !== last.current) {
      last.current = v;
      navigator.vibrate?.(4);
    }
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const k = centre(el);
      const val = items[((k % n) + n) % n]!;
      // Jump back to the middle copy so it never runs out (invisible: same item, same spot).
      if (k < n * 2 || k > n * (REPS - 2)) {
        el.scrollTop = (mid + (((k % n) + n) % n)) * ROW;
        setTop(el.scrollTop);
      }
      if (val !== value) onChange(val);
    }, 110);
  };
  const go = (k: number) => ref.current?.scrollTo({ top: k * ROW, behavior: "smooth" });
  const all = Array.from({ length: n * REPS }, (_, k) => items[k % n]!);
  const centreF = top / ROW;
  return (
    <div className="relative h-[200px] w-[4.5rem] select-none overflow-hidden [perspective:400px]" role="listbox" aria-label={label}>
      <div className="pointer-events-none absolute inset-x-1 top-[80px] h-10 rounded-xl bg-primary/10 ring-1 ring-primary/25" />
      <div
        ref={ref}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            go(centre(e.currentTarget) + (e.key === "ArrowDown" ? 1 : -1));
          }
        }}
        className="no-scrollbar h-full snap-y snap-mandatory overflow-y-auto overscroll-contain py-[80px] outline-none [-webkit-overflow-scrolling:touch]"
        onScroll={onScroll}
      >
        {all.map((it, k) => {
          const d = k - centreF;
          const near = Math.abs(d) < 3.2;
          return (
            <button
              key={k}
              type="button"
              tabIndex={-1}
              role="option"
              aria-selected={Math.round(centreF) === k}
              onClick={() => go(k)}
              style={near ? { transform: `rotateX(${-d * 22}deg) scale(${1 - Math.min(1, Math.abs(d)) * 0.12})`, opacity: Math.max(0.18, 1 - Math.abs(d) * 0.32) } : { opacity: 0.15 }}
              className={cn(
                "block h-10 w-full snap-center text-center font-mono text-xl tabular-nums will-change-transform",
                Math.abs(d) < 0.5 ? "font-bold text-primary" : "text-muted-foreground",
              )}
            >
              {it}
            </button>
          );
        })}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-popover to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-popover to-transparent" />
    </div>
  );
}
const HOURS = Array.from({ length: 12 }, (_, i) => pad(i + 1));
const MINS = Array.from({ length: 60 }, (_, i) => pad(i));

/** "HH:MM" 24-hour value, shown as a 12-hour wheel. */
export function ElixirTimeWheel({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [h24, m] = value.split(":").map(Number) as [number, number];
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = pad(((h24 + 11) % 12) + 1);
  const mm = pad(Math.min(59, Math.max(0, m || 0)));
  const set = (h: string, mi: string, ap: string) => {
    let n = Number(h) % 12;
    if (ap === "PM") n += 12;
    onChange(`${pad(n)}:${mi}`);
  };
  return (
    <div className="flex items-center justify-center gap-1">
      <Wheel items={HOURS} value={h12} onChange={(v) => set(v, mm, ampm)} label="Hour" />
      <span className="font-mono text-xl font-bold text-primary">:</span>
      <Wheel items={MINS} value={mm} onChange={(v) => set(h12, v, ampm)} label="Minute" />
      <div className="ml-2 flex flex-col gap-1.5">
        {["AM", "PM"].map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => set(h12, mm, a)}
            className={cn("rounded-full px-3 py-1.5 text-xs font-bold transition", a === ampm ? "bg-primary text-primary-foreground shadow" : "bg-muted text-muted-foreground")}
          >
            {a}
          </button>
        ))}
      </div>
    </div>
  );
}

export const fmtTime = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number) as [number, number];
  return `${((h + 11) % 12) + 1}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`;
};

export function ElixirTimePicker({ value, onChange, className }: { value: string | null; onChange: (v: string | null) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value ?? "09:00");
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (o) setDraft(value ?? "09:00");
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium transition hover:border-accent/60",
            open && "border-accent ring-2 ring-accent/20",
            className,
          )}
        >
          <Clock className="h-3.5 w-3.5 text-accent" /> {value ? fmtTime(value) : "Set time"}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" sideOffset={6} className="z-[80] w-auto rounded-3xl border bg-popover p-3 shadow-xl">
        <ElixirTimeWheel value={draft} onChange={setDraft} />
        <div className="mt-3 flex gap-2">
          {value && (
            <button type="button" onClick={() => (onChange(null), setOpen(false))} className="flex-1 rounded-full py-2 text-xs font-semibold text-muted-foreground hover:bg-muted">
              Remove
            </button>
          )}
          <button type="button" onClick={() => (onChange(draft), setOpen(false))} className="flex-1 rounded-full bg-primary py-2 text-xs font-bold text-primary-foreground">
            Set {fmtTime(draft)}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
