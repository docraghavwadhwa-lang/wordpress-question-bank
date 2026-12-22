// Home quick-action pill for the alarm clock: shows the next alarm and wiggles when one is close.
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlarmClock } from "lucide-react";
import { loadAlarms, loadSnoozes, nextRing } from "@/lib/alarms";
import { cn } from "@/lib/utils";

export function HomeAlarmPill({ delay = 0 }: { delay?: number }) {
  const [next, setNext] = useState<Date | null>(null);
  useEffect(() => {
    const load = () => {
      const now = new Date();
      const times = [
        ...loadAlarms().map((a) => nextRing(a, now)),
        ...loadSnoozes().map((z) => (z.at > now.getTime() ? new Date(z.at) : null)),
      ].filter((d): d is Date => !!d);
      setNext(times.sort((a, b) => a.getTime() - b.getTime())[0] ?? null);
    };
    load();
    window.addEventListener("elixir-alarms", load);
    const i = window.setInterval(load, 30_000);
    return () => {
      window.removeEventListener("elixir-alarms", load);
      window.clearInterval(i);
    };
  }, []);
  const soon = next ? next.getTime() - Date.now() < 60 * 60_000 : false;
  const label = next
    ? next.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) +
      (next.toDateString() === new Date().toDateString() ? "" : ` ${next.toLocaleDateString("en-IN", { weekday: "short" })}`)
    : "Set alarm";
  return (
    <Link to="/alarms" className="home-pill" style={{ animationDelay: `${delay}ms` }} aria-label={next ? `Next alarm ${label}` : "Alarms"}>
      <span className="home-pill-icon">
        <AlarmClock className={cn("h-3.5 w-3.5", next && "motion-safe:animate-[alarm-tilt_2.8s_ease-in-out_infinite]", soon && "motion-safe:animate-[wiggle_0.5s_ease-in-out_infinite]")} />
      </span>
      <span className="flex items-center gap-1.5">
        {next && <span className={cn("h-1.5 w-1.5 rounded-full", soon ? "bg-amber-400 animate-pulse" : "bg-[#178C8E]")} />}
        {next ? `Alarm ${label}` : "Alarms"}
      </span>
    </Link>
  );
}
