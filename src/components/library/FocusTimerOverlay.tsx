import React, { useState, useRef, useCallback, useEffect } from "react";
import { useLibraryTimer } from "@/contexts/LibraryTimerContext";
import { SUBJECT_ORDER, subjectLabel } from "@/lib/subjects";
import { formatFocusDuration } from "@/lib/apothecary";
import { ApothecaryFlask } from "./ApothecaryFlask";
import { ApothecaryRack } from "./ApothecaryRack";
import { ShareableStudyCard } from "./ShareableStudyCard";
import { AmbiencePopover } from "@/components/ambience/AmbiencePopover";
import { ApothecaryRewards } from "./ApothecaryRewards";
import { StudyTogetherView } from "./StudyTogetherView";
import { StudyBuddiesTab } from "./StudyBuddiesTab";
import { useQuery as useProfileQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { MAX_PAUSES } from "@/contexts/LibraryTimerContext";
import { useDrops, sfx, levelTitle, type DropsEvent } from "@/lib/drops";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  ArrowLeft,
  Play,
  Pause,
  AlertTriangle,
  RotateCcw,
  Sparkles,
  Target,
  Flame,
  CheckCircle2,
  Share2,
  Menu,
  X,
  FlaskConical,
  Droplet,
  Timer,
  ChevronDown,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { fetchDailyFocusTime, fetchUserSessions, type StudySession } from "@/lib/library";
import { useAuth } from "@/hooks/use-auth";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { fetchProfile, updateProfile } from "@/lib/profile";

const PRESET_DURATIONS = [15, 25, 45, 60, 90, 120, 180];

export function FocusTimerOverlay() {
  const { user } = useAuth();
  const {
    state: timerState,
    isOverlayOpen,
    closeOverlay,
    startTimer,
    pauseTimer,
    resumeTimer,
    cancelGracefully,
    giveUpSession,
    completeSession,
    setSubject,
    setTargetMinutes,
  } = useLibraryTimer();

  const [ringMinutes, setRingMinutes] = useState(
    Math.max(15, Math.min(180, Math.round(timerState.targetSeconds / 60))),
  );
  const [selectedSubject, setSelectedSubjectState] = useState(
    timerState.subject || SUBJECT_ORDER[0],
  );
  const [setupModalOpen, setSetupModalOpen] = useState(false);
  // "No fixed time": an open-ended stopwatch session that simply records how long you study
  const [openEnded, setOpenEnded] = useState(timerState.mode === "stopwatch");
  const [sessionGoal, setSessionGoal] = useState("");
  const [sessionTitle, setSessionTitle] = useState("");
  const [shareCardOpen, setShareCardOpen] = useState(false);
  const [view, setView] = useState<"focus" | "rack" | "rewards" | "together" | "friends">("focus");
  // Tapping the vial in the focus ring opens Drops & badges straight at the vial cabinet.
  const openCabinet = () => {
    setView("rewards");
    window.setTimeout(
      () =>
        document
          .getElementById("vial-cabinet")
          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
      120,
    );
  };
  const profileQ = useProfileQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => (user ? fetchProfile(user.id) : Promise.resolve(null)),
    enabled: !!user && view === "together",
  });
  const [navOpen, setNavOpen] = useState(false);
  const [subjectOpen, setSubjectOpen] = useState(false);
  const [celebrate, setCelebrate] = useState<DropsEvent | null>(null);
  const dropsQuery = useDrops(user?.id, (e) => {
    if (e.kind === "gain") {
      sfx.drop();
      toast.success(`+${e.amount} Drops`, { description: "Added to your Apothecary" });
    } else {
      if (e.kind === "level") sfx.levelUp();
      else sfx.seal();
      setCelebrate(e);
    }
  });

  // Circular ring drag handling with strict clamp (15m - 180m) and no wrap-around
  const ringRef = useRef<SVGSVGElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastMinutesRef = useRef(ringMinutes);

  useEffect(() => {
    lastMinutesRef.current = ringMinutes;
  }, [ringMinutes]);

  const updateRingFromAngle = useCallback(
    (clientX: number, clientY: number) => {
      if (!ringRef.current || timerState.isRunning) return;
      setOpenEnded(false);
      const rect = ringRef.current.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      const dx = clientX - centerX;
      const dy = clientY - centerY;

      // Angle from top (12 o'clock) clockwise in radians
      let theta = Math.atan2(dy, dx) + Math.PI / 2;
      if (theta < 0) theta += 2 * Math.PI;

      // Fraction of full circle (0 to 1) mapped to 15m - 180m
      const frac = theta / (2 * Math.PI);
      let mins = Math.round(15 + frac * (180 - 15));
      const prev = lastMinutesRef.current;

      // Hard clamp past boundaries: eliminate 360 wrap-around
      if (prev >= 140 && mins < 50) {
        mins = 180;
      } else if (prev <= 55 && mins > 140) {
        mins = 15;
      }

      const clamped = Math.max(15, Math.min(180, mins));
      lastMinutesRef.current = clamped;
      setRingMinutes(clamped);
      setTargetMinutes(clamped);
    },
    [timerState.isRunning, setTargetMinutes],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (timerState.isRunning) return;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    setIsDragging(true);
    updateRingFromAngle(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || timerState.isRunning) return;
    updateRingFromAngle(e.clientX, e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    setIsDragging(false);
  };

  // 10-Second Grace Period Countdown
  const secondsSinceStart = timerState.sessionStartWallTime
    ? Math.max(0, Math.floor((Date.now() - timerState.sessionStartWallTime) / 1000))
    : timerState.elapsedSeconds;
  const isWithinGracePeriod = timerState.isRunning && secondsSinceStart < 10;
  const graceSecondsRemaining = Math.max(0, 10 - secondsSinceStart);

  // Pause limit (5 min / 300s)
  const pauseSecondsLeft = Math.max(0, 300 - timerState.pauseSecondsElapsed);

  // Today focus hours
  const dailyQuery = useQuery({
    queryKey: ["daily_focus_time", user?.id],
    queryFn: () => (user?.id ? fetchDailyFocusTime(user.id) : Promise.resolve(0)),
    enabled: !!user?.id,
  });

  // Sessions for apothecary rack
  const sessionsQuery = useQuery({
    queryKey: ["study_sessions", user?.id],
    queryFn: () => (user?.id ? fetchUserSessions(user.id) : Promise.resolve([])),
    enabled: !!user?.id,
  });

  const profileQuery = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => (user?.id ? fetchProfile(user.id) : Promise.resolve(null)),
    enabled: !!user?.id,
  });

  const equipped = profileQuery.data?.equipped_vial ?? null;
  const goldCork = !!dropsQuery.data?.isPro;
  const pausesLeft = Math.max(0, MAX_PAUSES - (timerState.pauseCount ?? 0));
  const goalHours = profileQuery.data?.daily_focus_goal_minutes
    ? Math.round(profileQuery.data.daily_focus_goal_minutes / 60)
    : 4;
  const qc = useQueryClient();
  const [targetGoalOpen, setTargetGoalOpen] = useState(false);
  const [updatingGoal, setUpdatingGoal] = useState(false);

  const handleUpdateGoalHours = async (hours: number) => {
    if (!user?.id || hours <= 0 || hours > 20) return;
    setUpdatingGoal(true);
    try {
      await updateProfile(user.id, { daily_focus_goal_minutes: hours * 60 });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["home_profile"] });
      toast.success(`Study target updated to ${hours}h`);
      setTargetGoalOpen(false);
    } catch (err: any) {
      toast.error(err?.message || "Failed to update study target");
    } finally {
      setUpdatingGoal(false);
    }
  };

  const todayFocusSeconds = dailyQuery.data ?? 0;
  const todayFocusHours = (todayFocusSeconds / 3600).toFixed(1);

  if (!isOverlayOpen) return null;

  const isPomodoro = timerState.mode === "pomodoro";
  const displaySeconds = isPomodoro
    ? Math.max(0, timerState.targetSeconds - timerState.elapsedSeconds)
    : timerState.elapsedSeconds;

  const currentDurationMinutes = timerState.isRunning
    ? Math.round(timerState.targetSeconds / 60)
    : ringMinutes;

  // Arc and unified knob calculation:
  // Both arc and knob start at 12 o'clock and sweep clockwise.
  // With the SVG's -rotate-90 transform, 0 rad in SVG coordinates maps to 12 o'clock on screen.
  const ringRadius = 120;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeFrac = timerState.isRunning
    ? isPomodoro
      ? Math.min(1, Math.max(0, timerState.elapsedSeconds / Math.max(1, timerState.targetSeconds)))
      : Math.min(1, Math.max(0, (timerState.elapsedSeconds % 3600) / 3600))
    : openEnded
      ? 0
      : Math.min(1, Math.max(0, (ringMinutes - 15) / (180 - 15)));

  const strokeDashoffset = ringCircumference * (1 - strokeFrac);

  // Thumb knob coordinates in SVG local space:
  // 0 rad is at (cx + r, cy) = (260, 140) which points to 12 o'clock due to SVG -rotate-90.
  // At angle = strokeFrac * 2 * Math.PI, the knob sits locked directly on the leading tip of the arc.
  const thumbAngleRad = strokeFrac * 2 * Math.PI;
  const thumbX = 140 + ringRadius * Math.cos(thumbAngleRad);
  const thumbY = 140 + ringRadius * Math.sin(thumbAngleRad);

  const handleConfirmStart = async () => {
    setSetupModalOpen(false);
    await startTimer({
      mode: openEnded ? "stopwatch" : "pomodoro",
      subject: selectedSubject,
      sessionTitle: sessionTitle.trim(),
      intentNote: sessionGoal.trim(),
      targetMinutes: ringMinutes,
    });
  };

  return (
    <div className="dark fixed inset-0 z-50 bg-[#072a2b] text-[#f3fbfb] overflow-y-auto pb-24 [color-scheme:dark]">
      {/* Header bar */}
      <header className="sticky top-0 z-40 bg-[#072a2b]/95 backdrop-blur border-b border-[#0e4547] px-4 py-3">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="sm"
            onClick={closeOverlay}
            className="group grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#0e4547] bg-[#0e4547]/80 p-0 text-[#f3fbfb] transition-all hover:bg-[#0e4547] active:scale-90 cursor-pointer"
            aria-label="Back"
            title="Back"
          >
            <ArrowLeft className="h-4 w-4 text-[#2aa3a4] transition-transform group-hover:-translate-x-0.5" />
          </Button>
          <button
            type="button"
            onClick={() => setNavOpen(true)}
            aria-label="Open Apothecary menu"
            className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#0e4547] bg-[#0e4547]/80 text-[#5fcfcb] transition hover:bg-[#0e4547] lg:hidden"
          >
            <Menu className="h-4 w-4" />
          </button>
          <span className="hidden min-w-0 flex-1 truncate font-display text-lg text-[#5fcfcb] sm:block lg:pl-2">
            {view === "focus"
              ? "Apothecary"
              : view === "rack"
                ? "Your rack"
                : view === "rewards"
                  ? "Drops & badges"
                  : view === "together"
                    ? "Study Together"
                    : "Friends live"}
          </span>

          <div className="flex items-center gap-2">
            {dropsQuery.data && (
              <button
                type="button"
                onClick={() => setView("rewards")}
                aria-label={`${dropsQuery.data.balance} Drops — open Drops & badges`}
                className="drops-chip flex items-center gap-1 rounded-full border border-[#5fcfcb]/30 bg-[#0e4547] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums text-[#9be7e3] transition-all hover:border-[#5fcfcb] active:scale-95"
              >
                <Droplet
                  key={dropsQuery.data.balance}
                  className="h-3.5 w-3.5 fill-[#5fcfcb]/40 text-[#5fcfcb] motion-safe:animate-[drop-bob_2.6s_ease-in-out_infinite]"
                />
                {dropsQuery.data.balance.toLocaleString("en-IN")}
              </button>
            )}
            <Popover open={targetGoalOpen} onOpenChange={setTargetGoalOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  aria-label="Change study target hours for today"
                  className="text-xs font-semibold px-3 py-1 rounded-full bg-[#0e4547] text-[#2aa3a4] border border-[#2aa3a4]/30 hover:border-[#2aa3a4] hover:bg-[#0e4547]/90 active:scale-95 font-mono tabular-nums transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-[#2aa3a4]"
                >
                  ⏱ {todayFocusHours} / {goalHours}h
                </button>
              </PopoverTrigger>
              <PopoverContent
                align="center"
                sideOffset={8}
                className="dark w-60 p-3 rounded-2xl bg-[#072a2b] text-[#f3fbfb] border border-[#0e4547] shadow-2xl z-50 animate-in fade-in zoom-in-95"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-[#2aa3a4]">
                    <span>Today's Target</span>
                    <span className="font-mono text-[#f3fbfb]">{goalHours}h</span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4, 5, 6, 8, 10, 12, 14, 16].map((h) => (
                      <button
                        key={h}
                        type="button"
                        disabled={updatingGoal}
                        onClick={() => handleUpdateGoalHours(h)}
                        className={`py-1.5 rounded-lg text-xs font-mono font-medium transition-all cursor-pointer ${goalHours === h ? "bg-[#2aa3a4] text-[#072a2b] font-bold shadow-sm" : "bg-[#0e4547]/70 text-[#f3fbfb] hover:bg-[#0e4547] hover:text-[#2aa3a4]"}`}
                      >
                        {h}h
                      </button>
                    ))}
                  </div>
                </div>
              </PopoverContent>
            </Popover>
            <AmbiencePopover compact />
            <Button
              variant="outline"
              size="icon"
              aria-label="Share study session"
              onClick={() => setShareCardOpen(true)}
              className="h-8 w-8 text-[#072a2b] bg-[#5fcfcb] hover:bg-[#5fcfcb]/90 border-none shrink-0"
            >
              <Share2 className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      {/* Sidebar: rail on large screens, slide-in drawer on phones */}
      <div
        className={cn(
          "fixed inset-0 z-[55] bg-black/50 backdrop-blur-sm transition-opacity lg:hidden",
          navOpen ? "opacity-100" : "pointer-events-none opacity-0",
        )}
        onClick={() => setNavOpen(false)}
      />
      <aside
        className={cn(
          "fixed bottom-0 left-0 top-0 z-[56] w-64 border-r border-[#0e4547] bg-[#061f20] p-4 pt-5 shadow-2xl transition-transform duration-300 ease-out lg:top-[57px] lg:z-30 lg:w-56 lg:translate-x-0 lg:shadow-none",
          navOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="mb-5 flex items-center justify-between lg:hidden">
          <span className="font-display text-xl text-[#5fcfcb]">Apothecary</span>
          <button
            type="button"
            aria-label="Close menu"
            onClick={() => setNavOpen(false)}
            className="grid h-8 w-8 place-items-center rounded-full bg-[#0e4547] text-[#f3fbfb]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="space-y-1.5">
          {(
            [
              ["focus", "Focus session", Timer],
              ["rack", "Vial rack", FlaskConical],
              ["rewards", "Drops & badges", Droplet],
              ["together", "Study Together", Flame],
              ["friends", "Friends live", Users],
            ] as const
          ).map(([k, label, Icon], i) => (
            <button
              key={k}
              type="button"
              onClick={() => {
                setView(k);
                setNavOpen(false);
              }}
              style={{ animationDelay: `${i * 60}ms` }}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-all duration-300 animate-in fade-in slide-in-from-left-3 fill-mode-both",
                view === k
                  ? "bg-[#5fcfcb] text-[#072a2b] shadow-lg shadow-[#5fcfcb]/20"
                  : "text-[#f3fbfb]/80 hover:translate-x-1 hover:bg-[#0e4547]",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate whitespace-nowrap text-left">{label}</span>
              {k === "rewards" && dropsQuery.data && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                    view === k ? "bg-[#072a2b]/15" : "bg-[#0e4547] text-[#5fcfcb]",
                  )}
                >
                  {dropsQuery.data.balance.toLocaleString("en-IN")}
                </span>
              )}
              {k === "rack" && sessionsQuery.data && (
                <span
                  className={cn(
                    "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                    view === k ? "bg-[#072a2b]/15" : "bg-[#0e4547] text-[#5fcfcb]",
                  )}
                >
                  {sessionsQuery.data.filter((x) => x.status === "completed").length}
                </span>
              )}
            </button>
          ))}
        </nav>
        <div className="pointer-events-none absolute bottom-6 left-0 right-0 flex justify-center opacity-70">
          <ApothecaryFlask
            fillPercent={timerState.isRunning ? 60 : 35}
            durationMinutes={120}
            status="running"
            pouring={timerState.isRunning && !timerState.isPaused}
            size={90}
            showLabels={false}
            skin={equipped}
          />
        </div>
      </aside>

      {view === "rack" && (
        <main
          key="rack"
          className="mx-auto max-w-4xl space-y-4 px-4 py-6 animate-in fade-in slide-in-from-right-4 duration-500 lg:pl-60"
        >
          <ApothecaryRack
            sessions={sessionsQuery.data ?? []}
            skin={equipped}
            goldCork={goldCork}
            full
          />
        </main>
      )}
      {view === "rewards" && (
        <main
          key="rewards"
          className="mx-auto max-w-3xl px-4 py-6 animate-in fade-in slide-in-from-right-4 duration-500 lg:pl-60"
        >
          <ApothecaryRewards drops={dropsQuery.data} equipped={equipped} />
        </main>
      )}
      {(view === "together" || view === "friends") && user && (
        <main
          key={view}
          className="mx-auto max-w-4xl px-4 py-6 animate-in fade-in slide-in-from-right-4 duration-500 lg:pl-60"
        >
          <div className="rounded-3xl bg-background p-4 text-foreground shadow-2xl shadow-black/30 sm:p-6">
            {view === "together" ? (
              <StudyTogetherView
                currentUserId={user.id}
                userCollege={profileQ.data?.college ?? null}
                onBackToTimer={() => setView("focus")}
              />
            ) : (
              <StudyBuddiesTab currentUserId={user.id} />
            )}
          </div>
        </main>
      )}
      <main
        key="focus"
        className={cn(
          "mx-auto max-w-xl px-4 py-6 space-y-6 animate-in fade-in duration-500",
          view !== "focus" && "hidden",
        )}
      >

        {/* Timer container card */}
        <div className="rounded-3xl border border-[#0e4547] bg-[#072a2b] p-6 shadow-2xl flex flex-col items-center">
          {/* Pause warning banner */}
          {timerState.isPaused && (
            <div className="w-full mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                Paused · {Math.floor(pauseSecondsLeft / 60)}m {pauseSecondsLeft % 60}s left ·{" "}
                {pausesLeft} pause{pausesLeft === 1 ? "" : "s"} left
              </span>
              <Button
                size="sm"
                onClick={resumeTimer}
                className="h-6 px-2 text-[11px] bg-amber-500 text-black font-bold hover:bg-amber-400"
              >
                Resume
              </Button>
            </div>
          )}

          {/* Grace Period banner */}
          {isWithinGracePeriod && (
            <div className="w-full mb-4 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 font-medium">
                <RotateCcw className="h-4 w-4 text-emerald-400 animate-spin" />
                Cancel cleanly without cracking vial ({graceSecondsRemaining}s left)
              </span>
              <Button
                size="sm"
                variant="destructive"
                onClick={cancelGracefully}
                className="h-6 px-2 text-[11px] font-bold"
              >
                Cancel Clean
              </Button>
            </div>
          )}

          {/* Circular Ring Timer */}
          <div
            className="relative select-none touch-none cursor-pointer my-2"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
          >
            <svg
              ref={ringRef}
              width={280}
              height={280}
              viewBox="0 0 280 280"
              className="transform -rotate-90 pointer-events-auto"
            >
              {/* Background track circle */}
              <circle
                cx={140}
                cy={140}
                r={ringRadius}
                fill="none"
                stroke="#0e4547"
                strokeWidth={12}
                strokeLinecap="round"
              />

              {/* Active progress arc */}
              <circle
                cx={140}
                cy={140}
                r={ringRadius}
                fill="none"
                stroke="#5fcfcb"
                strokeWidth={12}
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
                style={{
                  transition: "stroke-dashoffset 900ms cubic-bezier(.2,.8,.2,1)",
                  filter: timerState.isRunning
                    ? "drop-shadow(0 0 6px rgba(95,207,203,0.55))"
                    : undefined,
                }}
              />
              {/* Breathing halo while a session runs */}
              {timerState.isRunning && !timerState.isPaused && (
                <circle
                  cx={140}
                  cy={140}
                  r={ringRadius - 20}
                  fill="none"
                  stroke="#5fcfcb"
                  strokeOpacity="0.18"
                  strokeWidth={1.5}
                  strokeDasharray="2 10"
                >
                  <animateTransform
                    attributeName="transform"
                    type="rotate"
                    from="0 140 140"
                    to="360 140 140"
                    dur="40s"
                    repeatCount="indefinite"
                  />
                  <animate
                    attributeName="stroke-opacity"
                    values="0.08;0.3;0.08"
                    dur="4s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}

              {/* Thumb knob locked on the leading tip of the yellow arc */}
              <circle
                cx={thumbX}
                cy={thumbY}
                r={12}
                fill="#5fcfcb"
                stroke="#072a2b"
                strokeWidth={3}
                className={
                  timerState.isRunning
                    ? "shadow-lg pointer-events-none"
                    : "cursor-grab active:cursor-grabbing shadow-lg"
                }
              />
              {timerState.isRunning && !timerState.isPaused && (
                <circle
                  cx={thumbX}
                  cy={thumbY}
                  r={12}
                  fill="none"
                  stroke="#5fcfcb"
                  strokeWidth={2}
                  pointerEvents="none"
                >
                  <animate attributeName="r" values="12;22" dur="1.8s" repeatCount="indefinite" />
                  <animate
                    attributeName="stroke-opacity"
                    values="0.7;0"
                    dur="1.8s"
                    repeatCount="indefinite"
                  />
                </circle>
              )}
            </svg>

            {/* Inner Alembic Flask & Time Display */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center">
              <button
                type="button"
                onClick={openCabinet}
                aria-label="Open the vial cabinet"
                title="Choose your vial"
                className="pointer-events-auto rounded-full transition-transform duration-300 hover:scale-105 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5fcfcb]"
              >
              <ApothecaryFlask
                fillPercent={
                  timerState.isRunning
                    ? isPomodoro
                      ? Math.min(
                          100,
                          Math.floor(
                            (timerState.elapsedSeconds / Math.max(1, timerState.targetSeconds)) *
                              100,
                          ),
                        )
                      : Math.min(100, 15 + Math.floor((timerState.elapsedSeconds / 3600) * 85))
                    : 15
                }
                durationMinutes={currentDurationMinutes}
                status="running"
                pouring={timerState.isRunning && !timerState.isPaused}
                size={96}
                showLabels={false}
                skin={equipped}
                goldCork={goldCork}
              />
              </button>

              <div className="font-mono text-3xl font-bold tracking-tight text-[#f3fbfb] mt-1">
                {timerState.isRunning
                  ? formatFocusDuration(displaySeconds)
                  : openEnded
                    ? "∞"
                    : `${ringMinutes}m`}
              </div>
              {(timerState.isRunning ? !isPomodoro : openEnded) && (
                <div className="mt-0.5 text-[10px] font-semibold uppercase tracking-widest text-[#f3fbfb]/55">
                  {timerState.isRunning ? "Recording" : "No fixed time"}
                </div>
              )}

              <div className="text-[11px] font-semibold text-[#5fcfcb] uppercase tracking-wider mt-0.5 max-w-[140px] truncate">
                {subjectLabel(selectedSubject)}
              </div>
            </div>
          </div>

          {/* Preset Duration Buttons (15m, 25m, 45m, 60m, 90m, 120m, 180m) */}
          {!timerState.isRunning && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 mt-4">
              {PRESET_DURATIONS.map((dur) => (
                <button
                  key={dur}
                  type="button"
                  onClick={() => {
                    setOpenEnded(false);
                    setRingMinutes(dur);
                    setTargetMinutes(dur);
                  }}
                  className={`h-7 px-2.5 rounded-full text-xs font-semibold transition-all ${
                    !openEnded && ringMinutes === dur
                      ? "bg-[#5fcfcb] text-[#072a2b] font-bold shadow-md scale-105"
                      : "bg-[#0e4547] text-[#f3fbfb]/80 hover:bg-[#127a7c] hover:text-[#f3fbfb]"
                  }`}
                >
                  {dur}m
                </button>
              ))}
            </div>
          )}

          {/* No fixed time: open-ended session that just records how long you study */}
          {!timerState.isRunning && (
            <button
              type="button"
              aria-pressed={openEnded}
              onClick={() => setOpenEnded((v) => !v)}
              className={cn(
                "group mt-3 flex h-9 items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-all duration-300 active:scale-95",
                openEnded
                  ? "border-[#5fcfcb] bg-[#5fcfcb] text-[#072a2b] shadow-lg shadow-[#5fcfcb]/25"
                  : "border-[#5fcfcb]/40 bg-transparent text-[#5fcfcb] hover:border-[#5fcfcb] hover:bg-[#5fcfcb]/10",
              )}
            >
              <Timer
                className={cn(
                  "h-3.5 w-3.5 transition-transform duration-500",
                  openEnded ? "rotate-[360deg]" : "group-hover:rotate-12",
                )}
              />
              No fixed time
              {openEnded && <Check className="h-3.5 w-3.5 animate-in zoom-in" />}
            </button>
          )}
          {!timerState.isRunning && openEnded && (
            <p className="mt-2 text-center text-[11px] text-[#f3fbfb]/55 animate-in fade-in">
              The clock just records your study time. Stop whenever you're done.
            </p>
          )}

          {/* Subject picker */}
          {!timerState.isRunning && (
            <div className="w-full mt-5 space-y-1.5">
              <Label className="text-xs font-semibold text-[#f3fbfb]/80">Focus Subject</Label>
              <Popover open={subjectOpen} onOpenChange={setSubjectOpen}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className="flex h-10 w-full items-center justify-between rounded-xl border border-[#0e4547] bg-[#0e4547]/60 px-3 text-xs font-semibold text-[#f3fbfb] outline-none transition hover:border-[#5fcfcb]/60 focus-visible:border-[#5fcfcb]"
                  >
                    {subjectLabel(selectedSubject)}
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 text-[#5fcfcb] transition-transform duration-300",
                        subjectOpen && "rotate-180",
                      )}
                    />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  align="start"
                  sideOffset={6}
                  className="dark z-[60] max-h-72 w-[var(--radix-popover-trigger-width)] overflow-y-auto rounded-2xl border border-[#0e4547] bg-[#072a2b] p-1.5 text-[#f3fbfb] shadow-2xl"
                >
                  {SUBJECT_ORDER.map((sub, i) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => {
                        setSelectedSubjectState(sub);
                        setSubject(sub);
                        setSubjectOpen(false);
                      }}
                      style={{ animationDelay: `${Math.min(i, 12) * 18}ms` }}
                      className={cn(
                        "flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition animate-in fade-in slide-in-from-top-1 fill-mode-both",
                        sub === selectedSubject
                          ? "bg-[#5fcfcb] font-bold text-[#072a2b]"
                          : "hover:bg-[#0e4547]",
                      )}
                    >
                      {subjectLabel(sub)}
                      {sub === selectedSubject && <Check className="h-3.5 w-3.5" />}
                    </button>
                  ))}
                </PopoverContent>
              </Popover>
            </div>
          )}

          {/* Action Button Row */}
          <div className="w-full mt-6">
            {!timerState.isRunning ? (
              <Button
                size="lg"
                onClick={() => setSetupModalOpen(true)}
                className="w-full bg-[#5fcfcb] text-[#072a2b] font-bold text-sm hover:bg-[#5fcfcb]/90 shadow-xl gap-2"
              >
                <Play className="h-4 w-4 fill-[#072a2b]" />{" "}
                {openEnded ? "Start open session" : `Start ${ringMinutes}m Focus Session`}
              </Button>
            ) : (
              <div className="grid grid-cols-2 gap-2.5">
                {timerState.isPaused ? (
                  <Button
                    size="default"
                    onClick={resumeTimer}
                    className="bg-[#5fcfcb] text-[#072a2b] font-bold text-xs hover:bg-[#5fcfcb]/90 gap-1.5"
                  >
                    <Play className="h-3.5 w-3.5 fill-[#072a2b]" /> Resume
                  </Button>
                ) : (
                  <Button
                    size="default"
                    onClick={pauseTimer}
                    disabled={pausesLeft === 0}
                    className="bg-[#0e4547] text-[#f3fbfb] font-semibold text-xs hover:bg-[#127a7c] gap-1.5 disabled:opacity-50"
                  >
                    <Pause className="h-3.5 w-3.5" />{" "}
                    {pausesLeft === 0 ? "No pauses left" : `Pause (${pausesLeft} left)`}
                  </Button>
                )}
                <Button
                  size="default"
                  variant="ghost"
                  onClick={isWithinGracePeriod ? cancelGracefully : giveUpSession}
                  className="border border-rose-400/30 text-rose-200 hover:bg-rose-950/40 hover:text-rose-100 text-xs font-semibold"
                >
                  {isWithinGracePeriod ? "Cancel" : "Give up"}
                </Button>
                {!isPomodoro && (
                  <Button
                    size="default"
                    onClick={() => void completeSession()}
                    disabled={timerState.elapsedSeconds < 10}
                    className="col-span-2 gap-1.5 bg-[#5fcfcb] text-xs font-bold text-[#072a2b] hover:bg-[#5fcfcb]/90"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Finish &amp; seal ·{" "}
                    {formatFocusDuration(timerState.elapsedSeconds)}
                  </Button>
                )}
                <p className="col-span-2 mt-1 text-center text-[11px] text-[#f3fbfb]/55">
                  {isPomodoro
                    ? "Your vial seals itself when the timer ends. Giving up cracks it."
                    : "No fixed time — tap Finish & seal when you're done. Giving up cracks it."}
                </p>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Setup modal before starting timer */}
      <Dialog open={setupModalOpen} onOpenChange={setSetupModalOpen}>
        <DialogContent className="dark max-w-sm bg-[#072a2b] border border-[#0e4547] text-[#f3fbfb] p-6 shadow-2xl">
          <DialogHeader className="text-left pb-3 border-b border-[#0e4547]">
            <DialogTitle className="text-[#5fcfcb] font-display text-lg flex items-center gap-2">
              <Sparkles className="h-5 w-5" /> Session Intent
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2 text-xs">
            <div>
              <Label className="text-xs font-semibold text-[#f3fbfb]">
                Session Title (Optional)
              </Label>
              <Input
                value={sessionTitle}
                onChange={(e) => setSessionTitle(e.target.value)}
                placeholder="e.g. Pathology Neoplasia Deep Dive"
                className="mt-1 h-9 text-xs bg-[#0e4547]/60 border-[#0e4547] text-[#f3fbfb]"
                maxLength={60}
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-[#f3fbfb]">Session Goal / Intent</Label>
              <Input
                value={sessionGoal}
                onChange={(e) => setSessionGoal(e.target.value)}
                placeholder="e.g. Master staging & 50 PYQs"
                className="mt-1 h-9 text-xs bg-[#0e4547]/60 border-[#0e4547] text-[#f3fbfb]"
                maxLength={100}
              />
            </div>

            <Button
              onClick={handleConfirmStart}
              className="w-full bg-[#5fcfcb] text-[#072a2b] font-bold text-xs hover:bg-[#5fcfcb]/90 shadow-lg mt-2"
            >
              {openEnded ? "Begin open session" : `Begin ${ringMinutes}m Session`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Level-up / badge celebration */}
      {celebrate && celebrate.kind !== "gain" && (
        <div
          className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-6 backdrop-blur-sm animate-in fade-in"
          onClick={() => setCelebrate(null)}
        >
          <div className="level-burst relative w-full max-w-xs overflow-hidden rounded-3xl border border-[#5fcfcb]/50 bg-gradient-to-b from-[#0e4c4e] to-[#072a2b] p-6 text-center shadow-2xl shadow-[#5fcfcb]/30">
            {Array.from({ length: 14 }).map((_, i) => (
              <span
                key={i}
                className="drop-fall absolute h-2 w-2 rounded-full"
                style={{
                  left: `${(i * 37) % 100}%`,
                  top: `${(i * 23) % 60}%`,
                  background: i % 2 ? "#5fcfcb" : "#fde047",
                  animationDelay: `${i * 60}ms`,
                }}
              />
            ))}
            <div className="relative text-5xl">
              {celebrate.kind === "badge" ? celebrate.badge.emoji : "⚗️"}
            </div>
            <p className="relative mt-3 text-xs font-bold uppercase tracking-widest text-[#5fcfcb]">
              {celebrate.kind === "badge" ? "Badge unlocked" : "Level up"}
            </p>
            <p className="relative mt-1 font-display text-3xl text-[#f3fbfb]">
              {celebrate.kind === "badge" ? celebrate.badge.name : `Level ${celebrate.level}`}
            </p>
            <p className="relative mt-1 text-xs text-[#f3fbfb]/70">
              {celebrate.kind === "badge"
                ? celebrate.badge.text
                : `You're now a ${levelTitle(celebrate.level)}.`}
            </p>
            <Button
              onClick={() => setCelebrate(null)}
              className="relative mt-5 w-full bg-[#5fcfcb] font-bold text-[#072a2b] hover:bg-[#5fcfcb]/90"
            >
              Brilliant
            </Button>
          </div>
        </div>
      )}

      {/* Shareable Study Card Dialog */}
      {shareCardOpen && (
        <ShareableStudyCard
          onClose={() => setShareCardOpen(false)}
          todayFocusHours={parseFloat(todayFocusHours)}
          sealedVialsCount={
            (sessionsQuery.data ?? []).filter((s) => s.status === "completed").length
          }
          currentSubject={selectedSubject}
        />
      )}
    </div>
  );
}
