// Alarm sounds. Every sound is Elixir's own, synthesised on the device (no audio files to download),
// rendered once into a short looping WAV clip.

export type SoundCategory =
  "default" | "loud" | "nature" | "cheerful" | "calm" | "motivation" | "fun" | "mute";
export type AlarmSound =
  | "chime"
  | "beacon"
  | "pulse"
  | "gentle"
  | "doomsday"
  | "klaxon"
  | "alleycat"
  | "warhorn"
  | "heartrate"
  | "firebell"
  | "birds"
  | "forest"
  | "waves"
  | "rain"
  | "stream"
  | "freshstart"
  | "firststep"
  | "energetic"
  | "newday"
  | "popband"
  | "dew"
  | "coffee"
  | "meditation"
  | "peaceful"
  | "sunrise"
  | "focusfreq"
  | "claps"
  | "grind"
  | "noexcuses"
  | "success"
  | "icecream"
  | "wakeywakey"
  | "boing"
  | "sunup"
  | "payday"
  | "mute";

export const SOUND_CATEGORIES: {
  id: SoundCategory;
  label: string;
  emoji: string;
  blurb: string;
}[] = [
  { id: "default", label: "Default", emoji: "🔔", blurb: "Elixir's classic tones" },
  { id: "loud", label: "Loud", emoji: "🚨", blurb: "For deep sleepers" },
  { id: "nature", label: "Nature", emoji: "🌿", blurb: "Wake up outdoors" },
  { id: "cheerful", label: "Cheerful", emoji: "☀️", blurb: "Bright and bouncy" },
  { id: "calm", label: "Calm", emoji: "☕", blurb: "Slow, soft starts" },
  { id: "motivation", label: "Motivation", emoji: "💪", blurb: "Get up and go" },
  { id: "fun", label: "Fun", emoji: "🎈", blurb: "A smile first thing" },
  { id: "mute", label: "Mute", emoji: "🔕", blurb: "Vibration and screen only" },
];

export const ALARM_SOUNDS: { value: AlarmSound; label: string; category: SoundCategory }[] = [
  { value: "chime", label: "Glass chime", category: "default" },
  { value: "beacon", label: "Beacon", category: "default" },
  { value: "pulse", label: "Pulse", category: "default" },
  { value: "gentle", label: "Gentle rise", category: "default" },
  { value: "doomsday", label: "Doomsday siren", category: "loud" },
  { value: "klaxon", label: "Red alert klaxon", category: "loud" },
  { value: "alleycat", label: "Alley-cat yowl", category: "loud" },
  { value: "warhorn", label: "Battle siren", category: "loud" },
  { value: "heartrate", label: "Heart-rate alert", category: "loud" },
  { value: "firebell", label: "Fire-drill bell", category: "loud" },
  { value: "birds", label: "Birds chirping", category: "nature" },
  { value: "forest", label: "Forest morning", category: "nature" },
  { value: "waves", label: "Calming waves", category: "nature" },
  { value: "rain", label: "Soft rain", category: "nature" },
  { value: "stream", label: "Mountain stream", category: "nature" },
  { value: "freshstart", label: "Fresh start", category: "cheerful" },
  { value: "firststep", label: "First step", category: "cheerful" },
  { value: "energetic", label: "Energetic morning", category: "cheerful" },
  { value: "newday", label: "A brand-new day", category: "cheerful" },
  { value: "popband", label: "Morning pop band", category: "cheerful" },
  { value: "dew", label: "Morning dew", category: "calm" },
  { value: "coffee", label: "Morning coffee", category: "calm" },
  { value: "meditation", label: "Mindful meditation", category: "calm" },
  { value: "peaceful", label: "Peaceful morning", category: "calm" },
  { value: "sunrise", label: "Slow sunrise", category: "calm" },
  { value: "focusfreq", label: "Focus frequency", category: "motivation" },
  { value: "claps", label: "Wake-up claps", category: "motivation" },
  { value: "grind", label: "Rise and grind", category: "motivation" },
  { value: "noexcuses", label: "No excuses", category: "motivation" },
  { value: "success", label: "Awake for success", category: "motivation" },
  { value: "icecream", label: "Ice-cream van", category: "fun" },
  { value: "wakeywakey", label: "Wakey wakey", category: "fun" },
  { value: "boing", label: "Boing parade", category: "fun" },
  { value: "sunup", label: "Sun is up", category: "fun" },
  { value: "payday", label: "First of the month", category: "fun" },
  { value: "mute", label: "Mute", category: "mute" },
];
export const soundLabel = (s: AlarmSound) =>
  ALARM_SOUNDS.find((x) => x.value === s)?.label ?? "Glass chime";
