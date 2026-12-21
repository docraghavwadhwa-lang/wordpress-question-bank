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
 * Features prominent tabular-nums typography, deep teal aesthetic, and #2aa3a4 / #2aa3a4 progress styling.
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
      className={`relative overflow-hidden rounded-2xl border border-[#2aa3a4]/30 bg-gradient-to-br from-[#0b3a3c] via-[#072a2b] to-[#0b3a3c] p-4 sm:p-5 text-[#f3fbfb] shadow-xl ${className}`}
    >
      {/* Decorative ambient background blur */}
      <div className="absolute -top-12 -right-12 h-36 w-36 rounded-full bg-[#2aa3a4]/10 blur-2xl pointer-events-none" />
      <div className="absolute -bottom-10 -left-10 h-32 w-32 rounded-full bg-[#2aa3a4]/10 blur-xl pointer-events-none" />

      <div className="relative z-10 space-y-3.5">
        {/* Top meta row */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#2aa3a4]/20 text-[#2aa3a4] border border-[#2aa3a4]/30">
              <Trees className="h-4 w-4" />
            </div>
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-[#2aa3a4]">
                Apothecary Focus Goal
              </span>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-[#2aa3a4]/20 px-2.5 py-0.5 text-xs font-bold font-mono tabular-nums text-[#2aa3a4] border border-[#2aa3a4]/30">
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
              <span className="text-3xl sm:text-4xl text-[#f3fbfb]">
                {focusHrs}
              </span>
              <span className="text-xl sm:text-2xl text-[#2aa3a4] font-semibold">
                / {goalHrs}h
              </span>
            </div>
            <p className="mt-1 text-xs text-[#f3fbfb]/70">
              {isCompleted
                ? "🎉 Target completed today! Every extra minute seals your knowledge."
                : `${remaining}h remaining to complete today's Apothecary focus.`}
            </p>
          </div>

          {!hideButton && onOpenSanctuary && (
            <Button
              onClick={onOpenSanctuary}
              size="sm"
              className="bg-gradient-to-r from-[#2aa3a4] to-[#2aa3a4] text-[#072a2b] font-bold hover:brightness-105 shadow-md self-start sm:self-auto cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1 text-[#072a2b]" />
              <span>Enter Apothecary</span>
              <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          )}
        </div>

        {/* Custom #2aa3a4 / #2aa3a4 Progress Bar */}
        <div className="pt-1">
          <div className="relative h-2.5 w-full rounded-full bg-black/40 overflow-hidden border border-[#2aa3a4]/25 p-[1px]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2aa3a4] via-[#2aa3a4] to-[#60cfd6] shadow-sm transition-all duration-700 ease-out"
              style={{ width: `${percent}%` }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
