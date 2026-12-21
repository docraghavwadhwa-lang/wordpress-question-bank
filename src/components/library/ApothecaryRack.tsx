import { cn } from "@/lib/utils";
import React, { useState } from "react";
import type { StudySession } from "@/lib/library";
import { ApothecaryFlask } from "./ApothecaryFlask";
import { subjectLabel } from "@/lib/subjects";
import { formatFocusDuration } from "@/lib/apothecary";
import { FlaskConical, Sparkles, Filter } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ApothecaryRackProps {
  sessions: StudySession[];
  /** Equipped premium vial skin, applied to sealed vials. */
  skin?: string | null;
  goldCork?: boolean;
  /** Show every vial (full rack page) rather than the latest 18. */
  full?: boolean;
}

export function ApothecaryRack({ sessions, skin = null, goldCork = false, full = false }: ApothecaryRackProps) {
  const [filter, setFilter] = useState<"all" | "completed" | "abandoned">("all");

  // Filter out any active/running sessions so completed vial shelf strictly contains finished sessions.
  // Handle any legacy or null status rows consistently so All strictly equals Sealed + Cracked.
  const isSealed = (s: StudySession) => s.status === "completed";
  const isCracked = (s: StudySession) => s.status !== "running" && s.status !== "completed";

  const completedSessions = sessions.filter(isSealed);
  const crackedSessions = sessions.filter(isCracked);

  const completedCount = completedSessions.length;
  const abandonedCount = crackedSessions.length;
  const allCount = completedCount + abandonedCount;

  const filteredSessions = sessions.filter((s) => {
    if (s.status === "running") return false;
    if (filter === "completed") return isSealed(s);
    if (filter === "abandoned") return isCracked(s);
    return isSealed(s) || isCracked(s);
  });

  return (
    <div className="rounded-2xl border border-[#0e4547] bg-[#072a2b] p-4 sm:p-5 shadow-xl space-y-4 text-[#f3fbfb]">
      {/* Header and Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-4 w-4 text-accent" />
          <h3 className="font-display font-semibold text-foreground text-sm">
            Your Apothecary Rack
          </h3>
          <span className="text-xs text-muted-foreground">
            ({completedCount} sealed elixirs)
          </span>
        </div>

        {/* High-Contrast Segmented Filter Pills */}
        <div className="flex items-center gap-1 bg-[#0b3a3c] p-1 rounded-lg border border-[#0e4547] text-xs">
          <button
            type="button"
            className={cn(
              "h-7 px-3 text-xs font-semibold rounded-md transition-all",
              filter === "all"
                ? "bg-[#5fcfcb] text-[#072a2b] font-bold shadow-sm"
                : "bg-transparent text-[#f3fbfb]/80 hover:text-[#f3fbfb] hover:bg-[#0e4547]/80"
            )}
            onClick={() => setFilter("all")}
          >
            All ({allCount})
          </button>
          <button
            type="button"
            className={cn(
              "h-7 px-3 text-xs font-semibold rounded-md transition-all",
              filter === "completed"
                ? "bg-[#5fcfcb] text-[#072a2b] font-bold shadow-sm"
                : "bg-transparent text-[#f3fbfb]/80 hover:text-[#f3fbfb] hover:bg-[#0e4547]/80"
            )}
            onClick={() => setFilter("completed")}
          >
            Sealed ({completedCount})
          </button>
          <button
            type="button"
            className={cn(
              "h-7 px-3 text-xs font-semibold rounded-md transition-all",
              filter === "abandoned"
                ? "bg-destructive text-white font-bold shadow-sm"
                : "bg-transparent text-rose-300 hover:text-rose-100 hover:bg-destructive/20"
            )}
            onClick={() => setFilter("abandoned")}
          >
            Cracked ({abandonedCount})
          </button>
        </div>
      </div>

      {filteredSessions.length === 0 ? (
        <div className="py-12 text-center text-muted-foreground text-xs space-y-2">
          <Sparkles className="mx-auto h-8 w-8 text-muted-foreground/30" />
          <p className="font-display text-sm font-medium text-foreground">Apothecary Rack is empty</p>
          <p className="max-w-sm mx-auto">
            Complete a Pomodoro or stopwatch focus session above to distill and seal your first elixir vial.
          </p>
        </div>
      ) : (
        /* Wooden shelves: vials stand on planks, bob gently and glow on hover. */
        <div className="relative space-y-1 rounded-2xl border border-[#0e4547] bg-gradient-to-b from-[#0b3a3c] to-[#072a2b] p-3 sm:p-4">
          {chunk(filteredSessions.slice(0, full ? 240 : 18), 6).map((row, r) => (
            <div key={r} className="relative">
              <div className="no-scrollbar flex items-end gap-3 overflow-x-auto px-1 pb-3 pt-2 sm:grid sm:grid-cols-6 sm:overflow-visible">
                {row.map((session, i) => {
                  const idx = r * 6 + i;
                  const minutes = Math.floor(session.duration_seconds / 60);
                  const dateStr = new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", month: "short", day: "numeric" }).format(
                    new Date(session.started_at),
                  );
                  const cracked = isCracked(session);
                  return (
                    <div
                      key={session.id}
                      style={{ animationDelay: `${Math.min(idx, 30) * 55}ms` }}
                      className="group relative flex w-24 shrink-0 flex-col items-center text-center animate-in fade-in slide-in-from-top-6 zoom-in-90 fill-mode-both duration-700 sm:w-auto"
                      title={`${subjectLabel(session.subject)} · ${formatFocusDuration(session.duration_seconds)} · ${dateStr}`}
                    >
                      <div className="rack-bob transition-transform duration-300 group-hover:-translate-y-2 group-hover:scale-110" style={{ animationDelay: `${(idx % 7) * 0.45}s` }}>
                        <ApothecaryFlask
                          fillPercent={100}
                          durationMinutes={minutes}
                          status={session.status}
                          size={72}
                          showGlow={!cracked}
                          showLabels={false}
                          skin={cracked ? null : skin}
                          goldCork={goldCork}
                        />
                      </div>
                      <p className="mt-1 w-full truncate text-[11px] font-semibold text-[#f3fbfb]">{subjectLabel(session.subject)}</p>
                      <p className={cn("font-mono text-[10px]", cracked ? "text-rose-300" : "text-[#5fcfcb]")}>
                        {cracked ? "cracked · " : ""}
                        {formatFocusDuration(session.duration_seconds)}
                      </p>
                      <p className="text-[9px] text-[#f3fbfb]/50">{dateStr}</p>
                    </div>
                  );
                })}
              </div>
              {/* the plank */}
              <div className="h-3 rounded-md bg-gradient-to-b from-[#8a5a2b] to-[#5b3816] shadow-[0_6px_10px_-4px_rgba(0,0,0,0.6)]" />
              <div className="mx-3 h-1.5 rounded-b-md bg-[#3d2510]/80" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function chunk<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}