export const soundCategory = (s: AlarmSound) =>
  ALARM_SOUNDS.find((x) => x.value === s)?.category ?? "default";
export const isSound = (s: unknown): s is AlarmSound => ALARM_SOUNDS.some((x) => x.value === s);

/* ---------- synthesis ---------- */
export const RATE = 22050;
type Wave = "sine" | "square" | "triangle" | "saw";
type Env = "pluck" | "pad" | "hold" | "bell";
type Tone = {
  k: "t";
  f: number;
  f2?: number;
  at: number;
  dur: number;
  wave: Wave;
  vol: number;
  env?: Env;
  vib?: [number, number];
  trem?: number;
};
type Noise = {
  k: "n";
  at: number;
  dur: number;
  vol: number;
  lp: number;
  env?: Env | "swell";
  trem?: number;
};
type Ev = Tone | Noise;
type Clip = { length: number; events: Ev[] };

const A4 = 440;
const hz = (semi: number) => A4 * Math.pow(2, semi / 12);
// Note names relative to A4 (C5 = +3).
const N: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
function note(n: string) {
  const m = /^([A-G])(#|b)?(\d)$/.exec(n)!;
  return hz(N[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0) + (Number(m[3]) - 4) * 12);
}
/** A melody: "C5 E5 G5 - C6" where "-" is a rest; each step lasts `step` seconds. */
function melody(
  seq: string,
  step: number,
  wave: Wave,
  vol: number,
  env: Env = "pluck",
  at = 0,
  hold = 1,
): Tone[] {
  const out: Tone[] = [];
  seq
    .split(/\s+/)
    .filter(Boolean)
    .forEach((s, i) => {
      if (s === "-") return;
      for (const n of s.split("+"))
        out.push({ k: "t", f: note(n), at: at + i * step, dur: step * hold, wave, vol, env });
    });
  return out;
}
const kick = (at: number, vol = 0.7): Tone => ({
  k: "t",
  f: 150,
  f2: 45,
  at,
  dur: 0.22,
  wave: "sine",
  vol,
  env: "pluck",
});
const hat = (at: number, vol = 0.12): Noise => ({
  k: "n",
  at,
  dur: 0.05,
  vol,
  lp: 0.95,
  env: "pluck",
});
const clap = (at: number, vol = 0.5): Noise => ({
  k: "n",
  at,
  dur: 0.12,
  vol,
  lp: 0.6,
  env: "pluck",
});
const beat = (bars: number, spb: number, fn: (t: number, i: number) => Ev[]) =>
  Array.from({ length: bars }, (_, i) => fn(i * spb, i)).flat();
// Deterministic pseudo-random numbers, so a sound is the same every time.
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

function birds(seed: number, len: number, density: number, vol = 0.22): Tone[] {
  const r = rng(seed);
  const out: Tone[] = [];
  let t = 0.05;
  while (t < len - 0.3) {
    const base = 2200 + r() * 1800;
    const n = 2 + Math.floor(r() * 4);
    for (let j = 0; j < n; j++)
      out.push({
        k: "t",
        f: base * (1 + r() * 0.2),
        f2: base * (0.75 + r() * 0.6),
        at: t + j * 0.09,
        dur: 0.06 + r() * 0.05,
        wave: "sine",
        vol,
        env: "pluck",
      });
    t += 0.35 + r() * (1.4 / density);
  }
  return out;
}

const CLIPS: Record<Exclude<AlarmSound, "mute">, () => Clip> = {
  chime: () => ({
    length: 1.5,
    events: [1319, 1568, 2093].map((f, i) => ({
      k: "t",
      f,
      at: i * 0.16,
      dur: 0.8,
      wave: "sine",
      vol: 0.55,
      env: "bell",
    })),
  }),
  beacon: () => ({
    length: 1.2,
    events: [0, 0.22, 0.6, 0.82].map((at) => ({
      k: "t",
      f: 880,
      at,
      dur: 0.16,
      wave: "square",
      vol: 0.22,
      env: "hold",
    })),
  }),
  pulse: () => ({
    length: 1.1,
    events: [0, 0.14, 0.28, 0.42].map((at) => ({
      k: "t",
      f: 660,
      at,
      dur: 0.09,
      wave: "triangle",
      vol: 0.6,
      env: "hold",
    })),
  }),
  gentle: () => ({
    length: 1.8,
    events: [523, 659, 784].map((f, i) => ({
      k: "t",
      f,
      at: i * 0.3,
      dur: 1.0,
      wave: "sine",
      vol: 0.45,
      env: "bell",
    })),
  }),

  // Loud
  doomsday: () => ({
    length: 3,
    events: [
      { k: "t", f: 380, f2: 1150, at: 0, dur: 1.5, wave: "saw", vol: 0.32, env: "hold" },
      { k: "t", f: 1150, f2: 380, at: 1.5, dur: 1.5, wave: "saw", vol: 0.32, env: "hold" },
      { k: "t", f: 190, f2: 575, at: 0, dur: 1.5, wave: "square", vol: 0.12, env: "hold" },
      { k: "t", f: 575, f2: 190, at: 1.5, dur: 1.5, wave: "square", vol: 0.12, env: "hold" },
    ],
  }),
  klaxon: () => ({
    length: 1.6,
    events: [0, 0.8].flatMap((at) => [
      { k: "t", f: 330, at, dur: 0.55, wave: "square", vol: 0.28, env: "hold" } as Tone,
      { k: "t", f: 415, at, dur: 0.55, wave: "saw", vol: 0.22, env: "hold" } as Tone,
    ]),
  }),
  alleycat: () => ({
    length: 2.4,
    events: [
      {
        k: "t",
        f: 520,
        f2: 980,
        at: 0,
        dur: 0.7,
        wave: "saw",
        vol: 0.3,
        env: "hold",
        vib: [7, 0.04],
      },
      {
        k: "t",
        f: 980,
        f2: 640,
        at: 0.7,
        dur: 0.5,
        wave: "saw",
        vol: 0.3,
        env: "pluck",
        vib: [9, 0.05],
      },
      {
        k: "t",
        f: 600,
        f2: 1200,
        at: 1.4,
        dur: 0.6,
        wave: "triangle",
        vol: 0.42,
        env: "hold",
        vib: [8, 0.06],
      },
    ],
  }),
  warhorn: () => ({
    length: 2.4,
    events: [
      ...melody("D3+A3 - D3+A3 F3+C4", 0.3, "saw", 0.22, "hold", 0, 0.9),
      { k: "t", f: 600, f2: 1400, at: 1.2, dur: 0.6, wave: "square", vol: 0.18, env: "hold" },
      { k: "t", f: 1400, f2: 600, at: 1.8, dur: 0.6, wave: "square", vol: 0.18, env: "hold" },
    ],
  }),
  heartrate: () => ({
    length: 1.0,
    events: [0, 0.14, 0.28].map((at) => ({
      k: "t",
      f: 1046,
      at,
      dur: 0.1,
      wave: "square",
      vol: 0.32,
      env: "hold",
    })),
  }),
  firebell: () => ({
    length: 1.5,
    events: [
      { k: "t", f: 1760, at: 0, dur: 1.4, wave: "triangle", vol: 0.5, env: "hold", trem: 22 },
      { k: "t", f: 2637, at: 0, dur: 1.4, wave: "sine", vol: 0.25, env: "hold", trem: 22 },
    ],
  }),

  // Nature
  birds: () => ({ length: 6, events: birds(7, 6, 1.4) }),
  forest: () => ({
    length: 6,
    events: [
      { k: "n", at: 0, dur: 6, vol: 0.12, lp: 0.08, env: "hold" },
      ...melody("D4+A4 - - - G4+D5 - - -", 0.75, "sine", 0.05, "pad", 0, 4),
      ...birds(31, 6, 0.6, 0.16),
    ],
  }),
  waves: () => ({
    length: 8,
    events: [
      { k: "n", at: 0, dur: 4, vol: 0.5, lp: 0.12, env: "swell" },
      { k: "n", at: 4, dur: 4, vol: 0.45, lp: 0.1, env: "swell" },
      { k: "n", at: 0, dur: 8, vol: 0.06, lp: 0.03, env: "hold" },
    ],
  }),
  rain: () => {
    const r = rng(11);
    return {
      length: 5,
      events: [
        { k: "n", at: 0, dur: 5, vol: 0.22, lp: 0.45, env: "hold" },
        ...Array.from({ length: 40 }, () => ({
          k: "t" as const,
          f: 1800 + r() * 2500,
          f2: 900,
          at: r() * 4.8,
          dur: 0.03,
          wave: "sine" as const,
          vol: 0.12,
          env: "pluck" as const,
        })),
      ],
    };
  },
  stream: () => {
    const r = rng(5);
    return {
      length: 5,
      events: [
        { k: "n", at: 0, dur: 5, vol: 0.16, lp: 0.25, env: "hold" },
        ...Array.from({ length: 50 }, () => {
          const f = 400 + r() * 900;
          return {
            k: "t" as const,
            f,
            f2: f * 1.8,
            at: r() * 4.8,
            dur: 0.05 + r() * 0.06,
            wave: "sine" as const,
            vol: 0.14,
            env: "pluck" as const,
          };
        }),
      ],
    };
  },

  // Cheerful
  freshstart: () => ({
    length: 2.4,
    events: [
      ...melody("C5 E5 G5 C6 - G5 A5 - B5 - C6 -", 0.2, "triangle", 0.4),
      ...melody("C3 - - - F3 - - - G3 - C3 -", 0.2, "sine", 0.3, "pluck", 0, 3),
    ],
  }),
  firststep: () => ({
    length: 2.4,
    events: [
      ...melody("G4 A4 B4 D5 - B4 D5 - G5 - - -", 0.2, "triangle", 0.38),
      ...beat(6, 0.4, (t) => [kick(t, 0.4), hat(t + 0.2)]),
    ],
  }),
  energetic: () => ({
    length: 2,
    events: [
      ...melody("E5 E5 G5 E5 A5 G5 E5 D5 C5 D5 E5 -", 1 / 6, "square", 0.14),
      ...beat(4, 0.5, (t) => [kick(t), hat(t + 0.25), clap(t + 0.25, 0.25)]),
      ...melody("C3 - C3 - A2 - A2 - F2 - G2 -", 1 / 6, "saw", 0.12, "pluck"),
    ],
  }),
  newday: () => ({
    length: 3.2,
    events: [
      ...melody("F5 - A5 - C6 - A5 - G5 - F5 - G5 - - -", 0.2, "sine", 0.45, "bell"),
      ...melody(
        "F3+A3+C4 - - - - - - - C3+E3+G3 - - - - - - -",
        0.2,
        "triangle",
        0.12,
        "pad",
        0,
        8,
      ),
    ],
  }),
  popband: () => ({
    length: 3.2,
    events: [
      ...melody("C5 - E5 G5 - E5 F5 - A5 G5 - E5 D5 - C5 -", 0.2, "square", 0.12),
      ...melody(
        "C4+E4+G4 - - - A3+C4+E4 - - - F3+A3+C4 - - - G3+B3+D4 - - -",
        0.2,
        "triangle",
        0.1,
        "pad",
        0,
        4,
      ),
      ...beat(8, 0.4, (t, i) => [kick(t, 0.5), hat(t + 0.2), ...(i % 2 ? [clap(t, 0.3)] : [])]),
    ],
  }),

  // Calm
  dew: () => ({
    length: 4,
    events: [...melody("E6 - B5 - G#5 - - - E6 - C#6 - B5 - - -", 0.25, "sine", 0.3, "bell")],
  }),
  coffee: () => ({
    length: 4,
    events: [
      ...melody("D5 F#5 A5 - C#6 - A5 - F#5 - E5 - D5 - - -", 0.25, "triangle", 0.25, "bell"),
      ...melody("D3+A3 - - - - - - - B2+F#3 - - - - - - -", 0.25, "sine", 0.18, "pad", 0, 8),
    ],
  }),
  meditation: () => ({
    length: 6,
    events: [
      { k: "t", f: 220, at: 0, dur: 5.5, wave: "sine", vol: 0.4, env: "bell", trem: 1.5 },
      { k: "t", f: 528, at: 0, dur: 5, wave: "sine", vol: 0.2, env: "bell", trem: 2.2 },
      { k: "t", f: 880 * 1.5, at: 0, dur: 4, wave: "sine", vol: 0.08, env: "bell" },
    ],
  }),
  peaceful: () => ({
    length: 4.8,
    events: [
      ...melody(
        "C5 - E5 - G5 - - - A5 - G5 - E5 - - - D5 - E5 - - - - -",
        0.2,
        "sine",
        0.3,
        "bell",
      ),
      ...melody(
        "C3+G3 - - - - - - - - - - - A2+E3 - - - - - - - - - - -",
        0.2,
        "sine",
        0.15,
        "pad",
        0,
        12,
      ),
    ],
  }),
  sunrise: () => ({
    length: 6,
    events: [
      { k: "t", f: note("C4"), at: 0, dur: 6, wave: "sine", vol: 0.2, env: "pad" },
      { k: "t", f: note("G4"), at: 1, dur: 5, wave: "sine", vol: 0.16, env: "pad" },
      { k: "t", f: note("E5"), at: 2, dur: 4, wave: "triangle", vol: 0.12, env: "pad" },
      { k: "t", f: note("B5"), at: 3, dur: 3, wave: "sine", vol: 0.1, env: "pad" },
    ],
  }),

  // Motivation
  focusfreq: () => ({
    length: 4,
    events: [
      { k: "t", f: 200, at: 0, dur: 4, wave: "sine", vol: 0.35, env: "hold", trem: 10 },
      { k: "t", f: 400, at: 0, dur: 4, wave: "sine", vol: 0.15, env: "hold", trem: 10 },
      ...melody("A5 - - - E6 - - - C#6 - - - E6 - - -", 0.25, "sine", 0.12, "bell"),
    ],
  }),
  claps: () => ({
    length: 2,
    events: beat(8, 0.25, (t, i) => (i === 3 || i === 7 ? [] : [clap(t, 0.55)])).concat(
      beat(4, 0.5, (t) => [kick(t, 0.5)]),
    ),
  }),
  grind: () => ({
    length: 2,
    events: [
      ...beat(4, 0.5, (t) => [
        kick(t, 0.75),
        hat(t + 0.125),
        hat(t + 0.25),
        clap(t + 0.25, 0.35),
        hat(t + 0.375),
      ]),
      ...melody("A2 A2 C3 A2 D3 A2 C3 G2", 0.25, "saw", 0.18, "pluck"),
    ],
  }),
  noexcuses: () => ({
    length: 2.4,
    events: [
      ...melody("E4 - E4 G4 - E4 D4 - C4 - D4 -", 0.2, "square", 0.2, "hold", 0, 0.7),
      ...beat(6, 0.4, (t) => [kick(t, 0.7), clap(t + 0.2, 0.3)]),
    ],
  }),
  success: () => ({
    length: 3.2,
    events: [
      ...melody("C5 - C5 C5 G5 - - - E5 - G5 - C6 - - -", 0.2, "saw", 0.16, "hold", 0, 0.8),
      ...melody(
        "C4+E4+G4 - - - - - - - E4+G4+C5 - - - - - - -",
        0.2,
        "triangle",
        0.12,
        "pad",
        0,
        8,
      ),
      kick(0),
      kick(1.6),
    ],
  }),

  // Fun
  icecream: () => ({
    length: 3.2,
    events: melody("G5 E5 G5 C6 B5 A5 G5 - A5 F5 A5 D6 C6 B5 C6 -", 0.2, "triangle", 0.35, "bell"),
  }),
  wakeywakey: () => ({
    length: 2.4,
    events: [
      ...melody("C5 - G4 - C5 - G4 - E5 D5 C5 -", 0.2, "square", 0.16),
      ...beat(6, 0.4, (t) => [kick(t, 0.4)]),
    ],
  }),
  boing: () => ({
    length: 2,
    events: [0, 0.5, 1, 1.25, 1.5].map((at, i) => ({
      k: "t",
      f: 180 + i * 40,
      f2: 700 + i * 80,
      at,
      dur: 0.35,
      wave: "sine",
      vol: 0.5,
      env: "pluck",
      vib: [14, 0.08],
    })),
  }),
  sunup: () => ({
    length: 2.4,
    events: [
      { k: "t", f: 1200, f2: 2100, at: 0, dur: 0.35, wave: "sine", vol: 0.4, env: "hold" },
      {
        k: "t",
        f: 2100,
        f2: 1500,
        at: 0.4,
        dur: 0.5,
        wave: "sine",
        vol: 0.4,
        env: "pluck",
        vib: [6, 0.02],
      },
      ...melody("C6 - E6 G6", 0.15, "sine", 0.3, "bell", 1.2),
    ],
  }),
  payday: () => ({
    length: 2.4,
    events: [
      { k: "t", f: 2637, at: 0, dur: 0.6, wave: "sine", vol: 0.45, env: "bell" },
      { k: "t", f: 3520, at: 0, dur: 0.5, wave: "sine", vol: 0.2, env: "bell" },
      ...Array.from({ length: 12 }, (_, i) => ({
        k: "t" as const,
        f: 3000 + (i % 4) * 500,
        at: 0.7 + i * 0.07,
        dur: 0.12,
        wave: "sine" as const,
        vol: 0.18,
        env: "bell" as const,
      })),
      ...melody("G5 C6 E6 G6", 0.12, "triangle", 0.25, "pluck", 1.7),
    ],
  }),
};

function envAt(env: Env | "swell" | undefined, t: number, dur: number) {
  const a = Math.min(1, t / 0.01);
  switch (env) {
    case "pad":
      return (
        Math.min(1, t / Math.min(0.6, dur / 3)) * Math.min(1, (dur - t) / Math.min(0.8, dur / 3))
      );
    case "hold":
      return a * Math.min(1, (dur - t) / 0.02);
    case "bell":
      return a * Math.exp((-3 * t) / dur);
    case "swell": {
      const x = t / dur;
      return Math.sin(Math.PI * x) ** 2;
    }
    default:
      return a * Math.exp((-5 * t) / dur);
  }
}

export function renderSound(sound: Exclude<AlarmSound, "mute">): Float32Array {
  const { length, events } = CLIPS[sound]();
  const n = Math.floor(RATE * length);
  const pcm = new Float32Array(n);
  let seed = 1;
  for (const e of events) {
    const s0 = Math.floor(e.at * RATE);
    const len = Math.min(Math.floor(e.dur * RATE), n - s0);
    if (e.k === "n") {
      let y = 0;
      for (let i = 0; i < len; i++) {
        seed = (seed * 16807) % 2147483647;
        const w = (seed / 2147483647) * 2 - 1;
        y += e.lp * (w - y);
        const t = i / RATE;
        const tr = e.trem ? 0.5 + 0.5 * Math.sin(2 * Math.PI * e.trem * t) : 1;
        pcm[s0 + i]! +=
          y * envAt(e.env, t, e.dur) * e.vol * tr * ((1 / Math.sqrt(Math.max(e.lp, 0.02))) * 0.35);
      }
      continue;
    }
    let ph = 0;
    for (let i = 0; i < len; i++) {
      const t = i / RATE;
      let f = e.f2 ? e.f + (e.f2 - e.f) * (t / e.dur) : e.f;
      if (e.vib) f *= 1 + e.vib[1] * Math.sin(2 * Math.PI * e.vib[0] * t);
      ph += (2 * Math.PI * f) / RATE;
      const x = Math.sin(ph);
      const w =
        e.wave === "sine"
          ? x
          : e.wave === "square"
            ? Math.sign(x)
            : e.wave === "triangle"
              ? (2 / Math.PI) * Math.asin(x)
              : ((ph / Math.PI) % 2) - 1;
      const tr = e.trem ? 0.55 + 0.45 * Math.sin(2 * Math.PI * e.trem * t) : 1;
      pcm[s0 + i]! += w * envAt(e.env, t, e.dur) * e.vol * tr;
    }
  }
  // Normalise so every sound plays at a similar, full loudness.
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(pcm[i]!));
  const g = peak > 0 ? 0.92 / peak : 1;
  for (let i = 0; i < n; i++) pcm[i] = Math.tanh(pcm[i]! * g * 1.1);
  return pcm;
}

export function wavBlob(pcm: Float32Array) {
  const n = pcm.length;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, x: string) =>
    [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + n * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true);
  v.setUint32(28, RATE * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++)
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i]!)) * 0x7fff, true);
  return new Blob([buf], { type: "audio/wav" });
}

export const soundLength = (s: AlarmSound) => (s === "mute" ? 1.5 : CLIPS[s]().length);
