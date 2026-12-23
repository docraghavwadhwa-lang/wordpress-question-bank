"use client";

import React from "react";
import { CheckCircle, ArrowRight, FlaskConical } from "lucide-react";
import { ApothecaryFlask } from "./ApothecaryFlask";

interface ForestFocusGoalCardProps {
  focusHrs: string;
  goalHrs: number;
  onOpenSanctuary?: () => void;
  hideButton?: boolean;
  className?: string;
  /** Equipped premium vial and the user's Drops balance, when known. */
  skin?: string | null;
  drops?: number | undefined;
}

/** Today's focus goal: an animated flask fills as the day's focus hours add up. */
export function ForestFocusGoalCard({
  focusHrs,
  goalHrs,
  onOpenSanctuary,
  hideButton = false,
  className = "",
  skin = null,
  drops,
}: ForestFocusGoalCardProps) {
  const current = parseFloat(focusHrs) || 0;
  const target = Math.max(0.1, goalHrs);
  const percent = Math.min(100, Math.round((current / target) * 100));
  const remaining = Math.max(0, target - current).toFixed(1);
  const isCompleted = current >= target;
  const clickable = !hideButton && !!onOpenSanctuary;

  return (
    <div
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onOpenSanctuary : undefined}
      onKeyDown={
        clickable ? (e) => (e.key === "Enter" || e.key === " ") && onOpenSanctuary?.() : undefined
      }
      className={`group relative overflow-hidden rounded-3xl border border-[#2aa3a4]/30 bg-gradient-to-br from-[#0b3a3c] via-[#072a2b] to-[#0e4c4e] p-4 text-[#f3fbfb] shadow-xl transition-all duration-500 sm:p-5 ${clickable ? "cursor-pointer hover:-translate-y-0.5 hover:shadow-2xl hover:shadow-[#2aa3a4]/20" : ""} ${className}`}
    >
      {/* Ambient light drifting behind the glass */}
      <div className="pointer-events-none absolute -right-12 -top-14 h-40 w-40 rounded-full bg-[#5fcfcb]/15 blur-3xl motion-safe:animate-pulse" />
      <div className="pointer-events-none absolute -bottom-12 left-10 h-32 w-32 rounded-full bg-[#2aa3a4]/10 blur-2xl" />
      {[18, 42, 70, 88].map((x, i) => (
        <span
          key={x}
          className="pointer-events-none absolute bottom-0 h-1.5 w-1.5 rounded-full bg-[#5fcfcb]/40 motion-safe:animate-[rise_6s_ease-in_infinite]"
          style={{ left: `${x}%`, animationDelay: `${i * 1.4}s` }}
        />
      ))}

      <div className="relative z-10 flex items-center gap-4">
        <div className="dark relative shrink-0 text-[#f3fbfb] transition-transform duration-500 group-hover:-rotate-6 group-hover:scale-105 [filter:drop-shadow(0_0_6px_rgba(127,227,223,0.35))]">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-2 bottom-1 top-3 rounded-full bg-[#7fe3df]/10 blur-md"
          />
          <ApothecaryFlask
            fillPercent={Math.max(8, percent)}
            durationMinutes={goalHrs * 60}
            status={isCompleted ? "completed" : "running"}
            size={86}
            showLabels={false}
            skin={skin}
          />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5fcfcb]">
              <FlaskConical className="h-3.5 w-3.5" /> Apothecary
            </span>
            {drops != null ? (
              <span className="rounded-full bg-[#5fcfcb]/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#5fcfcb]">
                💧 {drops.toLocaleString("en-IN")}
              </span>
            ) : (
              <span className="rounded-full bg-[#5fcfcb]/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#5fcfcb]">
                {percent}%
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-1.5 font-mono font-bold tabular-nums tracking-tight">
            <span className="text-3xl text-[#f3fbfb] sm:text-4xl">{focusHrs}</span>
            <span className="text-lg font-semibold text-[#5fcfcb] sm:text-xl">
              / {goalHrs}h today
            </span>
          </div>
          <div className="relative h-2 w-full overflow-hidden rounded-full bg-black/40">
            <div
              className="relative h-full overflow-hidden rounded-full bg-gradient-to-r from-[#2aa3a4] to-[#7fe3df] transition-all duration-1000 ease-out"
              style={{ width: `${percent}%` }}
            >
              <span className="absolute inset-y-0 -left-1/2 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent motion-safe:animate-[shimmer_2.6s_ease-in-out_infinite]" />
            </div>
          </div>
          <div className="flex items-center justify-between gap-2">
            <p className="truncate text-xs text-[#f3fbfb]/70">
              {isCompleted ? (
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <CheckCircle className="h-3.5 w-3.5" /> Goal reached — every extra 15 minutes adds
                  a Drop
                </span>
              ) : (
                `${remaining}h to go`
              )}
            </p>
            {clickable && (
              <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#5fcfcb] px-3 py-1.5 text-xs font-bold text-[#072a2b] shadow-md transition-all group-hover:gap-2">
                Enter <ArrowRight className="h-3.5 w-3.5" />
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
