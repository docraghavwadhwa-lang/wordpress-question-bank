import { supabase } from "@/integrations/supabase/client";

const IMAGE_MARK = "\u2063IMG\u2063";

/** Turns explanation HTML into clean, speakable text (no images, tables read row by row). */
export function speakableText(html: string): string {
  return speakableParts(html).join(" ").replace(/\s+/g, " ").trim();
}

/**
 * The explanation split wherever a picture sits, so narration can pause for a moment at each
 * image and then carry on with the text after it.
 */
export function speakableParts(html: string): string[] {
  if (typeof document === "undefined") return [];
  const box = document.createElement("div");
  box.innerHTML = html;
  box.querySelectorAll("script, style, video, audio, button").forEach((n) => n.remove());
  box.querySelectorAll("img, svg, figure").forEach((n) => n.replaceWith(` ${IMAGE_MARK} `));
  box.querySelectorAll("br").forEach((n) => n.replaceWith(". "));
  box.querySelectorAll("p, div, li, tr, h1, h2, h3, h4, h5, h6").forEach((n) => n.append(". "));
  box.querySelectorAll("td, th").forEach((n) => n.append(", "));
  let t = box.textContent ?? "";
  t = t
    .replace(/→|⟶|->/g, " leads to ")
    .replace(/↑/g, " increased ")
    .replace(/↓/g, " decreased ")
    .replace(/≥/g, " greater than or equal to ")
    .replace(/≤/g, " less than or equal to ")
    .replace(/±/g, " plus or minus ")
    .replace(/[•▪●◦■]/g, ". ")
    .replace(/\s*\.\s*(\.\s*)+/g, ". ")
    .replace(/(,\s*)+\./g, ".")
    .replace(/\s+/g, " ");
  return t
    .split(IMAGE_MARK)
    .map((x) =>
      x
        .replace(/\s*\.\s*(\.\s*)+/g, ". ")
        .replace(/^[.\s,]+/, "")
        .trim(),
    )
    .filter((x) => /[a-z0-9]/i.test(x));
}

/** Chunks for narration; `pauseAfter` marks a chunk that ends where a picture is (1 s pause). */
export function narrationChunks(html: string): { text: string; pauseAfter: boolean }[] {
  const parts = speakableParts(html);
  const out: { text: string; pauseAfter: boolean }[] = [];
  parts.forEach((p, i) => {
    const cs = chunkText(p, out.length === 0 ? 900 : 900, out.length === 0);
    cs.forEach((c, k) =>
      out.push({ text: c, pauseAfter: k === cs.length - 1 && i < parts.length - 1 }),
    );
  });
  return out;
}

/** Splits text into chunks the speech service handles quickly, on sentence boundaries. */
export function chunkText(text: string, max = 900, shortFirst = true): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > max) {
      if (cur) (out.push(cur), (cur = ""));
      for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max));
      continue;
    }
    // Keep the first chunk short so audio starts fast.
    const limit = out.length === 0 && shortFirst ? Math.min(max, 160) : max;
    if ((cur + " " + s).trim().length > limit && cur) (out.push(cur), (cur = s));
    else cur = (cur + " " + s).trim();
  }
  if (cur) out.push(cur);
  return out;
}

const VERSION = "v5";
// Erinome: Gemini's clearest female voice, guided to a natural Indian English accent.
export const VOICE = "Erinome";
const SUPABASE_URL =
  (import.meta.env["VITE_SUPABASE_URL"] as string | undefined)?.replace(/\/+$/, "") ?? "";
/** Must match the text normalisation in supabase/functions/explain-audio. */
const normalise = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 1800);

