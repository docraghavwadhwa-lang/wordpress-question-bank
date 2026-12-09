import { useMemo, useState } from "react";
import { ChevronDown, Plus, Search, Star, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { SalesRole } from "@/lib/sales/types";
import { yearShort } from "@/lib/sales/scoring";
import { LeadDrawer } from "./LeadDrawer";
import { matchStudents } from "./StudentSearch";
import { ContactButtons, TierBadge, ago, useSales, type Scored } from "./shared";

const OPEN_KEY = "elixir-sales-favorites-open";

/** Your close-loop list: search to add students, then call or open them from any Call Desk, Leads or Call board page. */
export function FavoritesPanel({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const fav = ctx.favorites;
  const [open, setOpen] = useState(() => {
    try { return localStorage.getItem(OPEN_KEY) !== "0"; } catch { return true; }
  });
  const [q, setQ] = useState("");
  const [focused, setFocused] = useState(false);
  const [drawer, setDrawer] = useState<Scored | null>(null);

  const list = useMemo(() => ctx.allScored.filter((s) => fav.ids.has(s.lead.id)), [ctx.allScored, fav.ids]);
  const results = useMemo(() => matchStudents(ctx.allScored, q, 8), [ctx.allScored, q]);

  const toggleOpen = () => {
    setOpen((o) => {
      try { localStorage.setItem(OPEN_KEY, o ? "0" : "1"); } catch { /* ignore */ }
      return !o;
    });
  };

  return (
    <section className="mb-4 rounded-xl border border-amber-500/30 bg-card">
      <button type="button" onClick={toggleOpen} aria-expanded={open} className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left">
        <span className="flex items-center gap-2 text-sm font-semibold">
          <Star className="h-4 w-4 fill-amber-500 text-amber-500" /> My favourites
          <span className="rounded-full bg-amber-500/15 px-2 py-0.5 font-mono text-xs text-amber-700 dark:text-amber-300">{list.length}</span>
        </span>
        <ChevronDown className={cn("h-4 w-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="space-y-3 border-t px-4 py-3">
          {fav.error ? (
            <p className="text-sm text-muted-foreground">{fav.error}</p>
          ) : (
            <>
              <div className="relative max-w-md">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search a student to add"
                  aria-label="Search a student to add to favourites"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onFocus={() => setFocused(true)}
                  onBlur={() => setTimeout(() => setFocused(false), 150)}
                />
                {focused && q.trim() && (
                  <ul className="absolute z-30 mt-1 max-h-72 w-full overflow-y-auto rounded-xl border bg-popover py-1 shadow-lg">
                    {results.length === 0 ? (
                      <li className="px-3 py-2 text-sm text-muted-foreground">No student matches “{q.trim()}”</li>
                    ) : (
                      results.map((s) => {
                        const added = fav.ids.has(s.lead.id);
                        return (
                          <li key={s.lead.id}>
                            <button
                              type="button"
                              disabled={added}
                              onMouseDown={(e) => e.preventDefault()}
                              onClick={() => { fav.toggle(s.lead.id); setQ(""); }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-60"
                            >
                              <span className="min-w-0 flex-1">
                                <span className="block truncate font-medium">{s.lead.full_name || s.lead.email}</span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {[s.lead.phone, s.lead.college, yearShort(s.lead.study_year)].filter(Boolean).join(" · ")}
                                </span>
                              </span>
                              {added ? (
                                <span className="text-xs text-amber-600">Added</span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-primary"><Plus className="h-3.5 w-3.5" /> Add</span>
                              )}
                            </button>
                          </li>
                        );
                      })
                    )}
                  </ul>
                )}
              </div>
              {fav.isLoading ? (
                <p className="text-sm text-muted-foreground">Loading…</p>
              ) : list.length === 0 ? (
                <p className="text-sm text-muted-foreground">No favourites yet. Search above, or tap the star on a student's record.</p>
              ) : (
                <ul className="divide-y rounded-lg border">
                  {list.map((s) => (
                    <li key={s.lead.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <button type="button" onClick={() => setDrawer(s)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
                        <TierBadge p={s.p} />
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium hover:underline">{s.lead.full_name || s.lead.email}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[s.lead.college, yearShort(s.lead.study_year), s.lead.contact.last_contact_at ? `Last contact ${ago(s.lead.contact.last_contact_at)}` : "Not contacted yet"].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                      </button>
                      <ContactButtons lead={s.lead} text={`Hi ${(s.lead.full_name ?? "").split(" ")[0] || "there"}, `} compact />
                      <button
                        type="button"
                        aria-label="Remove from favourites"
                        title="Remove from favourites"
                        onClick={() => fav.toggle(s.lead.id)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
      <LeadDrawer item={drawer} ctx={ctx} role={role} onClose={() => setDrawer(null)} />
    </section>
  );
}
