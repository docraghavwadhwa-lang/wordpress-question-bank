import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Globe, Loader2, Search, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

type UsageRow = {
  user_id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  platform: "android" | "web";
  seconds: number;
  days: number;
  first_seen: string;
  last_seen: string;
};

const RANGES = [
  { key: "today", label: "Today", back: 0, len: 1 },
  { key: "yesterday", label: "Yesterday", back: 1, len: 1 },
  { key: "7", label: "Last 7 days", back: 0, len: 7 },
  { key: "30", label: "Last 30 days", back: 0, len: 30 },
] as const;

/** India calendar date, `days` before today, as YYYY-MM-DD. */
export function indiaDate(daysBack = 0, now = Date.now()): string {
  return new Date(now + 5.5 * 3600_000 - daysBack * 86400_000).toISOString().slice(0, 10);
}

export function formatDuration(seconds: number): string {
  const m = Math.round(seconds / 60);
  if (m < 1) return "<1 min";
  const h = Math.floor(m / 60);
  return h ? `${h}h ${m % 60}m` : `${m} min`;
}

const timeFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });

export function AppUsageDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["key"]>("today");
  const [platform, setPlatform] = useState<"all" | "android" | "web">("all");
  const [term, setTerm] = useState("");
  const r = RANGES.find((x) => x.key === range)!;
  const from = indiaDate(r.back + r.len - 1);
  const to = indiaDate(r.back);

  const q = useQuery({
    queryKey: ["admin", "app-usage", from, to],
    enabled: open,
    refetchInterval: open && range === "today" ? 60_000 : false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_app_usage" as never, { _from: from, _to: to } as never);
      if (error) throw error;
      return ((data ?? []) as unknown as UsageRow[]).map((x) => ({ ...x, seconds: Number(x.seconds) }));
    },
  });

  const rows = useMemo(() => {
    const t = term.trim().toLowerCase();
    return (q.data ?? []).filter(
      (x) =>
        (platform === "all" || x.platform === platform) &&
        (!t || `${x.full_name ?? ""} ${x.email} ${x.phone ?? ""}`.toLowerCase().includes(t)),
    );
  }, [q.data, platform, term]);

  const people = new Set(rows.map((x) => x.user_id)).size;
  const total = rows.reduce((s, x) => s + x.seconds, 0);
  const missingSetup = q.error instanceof Error && /admin_app_usage|function/i.test(q.error.message);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border bg-card p-6 shadow-2xl sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-xl text-primary font-display">Who used Elixir</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Time counts only while Elixir is open on screen, split by Android app and website. Days follow India time.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <div className="flex rounded-lg border bg-card p-1 shadow-xs">
            {RANGES.map((x) => (
              <Button key={x.key} size="sm" variant={range === x.key ? "default" : "ghost"} onClick={() => setRange(x.key)} className="h-7 px-3 text-xs">
                {x.label}
              </Button>
            ))}
          </div>
          <div className="flex rounded-lg border bg-card p-1 shadow-xs">
            {(["all", "android", "web"] as const).map((p) => (
              <Button key={p} size="sm" variant={platform === p ? "default" : "ghost"} onClick={() => setPlatform(p)} className="h-7 px-3 text-xs">
                {p === "all" ? "All" : p === "android" ? "App" : "Web"}
              </Button>
            ))}
          </div>
        </div>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Search name, email or phone" className="pl-9" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xs text-muted-foreground">Students</p>
            <p className="text-2xl font-bold">{people}</p>
          </div>
          <div className="rounded-xl border bg-card p-3">
            <p className="text-xs text-muted-foreground">Total time</p>
            <p className="text-2xl font-bold">{formatDuration(total)}</p>
          </div>
        </div>

        {q.isLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading…
          </div>
        ) : q.error ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {missingSetup ? "Apply the app usage database update first, then usage will start showing here." : (q.error as Error).message}
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nobody has used Elixir in this period yet.</div>
        ) : (
          <ul className="divide-y rounded-xl border">
            {rows.map((x) => (
              <li key={`${x.user_id}-${x.platform}`} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{x.full_name || "No name"}</p>
                  <p className="truncate text-xs text-muted-foreground">{x.email}{x.phone ? ` · ${x.phone}` : ""}</p>
                  <p className="text-[11px] text-muted-foreground">Last seen {timeFmt.format(new Date(x.last_seen))}{r.len > 1 ? ` · ${x.days} day${x.days === 1 ? "" : "s"}` : ""}</p>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-sm font-bold">{formatDuration(x.seconds)}</span>
                  <span className={cn("flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium", x.platform === "android" ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400" : "bg-primary/10 text-primary")}>
                    {x.platform === "android" ? <Smartphone className="h-3 w-3" /> : <Globe className="h-3 w-3" />}
                    {x.platform === "android" ? "App" : "Web"}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
