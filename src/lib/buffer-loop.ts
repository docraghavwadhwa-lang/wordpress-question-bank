/**
 * Sample-accurate endless loop for ambient tracks, played by Web Audio.
 *
 * The audio is decoded once and turned into a buffer whose end flows straight into its
 * start (the tail is cross-faded into the head inside the buffer itself). An
 * AudioBufferSourceNode then repeats it with `loop = true`, so the repeat is handled by
 * the audio hardware clock: no timers, no second player that needs its own permission
 * to start, and nothing that a busy or throttled page can interrupt. That removes the
 * stutter ("tu-tu-tu") that the old two-player cross-fade produced at the end of a track.
 */

/** Longest stretch kept in memory, in seconds (decoded audio is large). */
export const MAX_LOOP_SECONDS = 180;
/** Cross-fade baked into the seam: up to 3 s, never more than a quarter of the clip. */
export const SEAM_SECONDS = 3;
/** Samples below this are treated as the encoder's silent padding and trimmed. */
const SILENCE = 1e-4;

export function seamLength(samples: number, rate: number): number {
  return Math.max(0, Math.min(Math.round(SEAM_SECONDS * rate), Math.floor(samples / 4)));
}

/** Range [start, end) without the silent padding MP3 encoders add at both ends (max 0.25 s). */
export function trimPadding(channels: Float32Array[], rate: number): [number, number] {
  const n = channels[0]?.length ?? 0;
  const limit = Math.min(Math.round(0.25 * rate), Math.floor(n / 8));
  const loud = (i: number) => channels.some((c) => Math.abs(c[i] ?? 0) > SILENCE);
  let start = 0;
  while (start < limit && !loud(start)) start++;
  let end = n;
  while (n - end < limit && end > start + 1 && !loud(end - 1)) end--;
  return [start, end];
}

/**
 * Builds the looping clip. With the clip s (length L) and seam F, the result has length
 * L − F: its first F samples blend s's head (fading in) with s's last F samples (fading
 * out, equal power), the rest is s unchanged. So the last sample of the result is
 * followed, on repeat, by exactly the sample that came after it in the original.
 */
export function makeLoopChannels(
  channels: Float32Array[],
  rate: number,
  maxSeconds = MAX_LOOP_SECONDS,
): Float32Array[] {
  const [start, end] = trimPadding(channels, rate);
  const len = Math.min(end - start, Math.round(maxSeconds * rate));
  const seam = seamLength(len, rate);
  const outLen = len - seam;
  return channels.map((c) => {
    const s = c.subarray(start, start + len);
    const out = new Float32Array(outLen);
    out.set(s.subarray(seam, outLen), seam);
    for (let i = 0; i < seam; i++) {
      const t = (i + 0.5) / seam;
      out[i] = s[i]! * Math.sin((t * Math.PI) / 2) + s[outLen + i]! * Math.cos((t * Math.PI) / 2);
    }
    return out;
  });
}

const cache = new Map<string, Promise<AudioBuffer>>();
const ready = new Set<string>();

/** Fetches, decodes and prepares a track once; only the most recent two are kept. */
export function loadLoopBuffer(ctx: AudioContext, url: string): Promise<AudioBuffer> {
  const hit = cache.get(url);
  if (hit) return hit;
  const job = (async () => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const bytes = await res.arrayBuffer();
    const decoded = await new Promise<AudioBuffer>((resolve, reject) => {
      // Callback form too: older Safari has no promise version.
      const p = ctx.decodeAudioData(bytes, resolve, reject);
      p?.then(resolve, reject);
    });
    const src: Float32Array[] = [];
    for (let ch = 0; ch < decoded.numberOfChannels; ch++) src.push(decoded.getChannelData(ch));
    const looped = makeLoopChannels(src, decoded.sampleRate);
    const buf = ctx.createBuffer(looped.length, looped[0]!.length, decoded.sampleRate);
    looped.forEach((data, ch) => buf.getChannelData(ch).set(data));
    return buf;
  })();
  cache.set(url, job);
  job.then(
    () => ready.add(url),
    () => cache.delete(url),
  );
  while (cache.size > 2) {
    const oldest = cache.keys().next().value as string;
    cache.delete(oldest);
    ready.delete(oldest);
  }
  return job;
}

export function isLoopBufferReady(url: string): boolean {
  return ready.has(url) && cache.has(url);
}

/** One playing loop with its own volume stage. */
export class BufferLoop {
  private src: AudioBufferSourceNode;
  private gain: GainNode;
  private stopped = false;

  constructor(
    private ctx: AudioContext,
    buffer: AudioBuffer,
    volume: number,
    fadeInSeconds = 0,
  ) {
    this.gain = ctx.createGain();
    this.gain.connect(ctx.destination);
    this.src = ctx.createBufferSource();
    this.src.buffer = buffer;
    this.src.loop = true;
    this.src.connect(this.gain);
    const now = ctx.currentTime;
    if (fadeInSeconds > 0) {
      this.gain.gain.setValueAtTime(0, now);
      this.gain.gain.linearRampToValueAtTime(volume, now + fadeInSeconds);
    } else {
      this.gain.gain.setValueAtTime(volume, now);
    }
    this.src.start();
  }

  setVolume(v: number) {
    if (this.stopped) return;
    const g = this.gain.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setTargetAtTime(Math.max(0, Math.min(1, v)), now, 0.04);
  }

  stop() {
    if (this.stopped) return;
    this.stopped = true;
    const now = this.ctx.currentTime;
    try {
      // A 60 ms fade avoids a click when stopping mid-waveform.
      this.gain.gain.cancelScheduledValues(now);
      this.gain.gain.setTargetAtTime(0, now, 0.015);
      this.src.stop(now + 0.08);
    } catch {
      /* already stopped */
    }
    window.setTimeout(() => {
      try {
        this.src.disconnect();
        this.gain.disconnect();
      } catch {
        /* ignore */
      }
    }, 200);
  }
}
