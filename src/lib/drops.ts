// Drops — Elixir's reward currency (replaces XP). Totals come from the database
// (drops_summary): 1 Drop per 15 sealed focus minutes, +10 per sealed vial, +1 per correct Q-bank answer.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { supabase } from "@/integrations/supabase/client";

export type DropsSummary = {
  earned: number;
  spent: number;
  balance: number;
  focusDrops: number;
  vialDrops: number;
  answerDrops: number;
  owned: string[];
  isPro: boolean;
};

export async function fetchDrops(): Promise<DropsSummary> {
  const { data, error } = await (supabase.rpc as any)("drops_summary");
  if (error) throw error;
  const r = (Array.isArray(data) ? data[0] : data) ?? {};
  const earned = Number(r.earned) || 0;
  const spent = Number(r.spent) || 0;
  return {
    earned,
    spent,
    balance: earned - spent,
    focusDrops: Number(r.focus_drops) || 0,
    vialDrops: Number(r.vial_drops) || 0,
    answerDrops: Number(r.answer_drops) || 0,
    owned: (r.owned as string[]) ?? [],
    isPro: !!r.is_pro,
  };
}

export async function buyVial(item: string) {
  const { data, error } = await (supabase.rpc as any)("buy_vial", { p_item: item });
  if (error) throw new Error(error.message);
  return Number(data) || 0;
}
export async function equipVial(item: string | null) {
  const { error } = await (supabase.rpc as any)("equip_vial", { p_item: item });
  if (error) throw new Error(error.message);
}

/* ---------- Levels ---------- */
// Level n needs 50·n·(n−1) lifetime Drops: L2 = 100, L3 = 300, L4 = 600, L5 = 1,000, L10 = 4,500…
export const levelFloor = (n: number) => 50 * n * (n - 1);
export function levelFor(earned: number) {
  let n = 1;
  while (levelFloor(n + 1) <= earned) n++;
  const from = levelFloor(n);
  const to = levelFloor(n + 1);
  return { level: n, from, to, progress: (earned - from) / (to - from), toNext: to - earned };
}
export const LEVEL_TITLES = [
  "Intern",
  "Resident",
  "Registrar",
  "Senior Resident",
  "Fellow",
  "Consultant",
  "Professor",
  "Dean",
  "Luminary",
];
export const levelTitle = (n: number) =>
  LEVEL_TITLES[Math.min(LEVEL_TITLES.length - 1, Math.floor((n - 1) / 2))]!;

/* ---------- Badges (locked until a lifetime Drop total) ---------- */
export type Badge = { id: string; name: string; at: number; emoji: string; text: string };
export const BADGES: Badge[] = [
  { id: "first-drop", name: "First Drop", at: 10, emoji: "💧", text: "Your first drops of focus" },
  {
    id: "apprentice",
    name: "Apprentice Alchemist",
    at: 100,
    emoji: "⚗️",
    text: "100 Drops distilled",
  },
  {
    id: "steady-hand",
    name: "Steady Hand",
    at: 300,
    emoji: "🧪",
    text: "300 Drops — consistency pays",
  },
  {
    id: "night-owl",
    name: "Lamp Burner",
    at: 600,
    emoji: "🕯️",
    text: "600 Drops of late-night focus",
  },
  {
    id: "distiller",
    name: "Master Distiller",
    at: 1000,
    emoji: "🏺",
    text: "1,000 Drops in the cellar",
  },
  {
    id: "physician",
    name: "Physician's Seal",
    at: 2000,
    emoji: "🩺",
    text: "2,000 Drops — clinical focus",
  },
  {
    id: "elixir",
    name: "Elixir of Mastery",
    at: 3500,
    emoji: "✨",
    text: "3,500 Drops of pure study",
  },
  { id: "panacea", name: "Panacea", at: 5000, emoji: "🏆", text: "5,000 Drops — top of the ward" },
  {
    id: "philosopher",
    name: "Philosopher's Stone",
    at: 8000,
    emoji: "💎",
    text: "8,000 Drops — legendary",
  },
  {
    id: "immortal",
    name: "Golden Caduceus",
    at: 12000,
    emoji: "👑",
    text: "12,000 Drops — hall of fame",
  },
];

