// Wake-up missions: a short task to finish before a ringing alarm switches off.
import { useEffect, useMemo, useState } from "react";
import { Check, Loader2, X } from "lucide-react";
import { fetchRandomTestQuestions, type TestQuestion } from "@/lib/tests";
import type { WakeMission } from "@/lib/alarms";
import { cn } from "@/lib/utils";

/* ---------- Math ---------- */
export type Sum = { text: string; answer: number };
export function makeSum(level: number, rand = Math.random): Sum {
  const r = (a: number, b: number) => a + Math.floor(rand() * (b - a + 1));
  switch (Math.max(1, Math.min(5, level))) {
    case 1: {
      const a = r(2, 20),
        b = r(2, 20);
      return { text: `${a} + ${b}`, answer: a + b };
    }
    case 2: {
      const a = r(12, 60),
        b = r(12, 40);
      return rand() < 0.5
        ? { text: `${a} + ${b}`, answer: a + b }
        : { text: `${a + b} − ${b}`, answer: a };
    }
    case 3: {
      const a = r(3, 12),
        b = r(3, 12),
        c = r(5, 40);
      return { text: `${a} × ${b} + ${c}`, answer: a * b + c };
    }
    case 4: {
      const a = r(12, 30),
        b = r(4, 12),
        c = r(10, 90);
      return { text: `${a} × ${b} − ${c}`, answer: a * b - c };
    }
    default: {
      const a = r(110, 480),
        b = r(110, 480),
        c = r(6, 15),
        d = r(6, 15);
      return { text: `${a} + ${b} + ${c} × ${d}`, answer: a + b + c * d };
    }
  }
}
export const LEVEL_NAMES = ["Very easy", "Easy", "Normal", "Hard", "Very hard"];

/* ---------- Colour tiles ---------- */
/** Grid size and number of lit tiles for a difficulty level. */
export function tileSpec(level: number) {
  const l = Math.max(1, Math.min(5, level));
  return { size: l <= 2 ? 4 : 5, lit: [3, 5, 6, 8, 10][l - 1]! };
}
export function makeTiles(level: number, rand = Math.random) {
  const { size, lit } = tileSpec(level);
  const s = new Set<number>();
  while (s.size < lit) s.add(Math.floor(rand() * size * size));
  return { size, lit: s };
}

function Dots({ total, done }: { total: number; done: number }) {
  return (
    <div className="flex justify-center gap-1.5" aria-label={`${done} of ${total} done`}>
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            "h-1.5 rounded-full transition-all duration-500",
            i < done ? "w-6 bg-[#5fcfcb]" : i === done ? "w-6 bg-white/40" : "w-1.5 bg-white/20",
          )}
        />
      ))}
    </div>
  );
}

function MathMission({ m, onDone }: { m: WakeMission; onDone: () => void }) {
  const [done, setDone] = useState(0);
  const [sum, setSum] = useState(() => makeSum(m.level));
  const [val, setVal] = useState("");
  const [shake, setShake] = useState(false);
  const submit = () => {
    if (Number(val) === sum.answer) {
      if (done + 1 >= m.count) return onDone();
      setDone(done + 1);
      setSum(makeSum(m.level));
      setVal("");
    } else {
      setShake(true);
      setVal("");
      window.setTimeout(() => setShake(false), 400);
    }
  };
  const key = (k: string) => {
    if (k === "del") setVal((v) => v.slice(0, -1));
    else if (k === "ok") submit();
    else if (k === "-") setVal((v) => (v.startsWith("-") ? v.slice(1) : `-${v}`));
    else setVal((v) => (v.length < 6 ? v + k : v));
  };
  return (
    <div className="space-y-5">
      <Dots total={m.count} done={done} />
      <div key={done} className="text-center animate-in fade-in slide-in-from-right-4 duration-300">
        <p className="font-mono text-4xl font-bold tabular-nums text-white sm:text-5xl">
          {sum.text} =
        </p>
        <p
          className={cn(
            "mx-auto mt-4 flex h-14 w-40 items-center justify-center rounded-2xl border-2 border-[#5fcfcb]/60 bg-white/5 font-mono text-3xl font-bold tabular-nums text-[#5fcfcb]",
            shake && "animate-[quiz-shake_.4s_ease-in-out] border-rose-400 text-rose-300",
          )}
        >
          {val || <span className="text-white/25">?</span>}
        </p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9", "-", "0", "del"].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => key(k)}
            className="h-12 rounded-2xl bg-white/10 font-mono text-xl font-semibold text-white transition active:scale-95 active:bg-white/20"
          >
            {k === "del" ? "⌫" : k === "-" ? "±" : k}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={submit}
        className="w-full rounded-full bg-[#5fcfcb] py-3.5 text-sm font-bold text-[#072a2b] transition active:scale-[0.98]"
      >
        Check
      </button>
    </div>
  );
}

