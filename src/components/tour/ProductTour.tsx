import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Sparkles, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";

/**
 * A guided first-run tour of Home. Every student sees it once (new and existing accounts),
 * remembered on the device and on the account so it never repeats elsewhere. It can be skipped
 * at any step and replayed from the account menu.
 */
export const TOUR_VERSION = "v1";
const META_KEY = `elixir_tour_${TOUR_VERSION}`;
const localKey = (uid: string) => `elixir-tour-${TOUR_VERSION}:${uid}`;
export const REPLAY_TOUR_EVENT = "elixir:replay-tour";

type Step = { target?: string; title: string; body: string };

const STEPS: Step[] = [
  {
    title: "Welcome to Elixir",
    body: "A quick 60-second walk through everything on your Home screen. You can skip at any time.",
  },
  {
    target: "focus",
    title: "Your focus goal",
    body: "Track today's study hours. Tap it to open the Apothecary — a focus timer where every session fills a vial and earns Drops.",
  },
  {
    target: "quick",
    title: "Quick actions",
    body: "Your to-do list with smart suggestions, Elixir AI for doubts, and alarms that wake you up for study.",
  },
  {
    target: "graphite",
    title: "Graphite",
    body: "Handwritten notebooks, books and PDFs with Apple Pencil support, stickers, page overview and flashcards.",
  },
  {
    target: "streak",
    title: "Daily streak",
    body: "Answer your daily goal of questions to keep the flame alive. Tap to see your progress and learning timeline.",
  },
  {
    target: "blitz",
    title: "Beat the Clock",
    body: "A daily timed challenge. Race the clock and see where you rank.",
  },
  {
    target: "qotd",
    title: "Question of the day",
    body: "One hand-picked question every day, with an explanation you can listen to.",
  },
  {
    target: "tools",
    title: "Revision tools",
    body: "Bookmarks, your Mistake vault and Sticky notes — everything you saved while practising.",
  },
  {
    target: "nav-quizzes",
    title: "Quizzes",
    body: "Every subject, chapter, previous year paper and image-based question bank lives here.",
  },
  {
    target: "nav-tests",
    title: "Tests",
    body: "Timed mock tests, results and your auto-updating Mistake notebook.",
  },
  {
    target: "nav-progress",
    title: "Progress",
    body: "Streak goals, focus habits and a day-by-day timeline of what you studied.",
  },
  {
    target: "account",
    title: "Your account",
    body: "Profile, plans, appearance and help. You can replay this tour from here any time.",
  },
  {
    title: "You're all set",
    body: "Start with a subject in Quizzes or today's Question of the day. Happy studying!",
  },
];

const done = (uid: string, meta: Record<string, unknown> | undefined) => {
  if (meta?.[META_KEY]) return true;
  try {
    return localStorage.getItem(localKey(uid)) === "1";
  } catch {
    return false;
  }
};

