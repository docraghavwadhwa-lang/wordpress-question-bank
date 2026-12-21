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
function Wheel({ items, value, onChange }: { items: string[]; value: string; onChange: (v: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const i = items.indexOf(value);
    ref.current?.scrollTo({ top: i * 36, behavior: "smooth" });
  }, [value, items]);
  return (
    <div className="relative h-[180px] w-16 overflow-hidden">
      <div className="pointer-events-none absolute inset-x-1 top-[72px] h-9 rounded-xl bg-primary/10 ring-1 ring-primary/20" />
      <div
        ref={ref}
        className="no-scrollbar h-full snap-y snap-mandatory overflow-y-auto py-[72px]"
        onScroll={(e) => {
          const el = e.currentTarget;
          window.clearTimeout((el as unknown as { _t?: number })._t);
          (el as unknown as { _t?: number })._t = window.setTimeout(() => {
            const v = items[Math.round(el.scrollTop / 36)];
            if (v && v !== value) onChange(v);
          }, 120);
        }}
      >
        {items.map((it) => (
          <button
            key={it}
            type="button"
            onClick={() => onChange(it)}
            className={cn("block h-9 w-full snap-center text-center font-mono text-lg transition", it === value ? "font-bold text-primary" : "text-muted-foreground/60")}
          >
            {it}
          </button>
        ))}
      </div>
      <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-popover to-transparent" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-popover to-transparent" />
    </div>
  );
}
const HOURS = Array.from({ length: 12 }, (_, i) => pad(i + 1));
const MINS = Array.from({ length: 12 }, (_, i) => pad(i * 5));

/** "HH:MM" 24-hour value, shown as a 12-hour wheel. */
export function ElixirTimeWheel({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [h24, m] = value.split(":").map(Number) as [number, number];
  const ampm = h24 >= 12 ? "PM" : "AM";
  const h12 = pad(((h24 + 11) % 12) + 1);
  const mm = pad(Math.round((m || 0) / 5) * 5 === 60 ? 55 : Math.round((m || 0) / 5) * 5);
  const set = (h: string, mi: string, ap: string) => {
    let n = Number(h) % 12;
    if (ap === "PM") n += 12;
    onChange(`${pad(n)}:${mi}`);
  };
  return (
    <div className="flex items-center justify-center gap-1">
      <Wheel items={HOURS} value={h12} onChange={(v) => set(v, mm, ampm)} />
      <span className="font-mono text-xl font-bold text-primary">:</span>
      <Wheel items={MINS} value={mm} onChange={(v) => set(h12, v, ampm)} />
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
