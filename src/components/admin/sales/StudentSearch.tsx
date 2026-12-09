import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import type { SalesRole } from "@/lib/sales/types";
import { yearShort } from "@/lib/sales/scoring";
import { LeadDrawer } from "./LeadDrawer";
import { TierBadge, useSales, type Scored } from "./shared";

const MAX_RESULTS = 8;

/** Lowercase, strip accents and collapse spaces so "  Rāhul  sharma" finds "Rahul Sharma". */
export function normalizeSearch(s: string | null | undefined): string {
  return (s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/** Every word typed must appear in the student's name, email, phone or college. Name-start matches rank first. */
export function matchStudents(items: Scored[], query: string, limit = MAX_RESULTS): Scored[] {
  const q = normalizeSearch(query);
  if (!q) return [];
  const words = q.split(" ");
  const digits = q.replace(/\D/g, "");
  const scored: { s: Scored; rank: number }[] = [];
  for (const s of items) {
    const l = s.lead;
    const name = normalizeSearch(l.full_name);
    const hay = `${name} ${normalizeSearch(l.email)} ${normalizeSearch(l.college)}`;
    const phone = (l.phone ?? "").replace(/\D/g, "");
    const textHit = words.every((w) => hay.includes(w));
    const phoneHit = digits.length >= 4 && digits.length === q.replace(/[\s+-]/g, "").length && phone.includes(digits);
    if (!textHit && !phoneHit) continue;
    const rank = name.startsWith(q) ? 0 : name.split(" ").some((p) => p.startsWith(words[0] ?? "")) ? 1 : 2;
    scored.push({ s, rank });
  }
  return scored.sort((a, b) => a.rank - b.rank).slice(0, limit).map((x) => x.s);
}

/** Find any student by name (or email/phone/college) from every Sales desk page and open their record. */
export function StudentSearch({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [open, setOpen] = useState<Scored | null>(null);
  const results = useMemo(() => matchStudents(ctx.allScored, q), [ctx.allScored, q]);
  const showList = focused && q.trim().length > 0;

  return (
    <div className="relative mb-4 w-full max-w-md">
      <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
      <Input
        className="pl-8 pr-8"
        placeholder="Search student by name, phone or email"
        aria-label="Search student"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && results[0]) { setOpen(results[0]); setFocused(false); }
          if (e.key === "Escape") setQ("");
        }}
      />
      {q && (
        <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="absolute right-2.5 top-2.5 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      )}
      {showList && (
        <ul className="absolute z-30 mt-1 max-h-80 w-full overflow-y-auto rounded-xl border bg-popover py-1 shadow-lg">
          {ctx.leads.isLoading ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">Loading students…</li>
          ) : results.length === 0 ? (
            <li className="px-3 py-2 text-sm text-muted-foreground">No student matches “{q.trim()}”</li>
          ) : (
            results.map((s) => (
              <li key={s.lead.id}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => { setOpen(s); setFocused(false); }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
                >
                  <TierBadge p={s.p} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{s.lead.full_name || s.lead.email}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[s.lead.phone, s.lead.email, s.lead.college, yearShort(s.lead.study_year)].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      <LeadDrawer item={open} ctx={ctx} role={role} onClose={() => setOpen(null)} />
    </div>
  );
}
