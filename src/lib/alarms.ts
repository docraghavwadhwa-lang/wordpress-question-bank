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
    return JSON.parse(localStorage.getItem(KEY) ?? "[]") as Alarm[];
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

/* ---------- ringing sound ---------- */
let ctx: AudioContext | null = null;
let timer: number | null = null;
export function startRinging(sound: AlarmSound = "chime") {
  stopRinging();
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  ctx ??= new AC();
  if (ctx.state === "suspended") void ctx.resume();
  const beep = (f: number, at: number, dur: number, type: OscillatorType, vol: number) => {
    const c = ctx!;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, c.currentTime + at);
    g.gain.exponentialRampToValueAtTime(vol, c.currentTime + at + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + dur);
    o.connect(g).connect(c.destination);
    o.start(c.currentTime + at);
    o.stop(c.currentTime + at + dur + 0.05);
  };
  let round = 0;
  const play = () => {
    round++;
    const loud = Math.min(0.35, 0.12 + round * 0.02);
    if (sound === "chime") [1319, 1568, 2093].forEach((f, i) => beep(f, i * 0.16, 0.7, "sine", loud));
    if (sound === "beacon") [880, 0, 880].forEach((f, i) => f && beep(f, i * 0.22, 0.18, "square", loud * 0.5));
    if (sound === "pulse") [660, 660, 660, 660].forEach((f, i) => beep(f, i * 0.14, 0.09, "triangle", loud));
    if (sound === "gentle") [523, 659, 784].forEach((f, i) => beep(f, i * 0.3, 0.9, "sine", Math.min(loud, 0.08 + round * 0.02)));
  };
  play();
  timer = window.setInterval(play, 1500);
  navigator.vibrate?.([400, 200, 400]);
}
export function stopRinging() {
  if (timer) window.clearInterval(timer);
  timer = null;
}
export function previewSound(s: AlarmSound) {
  startRinging(s);
  window.setTimeout(stopRinging, 1400);
}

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