function findTarget(name?: string): HTMLElement | null {
  if (!name) return null;
  const all = Array.from(document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`));
  return all.find((el) => el.offsetWidth > 0 && el.offsetHeight > 0) ?? null;
}

export function ProductTour({
  userId,
  meta,
  enabled,
}: {
  userId: string;
  meta: Record<string, unknown> | undefined;
  enabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const [vp, setVp] = useState({ w: 0, h: 0 });
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(180);

  // The steps whose target is on screen right now (features can be switched off by admins).
  const [steps, setSteps] = useState<Step[]>(STEPS);

  const start = useCallback(() => {
    setSteps(STEPS.filter((s) => !s.target || findTarget(s.target)));
    setI(0);
    setOpen(true);
  }, []);

  useEffect(() => {
    if (!enabled || done(userId, meta)) return;
    // Let Home finish its entrance animations first.
    const t = window.setTimeout(start, 1200);
    return () => window.clearTimeout(t);
  }, [enabled, userId, meta, start]);

  useEffect(() => {
    const replay = () => start();
    window.addEventListener(REPLAY_TOUR_EVENT, replay);
    return () => window.removeEventListener(REPLAY_TOUR_EVENT, replay);
  }, [start]);

  const finish = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(localKey(userId), "1");
    } catch {
      /* private mode */
    }
    void supabase.auth.updateUser({ data: { [META_KEY]: new Date().toISOString() } }).catch(() => undefined);
  }, [userId]);

  const step = steps[i];
  const last = i === steps.length - 1;
  function next() {
    if (last) finish();
    else setI((x) => Math.min(steps.length - 1, x + 1));
  }

  // Keep the spotlight glued to its target while scrolling or resizing.
  useLayoutEffect(() => {
    if (!open) return;
    const el = findTarget(step?.target);
    const measure = () => {
      setVp({ w: window.innerWidth, h: window.innerHeight });
      setRect(el ? el.getBoundingClientRect() : null);
    };
    if (el) {
      const r = el.getBoundingClientRect();
      const fits = r.top >= 80 && r.bottom <= window.innerHeight - 200;
      if (!fits) el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    measure();
    let raf = 0;
    const loop = () => {
      measure();
      raf = requestAnimationFrame(loop);
    };
    // Track for the length of the smooth scroll, then on scroll/resize only.
    raf = requestAnimationFrame(loop);
    const stop = window.setTimeout(() => cancelAnimationFrame(raf), 700);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(stop);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [open, i, step?.target]);

  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [i, open, vp.w]);

  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
      if (e.key === "ArrowRight" || e.key === "Enter") next();
      if (e.key === "ArrowLeft") setI((x) => Math.max(0, x - 1));
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (!open || !step || typeof document === "undefined") return null;

  const pad = 8;
  const hole = rect
    ? {
        left: rect.left - pad,
        top: rect.top - pad,
        width: rect.width + pad * 2,
        height: rect.height + pad * 2,
      }
    : null;
  const cardW = Math.min(360, vp.w - 24);
  let cardStyle: React.CSSProperties;
  if (!hole) {
    cardStyle = { left: (vp.w - cardW) / 2, top: Math.max(24, (vp.h - cardH) / 2), width: cardW };
  } else {
    const below = hole.top + hole.height + 14;
    const above = hole.top - 14 - cardH;
    const top =
      below + cardH <= vp.h - 12 ? below : above >= 12 ? above : Math.max(12, vp.h - cardH - 12);
    const left = Math.min(Math.max(12, hole.left + hole.width / 2 - cardW / 2), vp.w - cardW - 12);
    cardStyle = { left, top, width: cardW };
  }

  return createPortal(
    <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label="App tour">
      {/* Dim everything except the spotlight. */}
      <div
        className={cn(
          "tour-hole pointer-events-none absolute rounded-2xl transition-all duration-500 ease-[cubic-bezier(.2,.8,.2,1)]",
          !hole && "opacity-0",
        )}
        style={
          hole
            ? { ...hole, boxShadow: "0 0 0 9999px rgba(3,22,23,0.72)" }
            : { left: vp.w / 2, top: vp.h / 2, width: 0, height: 0, boxShadow: "0 0 0 9999px rgba(3,22,23,0.72)" }
        }
      />
      {!hole && <div className="absolute inset-0 bg-[rgba(3,22,23,0.72)] animate-in fade-in duration-300" />}
      {/* Clicks outside the card do nothing (so nothing opens by accident). */}
      <div className="absolute inset-0" />
      <div
        ref={cardRef}
        key={i}
        className="tour-card absolute overflow-hidden rounded-2xl border border-[#2aa3a4]/40 bg-[#072a2b] p-5 text-[#f3fbfb] shadow-2xl shadow-black/40 transition-[left,top] duration-500 ease-[cubic-bezier(.2,.8,.2,1)]"
        style={cardStyle}
      >
        <span aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-32 w-32 rounded-full bg-[#5fcfcb]/20 blur-2xl" />
        <div className="relative flex items-start justify-between gap-3">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[#5fcfcb]">
            <Sparkles className="h-3.5 w-3.5" /> Tour · {i + 1} of {steps.length}
          </p>
          <button
            onClick={finish}
            className="-m-1 grid h-7 w-7 place-items-center rounded-full text-white/60 transition-colors hover:bg-white/10 hover:text-white"
            aria-label="Close tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <h2 className="relative mt-2 font-display text-2xl leading-tight">{step.title}</h2>
        <p className="relative mt-1.5 text-sm leading-relaxed text-white/80">{step.body}</p>
        <div className="relative mt-4 flex gap-1">
          {steps.map((_, k) => (
            <span
              key={k}
              className={cn(
                "h-1 flex-1 rounded-full transition-colors duration-500",
                k <= i ? "bg-[#5fcfcb]" : "bg-white/15",
              )}
            />
          ))}
        </div>
        <div className="relative mt-4 flex items-center justify-between gap-2">
          {last ? (
            <span />
          ) : (
            <button
              onClick={finish}
              className="rounded-full px-3 py-2 text-xs font-semibold text-white/70 transition-colors hover:bg-white/10 hover:text-white"
            >
              Skip tour
            </button>
          )}
          <div className="flex items-center gap-2">
            {i > 0 && (
              <button
                onClick={() => setI((x) => x - 1)}
                className="grid h-9 w-9 place-items-center rounded-full border border-white/15 text-white/80 transition-all hover:bg-white/10 active:scale-95"
                aria-label="Previous step"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            )}
            <button
              onClick={next}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#5fcfcb] px-4 py-2 text-sm font-semibold text-[#072a2b] shadow transition-all hover:brightness-105 active:scale-95"
            >
              {last ? "Start studying" : i === 0 ? "Show me" : "Next"}
              {!last && <ArrowRight className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
