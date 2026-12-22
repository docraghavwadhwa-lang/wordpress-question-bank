// In-app alarms: alarm-clock alarms (saved on this device) and to-do reminders.
// They ring while Elixir is open; when the browser allows notifications, a notification is shown too.

export type Alarm = {
  id: string;
  time: string; // "HH:MM", 24-hour
  label: string;
  days: number[]; // 0 = Sunday … 6 = Saturday; empty = once
  enabled: boolean;
  sound: AlarmSound;
  /** For one-off alarms: the day it was last rung (so it does not ring again). */
  lastRang?: string | undefined;
};
export type AlarmSound = "chime" | "beacon" | "pulse" | "gentle";
export const ALARM_SOUNDS: { value: AlarmSound; label: string }[] = [
  { value: "chime", label: "Glass chime" },
  { value: "beacon", label: "Beacon" },
  { value: "pulse", label: "Pulse" },
  { value: "gentle", label: "Gentle rise" },
];

const KEY = "elixir-alarms-v1";
export const loadAlarms = (): Alarm[] => {
  if (typeof localStorage === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Alarm[];
    // Older versions saved each snooze as an extra one-off alarm; drop the ones that already rang.
    return list.filter((a) => !(/\(snoozed\)/i.test(a.label) && !a.enabled)).map((a) => ({ ...a, label: cleanLabel(a.label) }));
  } catch {
    return [];
  }
};
export const saveAlarms = (a: Alarm[]) => {
  localStorage.setItem(KEY, JSON.stringify(a));
  window.dispatchEvent(new Event("elixir-alarms"));
};

const pad = (n: number) => String(n).padStart(2, "0");
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** The next moment this alarm rings, or null if it's off. */
export function nextRing(a: Alarm, from = new Date()): Date | null {
  if (!a.enabled) return null;
  const [h, m] = a.time.split(":").map(Number) as [number, number];
  for (let i = 0; i < 8; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i, h, m, 0, 0);
    if (d <= from) continue;
    if (a.days.length && !a.days.includes(d.getDay())) continue;
    if (!a.days.length && a.lastRang === dayKey(d)) continue;
    return d;
  }
  return null;
}

