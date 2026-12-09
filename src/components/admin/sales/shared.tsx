import { useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { MessageCircle, Phone } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Lead, SalesRole, TeamMember, Tier } from "@/lib/sales/types";
import {
  computePriority,
  queueFor,
  sortLeads,
  TIER_LABEL,
  type Priority,
} from "@/lib/sales/scoring";
import type { QueueKey, SalesConfig } from "@/lib/sales/config";
import { DEFAULT_CONFIG } from "@/lib/sales/config";
import { useSalesBase } from "@/lib/sales/api";
import { telLink, whatsappLink } from "@/lib/sales/templates";
import { useAuth } from "@/hooks/use-auth";
import { matchesGlobalFilters, useGlobalFilters } from "@/lib/sales/global-filters";
import { useFavorites } from "@/lib/sales/favorites";

export interface Scored {
  lead: Lead;
  p: Priority;
  queue: QueueKey | null;
}

export function useSales() {
  const base = useSalesBase();
  const cfg: SalesConfig = base.config.data ?? DEFAULT_CONFIG;
  const filters = useGlobalFilters();
  const favorites = useFavorites();
  const allScored = useMemo<Scored[]>(() => {
    const now = Date.now();
    return (base.leads.data ?? [])
      .map((lead) => {
        const p = computePriority(lead, cfg, now);
        return { lead, p, queue: queueFor(lead, p, now) };
      })
      .sort((a, b) => sortLeads(a, b, now));
  }, [base.leads.data, cfg]);
  // Every Sales page works from `scored`, so the shared filters apply everywhere at once.
  const scored = useMemo(() => {
    const now = Date.now();
    return allScored.filter((s) => matchesGlobalFilters(s.lead, filters, favorites.ids, now));
  }, [allScored, filters, favorites.ids]);
  return { ...base, cfg, scored, allScored, filters, favorites };
}

export function useTeamName(team: TeamMember[] | undefined) {
  return (id: string | null | undefined) =>
    id ? (team?.find((t) => t.user_id === id)?.name ?? "Teammate") : "Unassigned";
}

export function useMe(team: TeamMember[] | undefined) {
  const { user } = useAuth();
  const me = team?.find((t) => t.user_id === user?.id);
  return {
    id: user?.id ?? null,
    name: me?.name ?? user?.email?.split("@")[0] ?? "Elixir team",
    target: me?.daily_call_target ?? 40,
  };
}

export function useSalesAction() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  return {
    busy,
    run: async <T,>(fn: () => Promise<T>, message?: string): Promise<T | undefined> => {
      setBusy(true);
      try {
        const out = await fn();
        if (message) toast.success(message);
        await qc.invalidateQueries({
          predicate: (q) => q.queryKey[0] === "sales" || q.queryKey[0] === "admin",
        });
        return out;
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "Couldn't save this change");
        return undefined;
      } finally {
        setBusy(false);
      }
    },
  };
}

const TIER_CLASS: Record<Tier, string> = {
  P0: "bg-rose-100 text-rose-800 ring-rose-300",
  P1: "bg-orange-100 text-orange-800 ring-orange-300",
  P2: "bg-amber-100 text-amber-900 ring-amber-300",
  P3: "bg-slate-100 text-slate-700 ring-slate-300",
  Hold: "bg-sky-100 text-sky-900 ring-sky-300",
};
export function TierBadge({ p, long = false }: { p: Priority; long?: boolean }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold ring-1",
        TIER_CLASS[p.tier],
      )}
      title={p.reasons.map((r) => r.label).join(" · ")}
    >
      {long ? TIER_LABEL[p.tier] : p.tier}
      {p.tier !== "Hold" && <span className="font-mono font-medium opacity-70">{p.score}</span>}
    </span>
  );
}