function TilesMission({ m, onDone }: { m: WakeMission; onDone: () => void }) {
  const [round, setRound] = useState(0);
  const [grid, setGrid] = useState(() => makeTiles(m.level));
  const [showing, setShowing] = useState(true);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [wrong, setWrong] = useState<number | null>(null);
  const [left, setLeft] = useState(5);
  useEffect(() => {
    setShowing(true);
    setPicked(new Set());
    setLeft(5);
    const tick = window.setInterval(() => setLeft((s) => Math.max(0, s - 1)), 1000);
    const t = window.setTimeout(() => setShowing(false), 5000);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(tick);
    };
  }, [grid]);
  const tap = (i: number) => {
    if (showing || picked.has(i)) return;
    if (!grid.lit.has(i)) {
      setWrong(i);
      window.setTimeout(() => {
        setWrong(null);
        setGrid(makeTiles(m.level));
      }, 600);
      return;
    }
    const n = new Set(picked).add(i);
    setPicked(n);
    if (n.size === grid.lit.size)
      window.setTimeout(() => {
        if (round + 1 >= m.count) onDone();
        else {
          setRound(round + 1);
          setGrid(makeTiles(m.level));
        }
      }, 350);
  };
  return (
    <div className="space-y-4">
      <Dots total={m.count} done={round} />
      <p className="text-center text-sm font-semibold text-[#bfe9e7]">
        {showing ? (
          <>
            Remember the lit tiles · <span className="font-mono">{left}s</span>
          </>
        ) : wrong !== null ? (
          "Not that one — new pattern"
        ) : (
          `Tap the ${grid.lit.size} tiles you saw`
        )}
      </p>
      <div
        key={`${round}-${[...grid.lit].join()}`}
        className="mx-auto grid w-full max-w-[18rem] gap-2 animate-in zoom-in-95 fade-in duration-300"
        style={{ gridTemplateColumns: `repeat(${grid.size}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: grid.size * grid.size }, (_, i) => {
          const lit = (showing && grid.lit.has(i)) || picked.has(i);
          return (
            <button
              key={i}
              type="button"
              onClick={() => tap(i)}
              aria-label={`Tile ${i + 1}`}
              style={{ transitionDelay: showing ? `${(i % grid.size) * 25}ms` : "0ms" }}
              className={cn(
                "aspect-square rounded-xl transition-all duration-300",
                lit
                  ? "scale-[1.03] bg-gradient-to-br from-[#ffd45c] to-[#f5a524] shadow-[0_0_18px_rgba(245,165,36,.45)]"
                  : "bg-white/10 active:scale-95",
                wrong === i && "bg-rose-500/80",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}

function QuestionsMission({
  m,
  onDone,
  onFail,
}: {
  m: WakeMission;
  onDone: () => void;
  onFail: () => void;
}) {
  const [qs, setQs] = useState<TestQuestion[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // A fresh random set every time the alarm rings.
    fetchRandomTestQuestions(m.count + 4)
      .then((l) => {
        if (live) l.length ? setQs(l) : onFail();
      })
      .catch(() => live && onFail());
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const solved = useMemo(() => i, [i]);
  if (!qs)
    return (
      <div className="grid h-48 place-items-center text-[#bfe9e7]">
        <Loader2 className="h-6 w-6 animate-spin" />
      </div>
    );
  const q = qs[i % qs.length]!;
  const right = q.options.find((o) => o.correct)?.label;
  const choose = (l: string) => {
    if (picked) return;
    setPicked(l);
    window.setTimeout(() => {
      setPicked(null);
      if (l === right) {
        if (solved + 1 >= m.count) onDone();
        else setI(i + 1);
      } else setQs((list) => (list ? [...list.slice(0, i), ...list.slice(i + 1), list[i]!] : list)); // wrong: a different question takes its place
    }, 900);
  };
  return (
    <div className="space-y-4">
      <Dots total={m.count} done={solved} />
      <div
        key={q.id}
        className="max-h-[38vh] overflow-y-auto rounded-2xl bg-white/5 p-4 text-left text-sm leading-relaxed text-white animate-in fade-in slide-in-from-right-4 duration-300 [&_img]:hidden"
        dangerouslySetInnerHTML={{ __html: q.stem }}
      />
      <div className="space-y-2">
        {q.options.map((o, k) => {
          const isRight = picked && o.label === right;
          const isWrong = picked === o.label && o.label !== right;
          return (
            <button
              key={o.label}
              type="button"
              onClick={() => choose(o.label)}
              style={{ animationDelay: `${k * 40}ms` }}
              className={cn(
                "flex w-full items-center gap-3 rounded-2xl border border-white/10 bg-white/5 px-3 py-2.5 text-left text-sm text-white transition-all animate-in fade-in slide-in-from-bottom-1 fill-mode-both active:scale-[0.99]",
                isRight && "border-emerald-400 bg-emerald-500/20",
                isWrong && "animate-[quiz-shake_.4s_ease-in-out] border-rose-400 bg-rose-500/20",
              )}
            >
              <span
                className={cn(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-xs font-bold",
                  isRight && "bg-emerald-400 text-[#072a2b]",
                  isWrong && "bg-rose-400 text-[#072a2b]",
                )}
              >
                {isRight ? (
                  <Check className="h-4 w-4" />
                ) : isWrong ? (
                  <X className="h-4 w-4" />
                ) : (
                  o.label
                )}
              </span>
              <span className="min-w-0 flex-1" dangerouslySetInnerHTML={{ __html: o.text }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Runs a mission; calls onDone once it's complete. Falls back to math if questions can't load. */
export function WakeMissionRunner({
  mission,
  onDone,
}: {
  mission: WakeMission;
  onDone: () => void;
}) {
  const [m, setM] = useState(mission);
  if (m.kind === "math") return <MathMission m={m} onDone={onDone} />;
  if (m.kind === "tiles") return <TilesMission m={m} onDone={onDone} />;
  if (m.kind === "questions")
    return (
      <QuestionsMission
        m={m}
        onDone={onDone}
        onFail={() => setM({ kind: "math", count: m.count, level: 2 })}
      />
    );
  return null;
}

/** Tiny animated example shown when choosing a mission. */
export function MissionPreview({ mission }: { mission: WakeMission }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    const i = window.setInterval(() => setT((x) => x + 1), 2200);
    return () => window.clearInterval(i);
  }, []);
  const sum = useMemo(
    () => makeSum(mission.level, mulberry(t + mission.level * 7)),
    [t, mission.level],
  );
  const tiles = useMemo(() => makeTiles(mission.level, mulberry(t + 3)), [t, mission.level]);
  if (mission.kind === "math")
    return (
      <p
        key={t}
        className="text-center font-mono text-3xl font-bold tabular-nums text-white animate-in fade-in zoom-in-95 duration-500"
      >
        {sum.text} ={" "}
        <span className="inline-grid h-11 w-14 place-items-center rounded-xl border-2 border-white/30 align-middle text-white/40">
          ?
        </span>
      </p>
    );
  if (mission.kind === "tiles")
    return (
      <div
        className="mx-auto grid w-40 gap-1.5"
        style={{ gridTemplateColumns: `repeat(${tiles.size}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: tiles.size * tiles.size }, (_, i) => (
          <span
            key={i}
            className={cn(
              "aspect-square rounded-md transition-all duration-500",
              tiles.lit.has(i)
                ? "bg-[#ffc940] shadow-[0_0_10px_rgba(255,201,64,.5)]"
                : "bg-white/10",
            )}
          />
        ))}
      </div>
    );
  if (mission.kind === "questions")
    return (
      <div className="mx-auto max-w-xs space-y-1.5 text-left text-xs text-white/80">
        <p className="rounded-xl bg-white/10 p-2.5">
          A 45-year-old presents with… which is the most likely diagnosis?
        </p>
        {["A", "B", "C", "D"].map((l, i) => (
          <p
            key={l}
            className={cn(
              "rounded-xl px-2.5 py-1.5 transition-colors duration-500",
              t % 4 === i ? "bg-emerald-400/25 text-white" : "bg-white/5",
            )}
          >
            {l}. ……
          </p>
        ))}
      </div>
    );
  return <p className="text-center text-sm text-white/70">One tap stops the alarm.</p>;
}
function mulberry(a: number) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
