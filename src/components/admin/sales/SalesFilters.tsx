import { useMemo } from "react";
import { Filter, Star, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { yearShort } from "@/lib/sales/scoring";
import {
  activeFilterCount,
  optionsFrom,
  setGlobalFilters,
  STATUS_LABEL,
  type StatusKey,
} from "@/lib/sales/global-filters";
import { Select, useSales } from "./shared";

/** One filter bar shared by every Sales page: pick college, year, trial status… and only those students show. */
export function SalesFilterBar() {
  const ctx = useSales();
  const f = ctx.filters;
  const leads = useMemo(() => ctx.allScored.map((s) => s.lead), [ctx.allScored]);
  const colleges = useMemo(() => optionsFrom(leads, (l) => l.college), [leads]);
  const years = useMemo(() => optionsFrom(leads, (l) => (l.study_year ? yearShort(l.study_year) : null)), [leads]);
  const states = useMemo(() => optionsFrom(leads, (l) => l.college_state), [leads]);
  const exams = useMemo(() => optionsFrom(leads, (l) => l.target_exam), [leads]);
  const n = activeFilterCount(f);

  return (
    <div className="mb-4 rounded-xl border bg-card p-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
          <Filter className="h-3.5 w-3.5" /> Filters
        </span>
        <div className="relative">
          <Input
            list="sales-filter-colleges"
            value={f.college}
            onChange={(e) => setGlobalFilters({ college: e.target.value })}
            placeholder="Any college"
            aria-label="College"
            className={cn("h-9 w-48 pr-7 text-sm", f.college && "border-primary")}
          />
          {f.college && (
            <button type="button" aria-label="Clear college" onClick={() => setGlobalFilters({ college: "" })} className="absolute right-2 top-2.5 text-muted-foreground hover:text-foreground">
              <X className="h-4 w-4" />
            </button>
          )}
          <datalist id="sales-filter-colleges">
            {colleges.slice(0, 300).map((c) => <option key={c} value={c} />)}
          </datalist>
        </div>
        <Select label="Year" value={f.year} onChange={(v) => setGlobalFilters({ year: v })} className={cn(f.year && "border-primary")}>
          <option value="">Any year</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </Select>
        <Select label="Status" value={f.status} onChange={(v) => setGlobalFilters({ status: v as StatusKey | "" })} className={cn(f.status && "border-primary")}>
          <option value="">Any status</option>
          {(Object.keys(STATUS_LABEL) as StatusKey[]).map((k) => <option key={k} value={k}>{STATUS_LABEL[k]}</option>)}
        </Select>
        {states.length > 0 && (
          <Select label="State" value={f.state} onChange={(v) => setGlobalFilters({ state: v })} className={cn(f.state && "border-primary")}>
            <option value="">Any state</option>
            {states.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        )}
        {exams.length > 0 && (
          <Select label="Target exam" value={f.exam} onChange={(v) => setGlobalFilters({ exam: v })} className={cn(f.exam && "border-primary")}>
            <option value="">Any exam</option>
            {exams.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        )}
        <button
          type="button"
          aria-pressed={f.favorites}
          onClick={() => setGlobalFilters({ favorites: !f.favorites })}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm",
            f.favorites ? "border-amber-500 bg-amber-500/15 font-semibold text-amber-700 dark:text-amber-300" : "hover:bg-muted",
          )}
        >
          <Star className={cn("h-4 w-4", f.favorites && "fill-current")} /> My favourites
        </button>
        {n > 0 && (
          <button type="button" onClick={() => setGlobalFilters(null)} className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground hover:text-foreground">
            <X className="h-4 w-4" /> Clear {n}
          </button>
        )}
        {n > 0 && (
          <span className="ml-auto text-xs text-muted-foreground">
            Showing {ctx.scored.length.toLocaleString("en-IN")} of {ctx.allScored.length.toLocaleString("en-IN")} students
          </span>
        )}
      </div>
    </div>
  );
}
