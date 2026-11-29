"use client";

import React from "react";
import { Sparkles, Trees, CheckCircle, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ForestFocusGoalCardProps {
  focusHrs: string;
  goalHrs: number;
  onOpenSanctuary?: () => void;
  hideButton?: boolean;
  className?: string;
}

/**
 * Forest-Style Focus Goal Hero Module
 * Features prominent tabular-nums typography, deep teal aesthetic, and #43a9af / #4ba09f progress styling.
 */
export function ForestFocusGoalCard({
  focusHrs,
  goalHrs,
  onOpenSanctuary,
  hideButton = false,
  className = "",
}: ForestFocusGoalCardProps) {
  const current = parseFloat(focusHrs) || 0;
  const target = Math.max(0.1, goalHrs);
  const percent = Math.min(100, Math.round((current / target) * 100));
  const remaining = Math.max(0, target - current).toFixed(1);
  const isCompleted = current >= target;

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-[#43a9af]/30 bg-gradient-to-br from-[#013c44] via-[#082428] to-[#013c44] p-4 sm:p-5 text-[#F7F5F0] shadow-xl ${className}`}
    >
      {/* Decorative ambient background blur */}
      <div className="absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#43a9af]/10 blur-2xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-[#4ba09f]/10 blur-xl pointer-events-none" />

      <div className="relative z-10 space-y-3.5">
        {/* Top meta row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#43a9af]/20 text-[#43a9af] border border-[#43a9af]/30">
              <Trees className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#4ba09f]">
                Sanctuary Focus Goal
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-[#43a9af]/20 px-2.5 py-0.5 text-xs font-bold font-mono tabular-nums text-[#43a9af] border border-[#43a9af]/30">
            {isCompleted ? (
              <>
                <CheckCircle className="h-3 w-3 text-emerald-400" />
                <span>100% Achieved</span>
              </>
            ) : (
              <span>{percent}% Completed</span>
            )}
          </span>
        </div>

        {/* Center: Prominent Tabular-Nums Focus Tracker & Progress */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pt-1">
          <div>
            <div className="flex items-baseline gap-1.5 font-mono tabular-nums font-bold tracking-tight">
              <span className="text-3xl sm:text-4xl text-[#F7F5F0]">
                {focusHrs}
              </span>
              <span className="text-xl sm:text-2xl text-[#43a9af] font-semibold">
                / {goalHrs}h
              </span>
            </div>
            <p className="mt-1 text-xs text-[#F7F5F0]/70">
              {isCompleted
                ? "🎉 Target completed today! Every extra minute seals your knowledge."
                : `${remaining}h remaining to complete today's sanctuary focus.`}
            </p>
          </div>

          {!hideButton && onOpenSanctuary && (
            <Button
              onClick={onOpenSanctuary}
              size="sm"
              className="bg-gradient-to-r from-[#4ba09f] to-[#43a9af] text-[#082428] font-bold hover:brightness-105 shadow-md self-start sm:self-auto cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1 text-[#082428]" />
              <span>Enter Sanctuary</span>
              <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          )}
        </div>

        {/* Custom #43a9af / #4ba09f Progress Bar */}
        <div className="pt-1">
          <div className="relative h-2.5 w-full rounded-full bg-black/40 overflow-hidden border border-[#43a9af]/25 p-[1px]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#4ba09f] via-[#43a9af] to-[#60cfd6] shadow-sm transition-all duration-700 ease-out"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
