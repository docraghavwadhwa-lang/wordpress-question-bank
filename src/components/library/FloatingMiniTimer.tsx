import React from "react";
import { useLibraryTimer } from "@/contexts/LibraryTimerContext";
import { formatFocusDuration } from "@/lib/apothecary";
import { Play, Pause } from "lucide-react";

/** Slim floating focus pill above bottom nav when timer is running and minimized */
export function FloatingMiniTimer({ inline = false }: { inline?: boolean } = {}) {
  const { state, isOverlayOpen, openOverlay, pauseTimer, resumeTimer } = useLibraryTimer();

  // Only show when timer is active/running/paused, and overlay is minimized/closed
  if ((!state.isRunning && !state.isPaused) || isOverlayOpen) {
    return null;
  }

  const isPomodoro = state.mode === "pomodoro";
  const displaySeconds = isPomodoro
    ? Math.max(0, state.targetSeconds - state.elapsedSeconds)
    : state.elapsedSeconds;

  return (
    <div
      role="region"
      aria-label="Active Focus Timer"
      onClick={openOverlay}
      className={
        (inline
          ? "relative h-10 animate-in fade-in zoom-in-95 duration-300 "
          : "fixed bottom-20 right-4 z-40 sm:bottom-20 sm:right-6 ") +
        "flex items-center gap-2 rounded-full border border-[#5fcfcb]/40 bg-[#072a2b]/95 px-3.5 py-1.5 shadow-2xl backdrop-blur-md transition-all duration-200 hover:border-[#5fcfcb] hover:scale-105 cursor-pointer"
      }
    >
      <span className="relative flex h-2 w-2">
        {state.isRunning && (
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#5fcfcb] opacity-75" />
        )}
        <span className="relative inline-flex h-2 w-2 rounded-full bg-[#5fcfcb]" />
      </span>

      <span className="font-mono text-xs font-bold text-[#5fcfcb] tracking-wide">
        ⏱ {formatFocusDuration(displaySeconds)}
      </span>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          if (state.isRunning) pauseTimer();
          else resumeTimer();
        }}
        aria-label={state.isRunning ? "Pause focus timer" : "Resume focus timer"}
        className="flex h-5 w-5 items-center justify-center rounded-full bg-[#0e4547] text-[#f3fbfb] hover:bg-[#127a7c] transition-colors ml-0.5"
      >
        {state.isRunning ? (
          <Pause className="h-2.5 w-2.5" />
        ) : (
          <Play className="h-2.5 w-2.5 ml-0.5" />
        )}
      </button>
    </div>
  );
}
