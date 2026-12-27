import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Lock, Check, Crown, Volume2, VolumeX, Droplet } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { ApothecaryFlask } from "./ApothecaryFlask";
import {
  BADGES,
  VIAL_SKINS,
  buyVial,
  equipVial,
  levelFor,
  levelTitle,
  setSoundsOn,
  sfx,
  soundsOn,
  type DropsSummary,
} from "@/lib/drops";

/** Drops balance, level, badges and the premium vial shop. */
export function ApothecaryRewards({
  drops,
  equipped,
}: {
  drops: DropsSummary | undefined;
  equipped: string | null;
}) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [sound, setSound] = useState(soundsOn());
  const d = drops ?? {
    earned: 0,
    spent: 0,
    balance: 0,
    focusDrops: 0,
    vialDrops: 0,
    answerDrops: 0,
    owned: [],
    isPro: false,
  };
  const lv = levelFor(d.earned);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["drops"] });
    void qc.invalidateQueries({ queryKey: ["profile"] });
  };

  const buy = async (id: string) => {
    setBusy(id);
    try {
      await buyVial(id);
      sfx.buy();
      toast.success("New vial unlocked and equipped");
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const equip = async (id: string | null) => {
    setBusy(id ?? "classic");
    try {
      await equipVial(id);
      sfx.seal();
      refresh();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const R = 46;
  const C = 2 * Math.PI * R;
  return (
    <div className="space-y-5">
      {/* Balance + level */}
      <section className="relative overflow-hidden rounded-3xl border border-[#0e4547] bg-gradient-to-br from-[#0b3a3c] via-[#072a2b] to-[#0e4c4e] p-5 shadow-2xl animate-in fade-in slide-in-from-bottom-3 duration-500">
        <span className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#5fcfcb]/20 blur-3xl motion-safe:animate-pulse" />
        <div className="flex items-center gap-5">
          <div className="relative grid h-28 w-28 shrink-0 place-items-center">
            <svg viewBox="0 0 110 110" className="absolute inset-0 -rotate-90">
              <circle cx="55" cy="55" r={R} fill="none" stroke="#0e4547" strokeWidth="9" />
              <circle
                cx="55"
                cy="55"
                r={R}
                fill="none"
                stroke="#5fcfcb"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={C}
                strokeDashoffset={C * (1 - lv.progress)}
                style={{ transition: "stroke-dashoffset 1.2s cubic-bezier(.2,.8,.2,1)" }}
              />
            </svg>
            <div className="text-center level-burst">
              <p className="text-[10px] font-bold uppercase tracking-widest text-[#5fcfcb]">
                Level
              </p>
              <p className="font-display text-4xl leading-none text-[#f3fbfb]">{lv.level}</p>
            </div>
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-[#5fcfcb]">
              {levelTitle(lv.level)}
            </p>
            <p className="mt-1 flex items-baseline gap-1.5 font-display text-4xl text-[#f3fbfb]">
              <Droplet className="h-7 w-7 self-center fill-[#5fcfcb] text-[#5fcfcb] drop-fall" />
              {d.balance.toLocaleString("en-IN")}
              <span className="text-sm font-sans text-[#f3fbfb]/60">Drops</span>
            </p>
            <p className="mt-1 text-xs text-[#f3fbfb]/70">
              {lv.toNext.toLocaleString("en-IN")} more to reach level {lv.level + 1} ·{" "}
              {d.earned.toLocaleString("en-IN")} earned in total
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setSoundsOn(!sound);
              setSound(!sound);
              if (!sound) sfx.drop();
            }}
            aria-label={sound ? "Turn sound effects off" : "Turn sound effects on"}
            className="grid h-9 w-9 shrink-0 place-items-center self-start rounded-full bg-[#0e4547] text-[#5fcfcb] transition hover:bg-[#127a7c]"
          >
            {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center text-[11px]">
          {[
            ["Focus time", d.focusDrops, "1 per 15 minutes"],
            ["Sealed vials", d.vialDrops, "+10 each"],
            ["Correct answers", d.answerDrops, "1 per answer"],
          ].map(([label, n, how]) => (
            <div key={label as string} className="rounded-2xl bg-[#0e4547]/60 p-2.5">
              <p className="font-display text-lg text-[#f3fbfb]">
                {Number(n).toLocaleString("en-IN")}
              </p>
              <p className="font-semibold text-[#f3fbfb]/80">{label}</p>
              <p className="text-[10px] text-[#f3fbfb]/50">{how}</p>
            </div>
          ))}
        </div>
        {d.isPro && (
          <p className="mt-3 flex items-center gap-1.5 rounded-xl bg-amber-400/10 px-3 py-2 text-xs font-semibold text-amber-200">
            <Crown className="h-4 w-4 text-amber-300" /> Pro plan: every vial you seal gets a golden
            cork.
          </p>
        )}
      </section>

      {/* Badges */}
      <section className="space-y-3">
        <h3 className="font-display text-lg text-[#f3fbfb]">Badges</h3>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {BADGES.map((b, i) => {
            const got = d.earned >= b.at;
            return (
              <div
                key={b.id}
                style={{ animationDelay: `${i * 50}ms` }}
                className={cn(
                  "relative rounded-2xl border p-3 text-center transition-all duration-300 animate-in fade-in zoom-in-95 fill-mode-both",
                  got
                    ? "border-[#5fcfcb]/50 bg-gradient-to-b from-[#0e4c4e] to-[#072a2b] shadow-lg shadow-[#5fcfcb]/10 hover:-translate-y-1"
                    : "border-[#0e4547] bg-[#072a2b]/60",
                )}
              >
                <div
                  className={cn(
                    "text-3xl transition",
                    got
                      ? "motion-safe:animate-bounce [animation-iteration-count:2]"
                      : "grayscale opacity-30",
                  )}
                >
                  {b.emoji}
                </div>
                <p
                  className={cn(
                    "mt-1 text-xs font-semibold",
                    got ? "text-[#f3fbfb]" : "text-[#f3fbfb]/50",
                  )}
                >
                  {b.name}
                </p>
                <p className="text-[10px] text-[#f3fbfb]/50">
                  {got ? b.text : `${b.at.toLocaleString("en-IN")} Drops`}
                </p>
                {!got && (
                  <>
                    <Lock className="absolute right-2 top-2 h-3.5 w-3.5 text-[#f3fbfb]/40" />
                    <div className="mt-2 h-1 overflow-hidden rounded-full bg-[#0e4547]">
                      <div
                        className="h-full rounded-full bg-[#5fcfcb]/70"
                        style={{ width: `${Math.min(100, (100 * d.earned) / b.at)}%` }}
                      />
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Vial shop */}
      <section id="vial-cabinet" className="scroll-mt-20 space-y-3">
        <div>
          <h3 className="font-display text-lg text-[#f3fbfb]">Vial cabinet</h3>
          <p className="text-xs text-[#f3fbfb]/60">
            The four classic vials are free and depend on session length. Premium looks cost Drops
            and recolour every vial you seal.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <ShopCard
            name="Classic"
            text="Vial, conical flask, round flask and phial"
            owned
            active={!equipped}
            busy={busy === "classic"}
            onEquip={() => equip(null)}
            preview={
              <ApothecaryFlask
                fillPercent={80}
                durationMinutes={45}
                status="completed"
                size={78}
                showLabels={false}
                goldCork={d.isPro}
              />
            }
          />
          {VIAL_SKINS.map((s) => {
            const owned = d.owned.includes(s.id);
            return (
              <ShopCard
                key={s.id}
                name={s.name}
                text={s.text}
                cost={s.cost}
                owned={owned}
                active={equipped === s.id}
                afford={d.balance >= s.cost}
                busy={busy === s.id}
                onBuy={() => buy(s.id)}
                onEquip={() => equip(s.id)}
                preview={
                  <ApothecaryFlask
                    fillPercent={80}
                    durationMinutes={90}
                    status="running"
                    size={78}
                    showLabels={false}
                    skin={s.id}
                  />
                }
              />
            );
          })}
        </div>
      </section>
    </div>
  );
}

function ShopCard(p: {
  name: string;
  text: string;
  cost?: number;
  owned: boolean;
  active: boolean;
  afford?: boolean;
  busy: boolean;
  onBuy?: () => void;
  onEquip: () => void;
  preview: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "group flex flex-col items-center rounded-2xl border p-3 text-center transition-all duration-300 hover:-translate-y-1",
        p.active
          ? "border-[#5fcfcb] bg-[#0e4c4e]/60 shadow-lg shadow-[#5fcfcb]/20"
          : "border-[#0e4547] bg-[#072a2b]/70",
      )}
    >
      <div className="transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-3">
        {p.preview}
      </div>
      <p className="mt-1 text-sm font-semibold text-[#f3fbfb]">{p.name}</p>
      <p className="min-h-[2.2em] text-[10px] leading-tight text-[#f3fbfb]/55">{p.text}</p>
      {p.active ? (
        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-[#5fcfcb] px-3 py-1 text-[11px] font-bold text-[#072a2b]">
          <Check className="h-3 w-3" /> In use
        </span>
      ) : p.owned ? (
        <button
          type="button"
          disabled={p.busy}
          onClick={p.onEquip}
          className="mt-2 rounded-full bg-[#0e4547] px-3 py-1 text-[11px] font-semibold text-[#f3fbfb] hover:bg-[#127a7c]"
        >
          Use this vial
        </button>
      ) : (
        <button
          type="button"
          disabled={p.busy || !p.afford}
          onClick={p.onBuy}
          className={cn(
            "mt-2 inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-bold transition",
            p.afford
              ? "bg-amber-400 text-[#3b2503] hover:bg-amber-300"
              : "bg-[#0e4547]/60 text-[#f3fbfb]/50",
          )}
        >
          {p.afford ? <Droplet className="h-3 w-3 fill-current" /> : <Lock className="h-3 w-3" />}
          {p.cost?.toLocaleString("en-IN")}
        </button>
      )}
    </div>
  );
}