/** Alarms whose ring minute is now (checked every few seconds). */
export function dueAlarms(list: Alarm[], now = new Date()): Alarm[] {
  const hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
  return list.filter(
    (a) => a.enabled && a.time === hm && (a.days.length ? a.days.includes(now.getDay()) : true) && a.lastRang !== `${dayKey(now)} ${hm}`,
  );
}
export const markRang = (a: Alarm, now = new Date()): Alarm => ({
  ...a,
  lastRang: `${dayKey(now)} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
  enabled: a.days.length ? a.enabled : false,
});

export function untilText(d: Date, from = new Date()) {
  const mins = Math.round((d.getTime() - from.getTime()) / 60000);
  if (mins < 60) return `in ${mins} min`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return h >= 24 ? `in ${Math.floor(h / 24)}d ${h % 24}h` : `in ${h}h${m ? ` ${m}m` : ""}`;
}

/* ---------- ringing sound ----------
 * Sounds are rendered into small WAV clips and played through one shared <audio> element.
 * iPhone/iPad only let audio play after a tap, and mute Web Audio with the silent switch,
 * so the element is "unlocked" on the first tap anywhere in the app; after that alarms can
 * ring on their own while Elixir is open.
 */
const RATE = 22050;
type Note = { f: number; at: number; dur: number; wave: "sine" | "square" | "triangle"; vol: number };
const PATTERNS: Record<AlarmSound, { notes: Note[]; length: number }> = {
  chime: { length: 1.5, notes: [1319, 1568, 2093].map((f, i) => ({ f, at: i * 0.16, dur: 0.8, wave: "sine" as const, vol: 0.55 })) },
  beacon: { length: 1.2, notes: [0, 0.22, 0.6, 0.82].map((at) => ({ f: 880, at, dur: 0.16, wave: "square" as const, vol: 0.22 })) },
  pulse: { length: 1.1, notes: [0, 0.14, 0.28, 0.42].map((at) => ({ f: 660, at, dur: 0.09, wave: "triangle" as const, vol: 0.6 })) },
  gentle: { length: 1.8, notes: [523, 659, 784].map((f, i) => ({ f, at: i * 0.3, dur: 1.0, wave: "sine" as const, vol: 0.45 })) },
};
const urls = new Map<AlarmSound, string>();
function clipUrl(sound: AlarmSound) {
  const hit = urls.get(sound);
  if (hit) return hit;
  const { notes, length } = PATTERNS[sound];
  const n = Math.floor(RATE * length);
  const pcm = new Float32Array(n);
  for (const no of notes) {
    const s0 = Math.floor(no.at * RATE);
    const len = Math.floor(no.dur * RATE);
    for (let i = 0; i < len && s0 + i < n; i++) {
      const t = i / RATE;
      const ph = 2 * Math.PI * no.f * t;
      const w = no.wave === "sine" ? Math.sin(ph) : no.wave === "square" ? Math.sign(Math.sin(ph)) : (2 / Math.PI) * Math.asin(Math.sin(ph));
      const env = Math.min(1, t / 0.015) * Math.exp((-4 * t) / no.dur);
      pcm[s0 + i]! += w * env * no.vol;
    }
  }
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, x: string) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, n * 2, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i]!)) * 0x7fff, true);
  const url = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  urls.set(sound, url);
  return url;
}

// A tenth of a second of silence, used to unlock the element inside a tap.
let silent: string | null = null;
function silentUrl() {
  if (silent) return silent;
  const n = Math.floor(RATE / 10);
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const str = (o: number, x: string) => [...x].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, "data"); v.setUint32(40, n * 2, true);
  silent = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  return silent;
}
let el: HTMLAudioElement | null = null;
let unlocked = false;
function player() {
  if (!el) {
    el = new Audio();
    el.setAttribute("playsinline", "");
    el.preload = "auto";
  }
  return el;
}
/** Let alarms ring later without a tap: call from any user gesture (done automatically once per page). */
export function unlockAlarmAudio() {
  if (typeof window === "undefined" || unlocked) return;
  try {
    (navigator as Navigator & { audioSession?: { type: string } }).audioSession && ((navigator as Navigator & { audioSession: { type: string } }).audioSession.type = "playback");
  } catch { /* older browsers */ }
  const a = player();
  if (!a.src || a.paused) {
    a.src = silentUrl();
    a.muted = false;
    void a.play().then(() => { unlocked = true; }).catch(() => undefined);
  }
}
if (typeof window !== "undefined") {
  const once = () => {
    unlockAlarmAudio();
    if (unlocked) ["pointerdown", "touchend", "keydown"].forEach((e) => window.removeEventListener(e, once, true));
  };
  ["pointerdown", "touchend", "keydown"].forEach((e) => window.addEventListener(e, once, true));
}

let ramp: number | null = null;
let previewTimer: number | null = null;
export function startRinging(sound: AlarmSound = "chime", { loop = true }: { loop?: boolean } = {}) {
  stopRinging();
  const a = player();
  a.loop = loop;
  a.src = clipUrl(sound);
  a.volume = loop ? 0.5 : 1;
  a.currentTime = 0;
  void a.play().then(() => { unlocked = true; }).catch(() => undefined);
  if (loop) {
    // Get louder over the first ~15 seconds.
    ramp = window.setInterval(() => { a.volume = Math.min(1, a.volume + 0.05); }, 1500);
    navigator.vibrate?.([400, 200, 400, 200, 400]);
  }
}
export function stopRinging() {
  if (ramp) window.clearInterval(ramp);
  if (previewTimer) window.clearTimeout(previewTimer);
  ramp = previewTimer = null;
  if (el) {
    el.pause();
    el.loop = false;
  }
}
/** Plays one round of a sound so it can be heard before saving the alarm. */
export function previewSound(s: AlarmSound, onEnd?: () => void) {
  startRinging(s, { loop: false });
  previewTimer = window.setTimeout(() => { stopRinging(); onEnd?.(); }, PATTERNS[s].length * 1000 + 100);
}

/** Snoozes are kept apart from the alarm list, so a snooze never adds a duplicate alarm. */
export type Snooze = { id: string; alarmId: string | null; title: string; sound: AlarmSound; at: number };
const SNOOZE_KEY = "elixir-alarm-snoozes-v1";
export const loadSnoozes = (): Snooze[] => {
  if (typeof localStorage === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? "[]") as Snooze[]; } catch { return []; }
};
export const saveSnoozes = (l: Snooze[]) => {
  localStorage.setItem(SNOOZE_KEY, JSON.stringify(l));
  window.dispatchEvent(new Event("elixir-alarms"));
};
/** Removes any "(snoozed)" left in labels by older versions. */
export const cleanLabel = (l: string) => l.replace(/(\s*\(snoozed\))+/gi, "").trim();

export async function askNotificationPermission() {
  if (typeof Notification === "undefined") return false;
  if (Notification.permission === "granted") return true;
  if (Notification.permission === "denied") return false;
  return (await Notification.requestPermission()) === "granted";
}
export function notify(title: string, body: string) {
  try {
    if (typeof Notification !== "undefined" && Notification.permission === "granted" && document.hidden) new Notification(title, { body, icon: "/apple-touch-icon.png" });
  } catch {
    /* ignore */
  }
}