/* ---------- Vials ---------- */
// The four classic shapes are free (earned by session length). Premium skins are bought with Drops
// and recolour every vial you seal from then on. Prices must match buy_vial() in the database.
export type VialSkin = {
  id: string;
  name: string;
  cost: number;
  liquid: string;
  accent: string;
  glow: string;
  effect: "sparkle" | "swirl" | "ember" | "stars" | "none";
  text: string;
};
export const VIAL_SKINS: VialSkin[] = [
  {
    id: "aurora",
    name: "Aurora Draught",
    cost: 300,
    liquid: "#0EA5A4",
    accent: "#A7F3D0",
    glow: "rgba(45,212,191,0.55)",
    effect: "swirl",
    text: "Shifting northern-light greens",
  },
  {
    id: "rose",
    name: "Rose Quartz Tonic",
    cost: 450,
    liquid: "#DB2777",
    accent: "#FBCFE8",
    glow: "rgba(244,114,182,0.5)",
    effect: "sparkle",
    text: "Soft pink with glinting quartz",
  },
  {
    id: "emerald",
    name: "Emerald Serum",
    cost: 600,
    liquid: "#047857",
    accent: "#6EE7B7",
    glow: "rgba(16,185,129,0.55)",
    effect: "sparkle",
    text: "Deep gemstone green",
  },
  {
    id: "crimson",
    name: "Crimson Antidote",
    cost: 800,
    liquid: "#B91C1C",
    accent: "#FCA5A5",
    glow: "rgba(239,68,68,0.5)",
    effect: "ember",
    text: "Glowing embers rise inside",
  },
  {
    id: "nebula",
    name: "Nebula Essence",
    cost: 1200,
    liquid: "#6D28D9",
    accent: "#C4B5FD",
    glow: "rgba(139,92,246,0.6)",
    effect: "stars",
    text: "A galaxy in a bottle",
  },
  {
    id: "obsidian",
    name: "Obsidian Elixir",
    cost: 1600,
    liquid: "#111827",
    accent: "#5EEAD4",
    glow: "rgba(94,234,212,0.45)",
    effect: "swirl",
    text: "Black glass, teal current",
  },
  {
    id: "prism",
    name: "Prism Potion",
    cost: 2200,
    liquid: "#2563EB",
    accent: "#F0ABFC",
    glow: "rgba(96,165,250,0.6)",
    effect: "stars",
    text: "Splits light into rainbows",
  },
  {
    id: "phoenix",
    name: "Phoenix Tears",
    cost: 3000,
    liquid: "#EA580C",
    accent: "#FDE68A",
    glow: "rgba(251,146,60,0.65)",
    effect: "ember",
    text: "Molten gold that never cools",
  },
];
export const skinById = (id?: string | null) => VIAL_SKINS.find((s) => s.id === id) ?? null;

/* ---------- Sounds (synthesised, no files to download) ---------- */
let ctx: AudioContext | null = null;
function audio() {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}
export const soundsOn = () =>
  typeof localStorage === "undefined" || localStorage.getItem("elixir-sfx") !== "off";
export const setSoundsOn = (on: boolean) => localStorage.setItem("elixir-sfx", on ? "on" : "off");
function tone(freq: number, at: number, dur: number, type: OscillatorType = "sine", vol = 0.18) {
  const a = audio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, a.currentTime + at);
  g.gain.setValueAtTime(0.0001, a.currentTime + at);
  g.gain.exponentialRampToValueAtTime(vol, a.currentTime + at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + at + dur);
  o.connect(g).connect(a.destination);
  o.start(a.currentTime + at);
  o.stop(a.currentTime + at + dur + 0.05);
}
export const sfx = {
  /** A water-drop "plip" for earning Drops. */
  drop() {
    if (!soundsOn()) return;
    const a = audio();
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.setValueAtTime(1400, a.currentTime);
    o.frequency.exponentialRampToValueAtTime(420, a.currentTime + 0.14);
    g.gain.setValueAtTime(0.22, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.2);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.22);
  },
  /** Rising arpeggio for a level-up. */
  levelUp() {
    if (!soundsOn()) return;
    [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.35, "triangle", 0.16));
  },
  /** Glassy chime for sealing a vial or unlocking a badge. */
  seal() {
    if (!soundsOn()) return;
    tone(1568, 0, 0.9, "sine", 0.12);
    tone(2093, 0.06, 0.8, "sine", 0.08);
  },
  /** Coins for a purchase. */
  buy() {
    if (!soundsOn()) return;
    tone(988, 0, 0.12, "square", 0.06);
    tone(1319, 0.08, 0.3, "square", 0.06);
  },
  crack() {
    if (!soundsOn()) return;
    tone(220, 0, 0.25, "sawtooth", 0.08);
    tone(140, 0.05, 0.35, "sawtooth", 0.06);
  },
};

/* ---------- Hook ---------- */
export type DropsEvent =
  | { kind: "level"; level: number }
  | { kind: "badge"; badge: Badge }
  | { kind: "gain"; amount: number };

/** Live Drops for the signed-in user. Calls onEvent when Drops are gained, a level is reached or a badge unlocks. */
export function useDrops(userId: string | undefined, onEvent?: (e: DropsEvent) => void) {
  const q = useQuery({
    queryKey: ["drops", userId],
    queryFn: fetchDrops,
    enabled: !!userId,
    staleTime: 30_000,
  });
  const prev = useRef<number | null>(null);
  useEffect(() => {
    const now = q.data?.earned;
    if (now == null) return;
    const key = `elixir-drops-seen:${userId}`;
    const seen = prev.current ?? Number(localStorage.getItem(key) ?? now);
    if (now > seen && onEvent) {
      onEvent({ kind: "gain", amount: now - seen });
      const a = levelFor(seen).level;
      const b = levelFor(now).level;
      if (b > a) onEvent({ kind: "level", level: b });
      for (const badge of BADGES)
        if (badge.at > seen && badge.at <= now) onEvent({ kind: "badge", badge });
    }
    prev.current = now;
    localStorage.setItem(key, String(now));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data?.earned, userId]);
  return q;
}
export function useRefreshDrops() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["drops"] });
}
