import { supabase } from "@/integrations/supabase/client";

/** Turns explanation HTML into clean, speakable text (no images, tables read row by row). */
export function speakableText(html: string): string {
  if (typeof document === "undefined") return "";
  const box = document.createElement("div");
  box.innerHTML = html;
  box.querySelectorAll("img, script, style, svg, video, audio, button").forEach((n) => n.remove());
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
    .replace(/\s+/g, " ")
    .replace(/^[.\s,]+/, "")
    .trim();
  return t;
}

/** Splits text into chunks the speech service handles quickly, on sentence boundaries. */
export function chunkText(text: string, max = 900): string[] {
  const sentences = text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text];
  const out: string[] = [];
  let cur = "";
  for (const raw of sentences) {
    const s = raw.trim();
    if (!s) continue;
    if (s.length > max) {
      if (cur) out.push(cur), (cur = "");
      for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max));
      continue;
    }
    // Keep the first chunk short so audio starts fast.
    const limit = out.length === 0 ? Math.min(max, 160) : max;
    if ((cur + " " + s).trim().length > limit && cur) out.push(cur), (cur = s);
    else cur = (cur + " " + s).trim();
  }
  if (cur) out.push(cur);
  return out;
}

const VERSION = "v2";
export const VOICE = "Kore";
const SUPABASE_URL = (import.meta.env['VITE_SUPABASE_URL'] as string | undefined)?.replace(/\/+$/, "") ?? "";
/** Must match the text normalisation in supabase/functions/explain-audio. */
const normalise = (t: string) => t.replace(/\s+/g, " ").trim().slice(0, 1800);

/** Must match audioKey() in supabase/functions/explain-audio. */
export async function audioKey(voice: string, text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${VERSION}:${voice}:${text}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 40);
}

function pcmToWav(b64: string, sampleRate: number): Blob {
  const bin = atob(b64);
  const pcm = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) pcm[i] = bin.charCodeAt(i);
  const header = new ArrayBuffer(44);
  const v = new DataView(header);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF"); v.setUint32(4, 36 + pcm.length, true); w(8, "WAVE"); w(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true); v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, "data"); v.setUint32(40, pcm.length, true);
  return new Blob([header, pcm], { type: "audio/wav" });
}

const CACHE = "elixir-explain-audio-v2";
const memory = new Map<string, Promise<string>>();

/**
 * A playable source for one chunk, fastest first:
 * this session → this device's cache → the shared clip library (made once for everyone) → generate now.
 */
export class AudioLimitError extends Error {}
let limitedUntil = 0;
/** True for a while after the voice service said its quota is used up (so taps fall back at once). */
export const voiceLimited = () => Date.now() < limitedUntil;

export function chunkAudio(raw: string, { generate = true }: { generate?: boolean } = {}): Promise<string> {
  const text = normalise(raw);
  const mkey = `${VOICE}:${text}`;
  const hit = memory.get(mkey);
  if (hit) return hit;
  if (!generate) return cachedAudio(text);
  const p = (async () => {
    const id = await audioKey(VOICE, text);
    const local = `/__explain-audio/${id}.wav`;
    const shared = SUPABASE_URL ? `${SUPABASE_URL}/storage/v1/object/public/explain-audio/${id}.wav` : "";
    const cache = typeof caches !== "undefined" ? await caches.open(CACHE).catch(() => null) : null;
    const [cached, head] = await Promise.all([
      cache?.match(local).catch(() => undefined),
      shared ? fetch(shared, { method: "HEAD" }).catch(() => null) : null,
    ]);
    if (cached) return URL.createObjectURL(await cached.blob());
    if (head?.ok) return shared; // streams straight away; the browser caches it for a year
    if (voiceLimited()) throw new AudioLimitError("Voice limit reached");
    const { data, error } = await supabase.functions.invoke("explain-audio", { body: { text, voice: VOICE } });
    if (data?.url) return data.url as string;
    if (error || !data?.audio) {
      let detail = "";
      try { detail = JSON.stringify(await (error as { context?: Response } | null)?.context?.clone().json()); } catch { /* not JSON */ }
      if (/quota|429|RESOURCE_EXHAUSTED/i.test(detail)) {
        limitedUntil = Date.now() + 10 * 60_000;
        throw new AudioLimitError("Voice limit reached");
      }
      throw new Error((data as { error?: string } | null)?.error ?? error?.message ?? "No audio");
    }
    const blob = pcmToWav(data.audio as string, Number(data.sampleRate) || 24000);
    void cache?.put(local, new Response(blob, { headers: { "Content-Type": "audio/wav" } })).catch(() => undefined);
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
  const shared = SUPABASE_URL ? `${SUPABASE_URL}/storage/v1/object/public/explain-audio/${id}.wav` : "";
  const head = shared ? await fetch(shared, { method: "HEAD" }).catch(() => null) : null;
  if (head?.ok) return shared;
  throw new Error("Not cached");
}

const USED_KEY = "elixir-listen-used";
export const markListenUsed = () => { try { localStorage.setItem(USED_KEY, "1"); } catch { /* private mode */ } };
const listenUsed = () => { try { return localStorage.getItem(USED_KEY) === "1"; } catch { return false; } };

/**
 * Start preparing the opening of an explanation in the background, so a tap plays instantly.
 * New clips are only made for students who actually use Listen, so unheard explanations don't
 * use up the voice service's quota.
 */
export function warmExplanation(html: string) {
  const text = speakableText(html);
  if (!text) return;
  const first = chunkText(text)[0];
  if (!first) return;
  const generate = listenUsed() && !voiceLimited();
  void chunkAudio(first, { generate }).then((u) => memory.set(`${VOICE}:${normalise(first)}`, Promise.resolve(u))).catch(() => undefined);
}

/** Device voice fallback, preferring Indian English, then any English voice. */
export function deviceVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === "undefined") return null;
  const voices = speechSynthesis.getVoices();
  const score = (v: SpeechSynthesisVoice) =>
    (v.lang === "en-IN" ? 10 : v.lang.startsWith("en") ? 4 : 0) +
    (/natural|neural|premium|enhanced|google/i.test(v.name) ? 3 : 0);
  return [...voices].sort((a, b) => score(b) - score(a))[0] ?? null;
}