export function WhyPanel({ p }: { p: Priority }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3 text-sm">
      <div className="mb-2 flex items-center justify-between">
        <p className="font-semibold">Why this priority</p>
        <TierBadge p={p} long />
      </div>
      {p.hold && <p className="mb-1 text-sky-800">On hold: {p.hold}</p>}
      {p.hardRule && (
        <p className="mb-1 font-medium text-rose-700">
          {p.hardRule}
          {p.slaMinutes
            ? ` · call within ${p.slaMinutes >= 60 ? `${p.slaMinutes / 60}h` : `${p.slaMinutes} min`}`
            : ""}
        </p>
      )}
      <ul className="space-y-0.5">
        {p.reasons
          .filter((r) => !r.rule)
          .map((r, i) => (
            <li key={i} className="flex justify-between gap-3 text-xs">
              <span>{r.label}</span>
              {r.points !== undefined && (
                <span
                  className={cn("font-mono", r.points < 0 ? "text-rose-700" : "text-emerald-700")}
                >
                  {r.points > 0 ? "+" : ""}
                  {r.points}
                </span>
              )}
            </li>
          ))}
      </ul>
    </div>
  );
}

export function ContactButtons({
  lead,
  text,
  onContact,
  compact = false,
}: {
  lead: Lead;
  text: string;
  onContact?: (channel: "call" | "whatsapp") => void;
  compact?: boolean;
}) {
  const tel = telLink(lead);
  const wa = whatsappLink(lead, text);
  const blocked = !!lead.lead?.do_not_contact;
  const cls =
    "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors";
  if (blocked)
    return (
      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-600">
        Do not contact
      </span>
    );
  return (
    <div className="flex gap-1.5">
      {tel ? (
        <a
          href={tel}
          onClick={() => onContact?.("call")}
          className={cn(cls, "bg-primary text-primary-foreground hover:bg-primary/90")}
        >
          <Phone className="h-3.5 w-3.5" />
          {!compact && "Call"}
        </a>
      ) : (
        <span className={cn(cls, "bg-muted text-muted-foreground")}>No phone</span>
      )}
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noreferrer"
          onClick={() => onContact?.("whatsapp")}
          className={cn(cls, "bg-emerald-600 text-white hover:bg-emerald-700")}
        >
          <MessageCircle className="h-3.5 w-3.5" />
          {!compact && "WhatsApp"}
        </a>
      )}
    </div>
  );
}

export function Kpi({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint?: string | undefined;
  tone?: "hot" | "good" | "warn" | undefined;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-card p-4",
        tone === "hot" && "border-rose-200 bg-rose-50/60",
        tone === "warn" && "border-amber-200 bg-amber-50/60",
        tone === "good" && "border-emerald-200 bg-emerald-50/60",
      )}
    >
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function Section({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("rounded-xl border bg-card", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <h3 className="text-sm font-semibold">{title}</h3>
        {action}
      </div>
      <div className="p-4">{children}</div>
    </section>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;
}

export function Loading({
  q,
  children,
}: {
  q: { isPending: boolean; error: unknown };
  children: ReactNode;
}) {
  if (q.isPending) return <p className="p-6 text-sm text-muted-foreground">Loading sales data…</p>;
  if (q.error)
    return (
      <p role="alert" className="p-6 text-sm text-destructive">
        {q.error instanceof Error ? q.error.message : "Couldn't load sales data."}
      </p>
    );
  return <>{children}</>;
}

export const Select = ({
  value,
  onChange,
  children,
  className,
  label,
}: {
  value: string;
  onChange: (v: string) => void;
  children: ReactNode;
  className?: string;
  label?: string;
}) => (
  <select
    aria-label={label}
    value={value}
    onChange={(e) => onChange(e.target.value)}
    className={cn("h-9 rounded-md border bg-background px-2 text-sm", className)}
  >
    {children}
  </select>
);

export const rupee = (paise: number | null | undefined) =>
  paise == null ? "—" : `₹${Math.round(paise / 100).toLocaleString("en-IN")}`;
export const ago = (iso: string | null | undefined) => {
  if (!iso) return "—";
  const m = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  if (Math.abs(m) < 60) return m >= 0 ? `${m}m ago` : `in ${-m}m`;
  const h = Math.round(m / 60);
  if (Math.abs(h) < 48) return h >= 0 ? `${h}h ago` : `in ${-h}h`;
  const d = Math.round(h / 24);
  return d >= 0 ? `${d}d ago` : `in ${-d}d`;
};
export const when = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";
export const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
export const fromLocalInput = (v: string) => new Date(v).toISOString();
export const canWrite = (role: SalesRole | null) => role === "admin" || role === "caller";
