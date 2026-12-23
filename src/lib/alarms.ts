import { RATE, renderSound, soundLength, wavBlob, isSound, type AlarmSound } from "./alarm-sounds";
// In-app alarms: alarm-clock alarms (saved on this device) and to-do reminders.
// They ring while Elixir is open; when the browser allows notifications, a notification is shown too.

export type Alarm = {
  id: string;
  time: string; // "HH:MM", 24-hour
  label: string;
  days: number[]; // 0 = Sunday … 6 = Saturday; empty = once
  enabled: boolean;
  sound: AlarmSound;
  /** Volume rises gradually over the first 30 seconds, then stays at full. */
  gentle?: boolean;
  mission?: WakeMission;
  /** For one-off alarms: the day it was last rung (so it does not ring again). */
  lastRang?: string | undefined;
};
export type { AlarmSound } from "./alarm-sounds";
export { ALARM_SOUNDS, SOUND_CATEGORIES, soundLabel, soundCategory } from "./alarm-sounds";

/** A task to finish before an alarm can be turned off. */
export type WakeMission = {
  kind: "none" | "questions" | "math" | "tiles";
  /** How many questions / sums / rounds. */
  count: number;
  /** Difficulty 1 (easy) … 5 (hard), for math and colour tiles. */
  level: number;
};
export const NO_MISSION: WakeMission = { kind: "none", count: 3, level: 2 };
export const MISSION_KINDS: {
  kind: WakeMission["kind"];
  label: string;
  emoji: string;
  text: string;
}[] = [
  { kind: "none", label: "No mission", emoji: "⏰", text: "Stop with one tap" },
  {
    kind: "questions",
    label: "Solve questions",
    emoji: "🩺",
    text: "Random MCQs from Elixir tests",
  },
  { kind: "math", label: "Math", emoji: "➗", text: "Quick arithmetic sums" },
  { kind: "tiles", label: "Find colour tiles", emoji: "🟨", text: "Remember the lit tiles" },
];

const KEY = "elixir-alarms-v1";
export const loadAlarms = (): Alarm[] => {
  if (typeof localStorage === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Alarm[];
    // Older versions saved each snooze as an extra one-off alarm; drop the ones that already rang.
    return list
      .filter((a) => !(/\(snoozed\)/i.test(a.label) && !a.enabled))
      .map((a) => ({
        ...a,
        label: cleanLabel(a.label),
        sound: isSound(a.sound) ? a.sound : "chime",
      }));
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
    (a) =>
      a.enabled &&
      a.time === hm &&
      (a.days.length ? a.days.includes(now.getDay()) : true) &&
      a.lastRang !== `${dayKey(now)} ${hm}`,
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
const urls = new Map<AlarmSound, string>();
function clipUrl(sound: AlarmSound) {
  const hit = urls.get(sound);
  if (hit) return hit;
  const url = URL.createObjectURL(
    sound === "mute" ? wavBlob(new Float32Array(RATE)) : wavBlob(renderSound(sound)),
  );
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
    (navigator as Navigator & { audioSession?: { type: string } }).audioSession &&
      ((navigator as Navigator & { audioSession: { type: string } }).audioSession.type =
        "playback");
  } catch {
    /* older browsers */
  }
  const a = player();
  if (!a.src || a.paused) {
    a.src = silentUrl();
    a.muted = false;
    void a
      .play()
      .then(() => {
        unlocked = true;
      })
      .catch(() => undefined);
  }
}
if (typeof window !== "undefined") {
  const once = () => {
    unlockAlarmAudio();
    if (unlocked)
      ["pointerdown", "touchend", "keydown"].forEach((e) =>
        window.removeEventListener(e, once, true),
      );
  };
  ["pointerdown", "touchend", "keydown"].forEach((e) => window.addEventListener(e, once, true));
}

let ramp: number | null = null;
let previewTimer: number | null = null;
let buzz: number | null = null;
/** Ring a sound. `gentle` starts quietly and rises to full volume over 30 seconds, then holds. */
export function startRinging(
  sound: AlarmSound = "chime",
  { loop = true, gentle = false }: { loop?: boolean; gentle?: boolean } = {},
) {
  stopRinging();
  const a = player();
  a.loop = loop;
  a.src = clipUrl(sound);
  const t0 = Date.now();
  a.volume = loop && gentle ? 0.08 : 1;
  a.currentTime = 0;
  void a
    .play()
    .then(() => {
      unlocked = true;
    })
    .catch(() => undefined);
  if (loop) {
    if (gentle)
      ramp = window.setInterval(() => {
        a.volume = Math.min(1, 0.08 + 0.92 * ((Date.now() - t0) / 30_000));
      }, 250);
    const vib = () =>
      navigator.vibrate?.(sound === "mute" ? [600, 300, 600, 300, 600] : [400, 200, 400, 200, 400]);
    vib();
    buzz = window.setInterval(vib, 3000);
  }
}
export function stopRinging() {
  if (ramp) window.clearInterval(ramp);
  if (buzz) window.clearInterval(buzz);
  if (previewTimer) window.clearTimeout(previewTimer);
  ramp = previewTimer = buzz = null;
  try {
    navigator.vibrate?.(0);
  } catch {
    /* unsupported */
  }
  if (el) {
    el.pause();
    el.loop = false;
  }
}
/** Plays one round of a sound so it can be heard before saving the alarm. */
export function previewSound(s: AlarmSound, onEnd?: () => void) {
  startRinging(s, { loop: false });
  if (s === "mute") navigator.vibrate?.(400);
  previewTimer = window.setTimeout(
    () => {
      stopRinging();
      onEnd?.();
    },
    Math.min(6, soundLength(s)) * 1000 + 100,
  );
}

/** Snoozes are kept apart from the alarm list, so a snooze never adds a duplicate alarm. */
export type Snooze = {
  id: string;
  alarmId: string | null;
  title: string;
  sound: AlarmSound;
  at: number;
};
const SNOOZE_KEY = "elixir-alarm-snoozes-v1";
export const loadSnoozes = (): Snooze[] => {
  if (typeof localStorage === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(SNOOZE_KEY) ?? "[]") as Snooze[];
  } catch {
    return [];
  }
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
    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "granted" &&
      document.hidden
    )
      new Notification(title, { body, icon: "/apple-touch-icon.png" });
  } catch {
    /* ignore */
  }
}
