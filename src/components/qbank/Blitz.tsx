import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Timer, Trophy, Zap } from "lucide-react";
import { useOnline } from "@/lib/offline";
import { BLITZ_SIZE, BLITZ_TIMER, fetchBlitzRank } from "@/lib/blitz";
import { cn } from "@/lib/utils";

function untilMidnight(now: Date) {
  const end = new Date(now);
  end.setHours(24, 0, 0, 0);
  const mins = Math.max(0, Math.round((end.getTime() - now.getTime()) / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** Animated stopwatch: the ring fills to today's score once played. */
function Stopwatch({ ratio, played }: { ratio: number; played: boolean }) {
  const offset = 220 - 220 * (played ? Math.max(0.04, ratio) : 1);
  return (
    <svg viewBox="0 0 100 108" className="h-full w-full drop-shadow-xl" aria-hidden>
      <rect x="42" y="2" width="16" height="9" rx="3" fill="#fbbf24" />
      <rect x="47" y="9" width="6" height="8" fill="#fbbf24" />
      <path d="M80 24 l7 -7" stroke="#fbbf24" strokeWidth="6" strokeLinecap="round" />
      <circle cx="50" cy="54" r="40" fill="#fbfdfd" />
      <circle cx="50" cy="54" r="35" fill="none" stroke="rgba(11,58,60,.12)" strokeWidth="6" />
      <circle
        cx="50" cy="54" r="35" fill="none" stroke={played ? "#178C8E" : "#f59e0b"} strokeWidth="6"
        strokeLinecap="round" transform="rotate(-90 50 54)" className="btc-ring"
        style={{ ["--btc-offset" as string]: offset }}
      />
      {Array.from({ length: 12 }, (_, i) => (
        <line key={i} x1="50" y1="23" x2="50" y2={i % 3 ? 26 : 28} stroke="#0b3a3c" strokeWidth={i % 3 ? 1.2 : 2} transform={`rotate(${i * 30} 50 54)`} />
      ))}
      <line x1="50" y1="54" x2="50" y2="31" stroke="#0b3a3c" strokeWidth="3" strokeLinecap="round" className={played ? "" : "btc-hand-fast"} />
      <line x1="50" y1="54" x2="66" y2="54" stroke="#178C8E" strokeWidth="3" strokeLinecap="round" className={played ? "" : "btc-hand"} />
      <circle cx="50" cy="54" r="4" fill="#f59e0b" />
    </svg>
  );
}

export function BlitzCard({ day, loading, onStart }: { day: string; loading: boolean; onStart: () => void }) {
  const rank = useQuery({ queryKey: ["blitz-rank", day], queryFn: () => fetchBlitzRank(day) });
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setNow(new Date()), 30_000); return () => clearInterval(id); }, []);
  const played = !!rank.data;
  const canStart = !played && !rank.isLoading;
  const Wrapper = canStart ? "button" : "div";
  return (
    <Wrapper
      {...(canStart ? { type: "button" as const, onClick: onStart, disabled: loading } : {})}
      className={cn(
        "group relative flex w-full items-center gap-4 overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#0b3a3c] via-[#123f3a] to-[#7a4a12] p-5 text-left text-white shadow-lg shadow-black/20 transition-all duration-300 animate-in fade-in slide-in-from-bottom-3 sm:p-6",
        canStart && "hover:-translate-y-0.5 hover:shadow-xl active:scale-[0.99] disabled:opacity-80",
      )}
    >
      <span className="pointer-events-none absolute -left-10 -bottom-16 h-48 w-48 rounded-full bg-amber-400/20 blur-3xl transition-transform duration-700 group-hover:scale-125" />
      <span className="pointer-events-none absolute right-24 top-3 h-2 w-2 rounded-full bg-amber-300 btc-spark" />
      <span className="pointer-events-none absolute right-10 bottom-6 h-1.5 w-1.5 rounded-full bg-[#5fcfcb] btc-spark [animation-delay:-1.2s]" />
      <span className="relative min-w-0 flex-1">
        <span className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-amber-300 ring-1 ring-white/15">
          <Zap className="h-3 w-3" /> Daily challenge
        </span>
        <span className="block font-display text-3xl leading-none sm:text-4xl">Beat the Clock</span>
        <span className="mt-3 flex flex-wrap gap-1.5">
          {played ? (
            <>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold"><Trophy className="h-3 w-3 text-amber-300" />{rank.data!.my_score}/{BLITZ_SIZE} today</span>
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold">#{rank.data!.my_rank} of {rank.data!.players}</span>
            </>
          ) : (
            <>
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold">{BLITZ_SIZE} questions</span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold"><Timer className="h-3 w-3" />{BLITZ_TIMER}s</span>
              <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold">Same set for everyone</span>
            </>
          )}
        </span>
        {played ? (
          <span className="mt-4 block text-sm text-white/75">New set in {untilMidnight(now)}</span>
        ) : (
          <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-amber-400 px-4 py-2 text-sm font-semibold text-[#3b2405] shadow transition-transform group-hover:translate-x-1">
            {loading ? "Loading…" : rank.isLoading ? "Checking…" : "Start the challenge"} <ArrowRight className="h-4 w-4" />
          </span>
        )}
      </span>
      <span className="relative mr-1 hidden h-32 w-28 shrink-0 transition-transform duration-500 group-hover:rotate-6 min-[360px]:block sm:h-36 sm:w-32">
        <Stopwatch ratio={played ? rank.data!.my_score / BLITZ_SIZE : 0} played={played} />
      </span>
    </Wrapper>
  );
}

export function BlitzRankLine({ day }: { day: string }) {
  const online = useOnline();
  const rank = useQuery({ queryKey: ["blitz-rank", day], queryFn: () => fetchBlitzRank(day), enabled: online, refetchInterval: (q) => (q.state.data ? false : 1500) });
  if (!online && !rank.data) return <p className="mt-4 text-sm text-muted-foreground">Your rank will appear once you're back online.</p>;
  if (!rank.data) return <p className="mt-4 text-sm text-muted-foreground">Calculating your rank…</p>;
  return (
    <p className="mt-4 rounded-lg bg-secondary px-4 py-3 font-display text-xl text-primary">
      You ranked #{rank.data.my_rank} of {rank.data.players} today
    </p>
  );
}
