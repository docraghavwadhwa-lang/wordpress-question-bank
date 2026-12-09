import { useSyncExternalStore } from "react";
import type { Lead } from "./types";
import { trialState, yearShort } from "./scoring";

/** Filters shared by every Sales desk page, so a salesperson sees only the students they chose. */
export interface GlobalFilters {
  college: string;
  year: string;
  status: "" | StatusKey;
  state: string;
  exam: string;
  favorites: boolean;
}
export type StatusKey = "on_trial" | "trial_ended" | "trial_requested" | "paying" | "paid_before" | "never_paid";

export const STATUS_LABEL: Record<StatusKey, string> = {
  on_trial: "On trial",
  trial_ended: "Trial ended, not paid",
  trial_requested: "Trial requested",
  paying: "Paying now",
  paid_before: "Paid before, expired",
  never_paid: "Never paid",
};

export const EMPTY_FILTERS: GlobalFilters = { college: "", year: "", status: "", state: "", exam: "", favorites: false };
const KEY = "elixir-sales-filters";

let current: GlobalFilters = EMPTY_FILTERS;
try {
  const raw = typeof sessionStorage !== "undefined" ? sessionStorage.getItem(KEY) : null;
  if (raw) current = { ...EMPTY_FILTERS, ...(JSON.parse(raw) as Partial<GlobalFilters>) };
} catch { /* storage unavailable */ }
const listeners = new Set<() => void>();

export function setGlobalFilters(next: Partial<GlobalFilters> | null) {
  current = next ? { ...current, ...next } : EMPTY_FILTERS;
  try { sessionStorage.setItem(KEY, JSON.stringify(current)); } catch { /* ignore */ }
  listeners.forEach((l) => l());
}

export function useGlobalFilters(): GlobalFilters {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => current,
    () => EMPTY_FILTERS,
  );
}

export const activeFilterCount = (f: GlobalFilters) =>
  [f.college, f.year, f.status, f.state, f.exam].filter(Boolean).length + (f.favorites ? 1 : 0);

const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

export function statusMatches(lead: Lead, status: StatusKey, now = Date.now()): boolean {
  const t = trialState(lead, now);
  switch (status) {
    case "on_trial": return !!t?.active && !lead.paid.active;
    case "trial_ended": return !!t?.expired && !lead.paid.active;
    case "trial_requested": return lead.trial_request?.status === "pending";
    case "paying": return lead.paid.active;
    case "paid_before": return lead.paid.ever_paid && !lead.paid.active;
    case "never_paid": return !lead.paid.ever_paid && !lead.paid.active;
  }
}

export function matchesGlobalFilters(lead: Lead, f: GlobalFilters, favorites: Set<string>, now = Date.now()): boolean {
  if (f.favorites && !favorites.has(lead.id)) return false;
  if (f.college && !norm(lead.college).includes(norm(f.college))) return false;
  if (f.year && yearShort(lead.study_year) !== f.year) return false;
  if (f.state && norm(lead.college_state) !== norm(f.state)) return false;
  if (f.exam && norm(lead.target_exam) !== norm(f.exam)) return false;
  if (f.status && !statusMatches(lead, f.status, now)) return false;
  return true;
}

/** Distinct values, most common first, for the filter dropdowns. */
export function optionsFrom(leads: Lead[], pick: (l: Lead) => string | null | undefined): string[] {
  const counts = new Map<string, number>();
  for (const l of leads) {
    const v = (pick(l) ?? "").trim();
    if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([v]) => v);
}
