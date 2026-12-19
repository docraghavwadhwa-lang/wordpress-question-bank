import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import { AppHeader } from "./AppHeader";
import { BottomNav } from "./BottomNav";
import { cn } from "@/lib/utils";

/** Shared shell for Bookmarks, Mistake vault and Sticky notes pages. */
export function StudyPage({ title, subtitle, icon, tone, stats, children }: {
  title: string; subtitle: string; icon: ReactNode; tone: "teal" | "rose" | "amber";
  stats?: { label: string; value: string | number }[]; children: ReactNode;
}) {
  const grad = {
    teal: "from-[#0b3a3c] via-[#0e4c4e] to-[#178C8E] border-[#2aa3a4]/40",
    rose: "from-[#0b3a3c] via-[#3a1f2b] to-[#9f1239] border-rose-400/30",
    amber: "from-[#0b3a3c] via-[#2f3a1e] to-[#a16207] border-amber-400/30",
  }[tone];
  const glow = { teal: "bg-[#5fcfcb]/25", rose: "bg-rose-400/25", amber: "bg-amber-300/25" }[tone];
  return (
    <div className="min-h-screen bg-background pb-28">
      <AppHeader />
      <main className="mx-auto max-w-5xl space-y-5 px-4 py-5">
        <Link to="/" className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-primary">
          <ChevronLeft className="h-4 w-4" /> Home
        </Link>
        <header className={cn("relative overflow-hidden rounded-3xl border bg-gradient-to-br p-5 text-white shadow-lg shadow-black/20 page-in sm:p-6", grad)}>
          <span className={cn("pointer-events-none absolute -right-12 -top-16 h-52 w-52 rounded-full blur-3xl", glow)} />
          <div className="relative flex items-center gap-4">
            <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/10 ring-1 ring-white/20 tile-float [&_svg]:h-7 [&_svg]:w-7">{icon}</span>
            <div className="min-w-0">
              <h1 className="font-display text-3xl leading-none sm:text-4xl">{title}</h1>
              <p className="mt-1.5 text-sm text-white/75">{subtitle}</p>
            </div>
          </div>
          {!!stats?.length && (
            <div className="relative mt-5 grid gap-2" style={{ gridTemplateColumns: `repeat(${stats.length}, minmax(0, 1fr))` }}>
              {stats.map((s) => (
                <div key={s.label} className="rounded-2xl bg-white/10 px-3 py-2.5 ring-1 ring-white/10">
                  <p className="font-display text-2xl leading-none">{s.value}</p>
                  <p className="mt-1 text-[11px] font-medium uppercase tracking-wider text-white/65">{s.label}</p>
                </div>
              ))}
            </div>
          )}
        </header>
        <div className="page-in [animation-delay:120ms]">{children}</div>
      </main>
      <BottomNav />
    </div>
  );
}