/** Must match audioKey() in supabase/functions/explain-audio. */
export async function audioKey(voice: string, text: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${VERSION}:${voice}:${text}`),
  );
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 40);
}

function pcmToWav(b64: string, sampleRate: number): Blob {
  const bin = atob(b64);
  const pcm = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) pcm[i] = bin.charCodeAt(i);
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  v.setUint32(4, 36 + pcm.length, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, pcm.length, true);
  return new Blob([header, pcm], { type: "audio/wav" });
}

const CACHE = "elixir-explain-audio-v5";
const memory = new Map<string, Promise<string>>();

/**
 * A playable source for one chunk, fastest first:
 * this session → this device's cache → the shared clip library (made once for everyone) → generate now.
 */
export class AudioLimitError extends Error {}
let limitedUntil = 0;
/** True for a while after the voice service said its quota is used up (so taps fall back at once). */
export const voiceLimited = () => Date.now() < limitedUntil;

export function chunkAudio(
  raw: string,
  { generate = true }: { generate?: boolean } = {},
): Promise<string> {
  const text = normalise(raw);
  const mkey = `${VOICE}:${text}`;
  const hit = memory.get(mkey);
  if (hit) return hit;
  if (!generate) return cachedAudio(text);
  const p = (async () => {
    const id = await audioKey(VOICE, text);
    const local = `/__explain-audio/${id}.wav`;
    const shared = SUPABASE_URL
      ? `${SUPABASE_URL}/storage/v1/object/public/explain-audio/${id}.wav`
      : "";
    const cache = typeof caches !== "undefined" ? await caches.open(CACHE).catch(() => null) : null;
    const [cached, head] = await Promise.all([
      cache?.match(local).catch(() => undefined),
      shared ? fetch(shared, { method: "HEAD" }).catch(() => null) : null,
    ]);
    if (cached) return URL.createObjectURL(await cached.blob());
    if (head?.ok) return shared; // streams straight away; the browser caches it for a year
    if (voiceLimited()) throw new AudioLimitError("Voice limit reached");
    const { data, error } = await supabase.functions.invoke("explain-audio", {
      body: { text, voice: VOICE },
    });
    if (data?.url) return data.url as string;
    if (error || !data?.audio) {
      let detail = "";
      try {
        detail = JSON.stringify(
          await (error as { context?: Response } | null)?.context?.clone().json(),
        );
      } catch {
        /* not JSON */
      }
      if (/quota|429|RESOURCE_EXHAUSTED/i.test(detail)) {
        limitedUntil = Date.now() + 10 * 60_000;
        throw new AudioLimitError("Voice limit reached");
      }
      throw new Error((data as { error?: string } | null)?.error ?? error?.message ?? "No audio");
    }
    const blob = pcmToWav(data.audio as string, Number(data.sampleRate) || 24000);
    void cache
      ?.put(local, new Response(blob, { headers: { "Content-Type": "audio/wav" } }))
      .catch(() => undefined);
    return URL.createObjectURL(blob);
  })();
  memory.set(mkey, p);
  p.catch(() => memory.delete(mkey));
  return p;
}

/** A clip someone already generated (this device or the shared library), without generating a new one. */
async function cachedAudio(text: string): Promise<string> {
  const id = await audioKey(VOICE, text);
  const cache = typeof caches !== "undefined" ? await caches.open(CACHE).catch(() => null) : null;
  const local = await cache?.match(`/__explain-audio/${id}.wav`).catch(() => undefined);
  if (local) return URL.createObjectURL(await local.blob());
  const shared = SUPABASE_URL
    ? `${SUPABASE_URL}/storage/v1/object/public/explain-audio/${id}.wav`
    : "";
  const head = shared ? await fetch(shared, { method: "HEAD" }).catch(() => null) : null;
  if (head?.ok) return shared;
  throw new Error("Not cached");
}

const USED_KEY = "elixir-listen-used";
export const markListenUsed = () => {
  try {
    localStorage.setItem(USED_KEY, "1");
  } catch {
    /* private mode */
  }
};
const listenUsed = () => {
  try {
    return localStorage.getItem(USED_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * Start preparing the opening of an explanation in the background, so a tap plays instantly.
 * New clips are only made for students who actually use Listen, so unheard explanations don't
 * use up the voice service's quota.
 */
let warmedAt = 0;
/** Keeps the voice service awake (no audio is made) so the first tap starts quickly. */
function wakeVoiceService() {
  if (!SUPABASE_URL || Date.now() - warmedAt < 4 * 60_000) return;
  warmedAt = Date.now();
  void supabase.functions.invoke("explain-audio", { body: { ping: true } }).catch(() => undefined);
}

export function warmExplanation(html: string) {
  const first = narrationChunks(html)[0]?.text;
  if (!first) return;
  wakeVoiceService();
  const generate = listenUsed() && !voiceLimited();
  void chunkAudio(first, { generate })
    .then((u) => memory.set(`${VOICE}:${normalise(first)}`, Promise.resolve(u)))
    .catch(() => undefined);
}

const FEMALE =
  /female|woman|veena|heera|neerja|kajal|lekha|swara|aditi|raveena|samantha|karen|moira|tessa|fiona|victoria|allison|ava|susan|serena|kate|zira|aria|jenny|sonia|libby|natasha|clara|emma|amy|joanna|salli|kimberly|ivy|nicole|catherine|zoe|martha|sara|isha|priya/i;
const MALE =
  /\bmale\b|\bman\b|rishi|ravi|prabhat|hemant|daniel|alex|fred|david|mark|guy|ryan|thomas|oliver|arthur|aaron|gordon|lee|rocko|eddy|reed|grandpa|junior|ralph|bruce|albert|george|james|matthew|joey|justin|brian|russell|madhur|kunal/i;
/** Device voice fallback: always a female English voice (Indian English first), never a male one. */
export function deviceVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith("en"));
  const score = (v: SpeechSynthesisVoice) =>
    (FEMALE.test(v.name) ? 40 : 0) -
    (MALE.test(v.name) ? 60 : 0) +
    (v.lang === "en-IN" ? 10 : /en-(GB|AU|US)/.test(v.lang) ? 4 : 0) +
    (/natural|neural|premium|enhanced|google/i.test(v.name) ? 3 : 0);
  return [...voices].sort((a, b) => score(b) - score(a))[0] ?? null;
}

/* ---------- one narrator at a time ---------- */
const stoppers = new Set<() => void>();
/** Registers a player; starting any player stops every other one, so two voices never overlap. */
export function claimNarration(stop: () => void) {
  for (const s of [...stoppers]) if (s !== stop) s();
  stoppers.add(stop);
  return () => stoppers.delete(stop);
}

/* ---------- streamed playback: sound starts while the rest is still being spoken ---------- */
type Ctx = AudioContext;
/** Create (inside the tap) the audio context streamed clips play through. */
export function tapAudioContext(): Ctx | null {
  if (typeof window === "undefined") return null;
  const C =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C || typeof ReadableStream === "undefined") return null;
  try {
    // iPhone: play through the silent switch, like the regular audio player does.
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = "playback";
    const ctx = new C();
    void ctx.resume().catch(() => undefined);
    // A blank buffer started inside the tap unlocks output on older iOS.
    const b = ctx.createBuffer(1, 1, 22050);
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.connect(ctx.destination);
    s.start(0);
    return ctx;
  } catch {
    return null;
  }
}

export type StreamPlayer = {
  /** Resolves once the first sound is playing. */
  started: Promise<void>;
  /** Resolves when the clip has finished playing. */
  done: Promise<void>;
  pause(): void;
  resume(): void;
  stop(): void;
};

/**
 * Plays one chunk as it is generated. Returns a ready URL instead when the clip already exists
 * (or the service answered with a whole clip).
 */
export async function streamChunk(
  ctx: Ctx,
  raw: string,
): Promise<{ player: StreamPlayer } | { url: string }> {
  const text = normalise(raw);
  const mkey = `${VOICE}:${text}`;
  const hit = memory.get(mkey);
  if (hit) return { url: await hit };
  if (voiceLimited()) throw new AudioLimitError("Voice limit reached");
  const { data: s } = await supabase.auth.getSession();
  const token = s.session?.access_token;
  const anon = import.meta.env["VITE_SUPABASE_PUBLISHABLE_KEY"] as string | undefined;
  if (!token || !SUPABASE_URL) return { url: await chunkAudio(raw) };
  const res = await fetch(`${SUPABASE_URL}/functions/v1/explain-audio`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(anon ? { apikey: anon } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text, voice: VOICE, stream: true }),
  });
  const type = res.headers.get("content-type") ?? "";
  if (!/audio\/l16/i.test(type) || !res.body) {
    const data = (await res.json().catch(() => null)) as {
      url?: string;
      audio?: string;
      sampleRate?: number;
      detail?: string;
      error?: string;
    } | null;
    if (data?.url) return { url: data.url };
    if (data?.audio) {
      const u = URL.createObjectURL(pcmToWav(data.audio, Number(data.sampleRate) || 24000));
      memory.set(mkey, Promise.resolve(u));
      return { url: u };
    }
    if (/quota|429|RESOURCE_EXHAUSTED/i.test(JSON.stringify(data ?? {}))) {
      limitedUntil = Date.now() + 10 * 60_000;
      throw new AudioLimitError("Voice limit reached");
    }
    throw new Error(data?.error ?? `Audio failed (${res.status})`);
  }

  const rate = Number(res.headers.get("x-sample-rate")) || 24000;
  const reader = res.body.getReader();
  const sources = new Set<AudioBufferSourceNode>();
  const all: Uint8Array[] = [];
  let next = 0;
  let carry: number | null = null;
  let stopped = false;
  let begun = false;
  let resolveStart!: () => void;
  let rejectStart!: (e: unknown) => void;
  const started = new Promise<void>((a, b) => ((resolveStart = a), (rejectStart = b)));
  let resolveDone!: () => void;
  const done = new Promise<void>((a) => (resolveDone = a));
  let pending: Float32Array[] = [];
  let pendingLen = 0;
  let last: AudioBufferSourceNode | null = null;
  let finished = false;

  const flush = () => {
    if (!pendingLen) return;
    const buf = ctx.createBuffer(1, pendingLen, rate);
    const ch = buf.getChannelData(0);
    let o = 0;
    for (const p of pending) (ch.set(p, o), (o += p.length));
    pending = [];
    pendingLen = 0;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    // Small lead so there is never a gap if the network hiccups.
    const at = Math.max(next, ctx.currentTime + (begun ? 0.02 : 0.06));
    src.start(at);
    next = at + buf.duration;
    sources.add(src);
    last = src;
    src.onended = () => {
      sources.delete(src);
      if (finished && src === last) resolveDone();
    };
    if (!begun) ((begun = true), resolveStart());
  };

  void (async () => {
    try {
      for (;;) {
        const { done: end, value } = await reader.read();
        if (stopped) return;
        if (end) break;
        if (!value?.length) continue;
        all.push(value);
        let bytes = value;
        if (carry !== null) {
          const m = new Uint8Array(bytes.length + 1);
          m[0] = carry;
          m.set(bytes, 1);
          bytes = m;
          carry = null;
        }
        if (bytes.length % 2) {
          carry = bytes[bytes.length - 1]!;
          bytes = bytes.subarray(0, bytes.length - 1);
        }
        const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
        const f = new Float32Array(bytes.length / 2);
        for (let i = 0; i < f.length; i++) f[i] = v.getInt16(i * 2, true) / 32768;
        pending.push(f);
        pendingLen += f.length;
        // First piece as soon as there is ~0.2 s of speech; later ones in ~0.4 s blocks.
        if (pendingLen >= rate * (begun ? 0.4 : 0.2)) flush();
      }
      flush();
      finished = true;
      if (!begun) throw new Error("No audio");
      if (!sources.size) resolveDone();
      // Keep the whole clip for replays on this device.
      const total = all.reduce((n, p) => n + p.length, 0);
      const pcm = new Uint8Array(total);
      let o = 0;
      for (const p of all) (pcm.set(p, o), (o += p.length));
      let s2 = "";
      for (let i = 0; i < pcm.length; i += 0x8000)
        s2 += String.fromCharCode(...pcm.subarray(i, i + 0x8000));
      const blob = pcmToWav(btoa(s2), rate);
      memory.set(mkey, Promise.resolve(URL.createObjectURL(blob)));
    } catch (e) {
      if (!begun) rejectStart(e);
      resolveDone();
    }
  })();

  return {
    player: {
      started,
      done,
      pause: () => void ctx.suspend().catch(() => undefined),
      resume: () => void ctx.resume().catch(() => undefined),
      stop: () => {
        stopped = true;
        void reader.cancel().catch(() => undefined);
        for (const s of sources) {
          try {
            s.stop();
          } catch {
            /* already stopped */
          }
        }
        sources.clear();
        resolveDone();
      },
    },
  };
}
