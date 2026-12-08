/**
 * Plays an audio file in an endless, gap-free loop.
 *
 * A plain `<audio loop>` restarts an MP3 with a short gap and an abrupt cut, so the
 * last moments of the track are lost at every seam. Instead two players take turns:
 * shortly before the active one reaches the end, the other starts from the top and
 * the two are cross-faded (equal-power), so the full track plays every time and the
 * loop never stops until `stop()` is called.
 */
export const MAX_CROSSFADE_SECONDS = 3;
const TICK_MS = 100;

/** Cross-fade length for a track: up to 3 s, never more than a quarter of the track. */
export function crossfadeFor(duration: number): number {
  if (!Number.isFinite(duration) || duration <= 0) return 0;
  return Math.min(MAX_CROSSFADE_SECONDS, duration / 4);
}

/** Equal-power gains for a cross-fade at progress p (0 → 1). */
export function crossfadeGains(p: number): { out: number; in: number } {
  const t = Math.max(0, Math.min(1, p));
  return { out: Math.cos((t * Math.PI) / 2), in: Math.sin((t * Math.PI) / 2) };
}

export class SeamlessLoop {
  private a: HTMLAudioElement;
  private b: HTMLAudioElement;
  private active = 0;
  private fading = false;
  private fadeStartedAt = 0;
  private fadeLength = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private volume: number;
  private stopped = false;
  onError: (() => void) | null = null;

  constructor(src: string, volume: number) {
    this.volume = volume;
    const make = () => {
      const a = new Audio();
      a.preload = "auto";
      a.src = src;
      // Safety net: if a cross-fade is ever missed, the track still repeats on its own.
      a.loop = true;
      a.volume = volume;
      a.onerror = () => {
        if (!this.stopped) this.onError?.();
      };
      return a;
    };
    this.a = make();
    this.b = make();
    this.b.volume = 0;
  }

  private get cur() {
    return this.active === 0 ? this.a : this.b;
  }

  private get next() {
    return this.active === 0 ? this.b : this.a;
  }

  play(): Promise<void> {
    const p = this.a.play();
    this.timer = setInterval(() => this.tick(), TICK_MS);
    return p ?? Promise.resolve();
  }

  setVolume(v: number) {
    this.volume = v;
    if (!this.fading) this.cur.volume = v;
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const a of [this.a, this.b]) {
      try {
        a.pause();
        a.currentTime = 0;
        a.removeAttribute("src");
        a.load();
      } catch {
        /* ignore */
      }
    }
  }

  private tick() {
    if (this.stopped) return;
    const cur = this.cur;
    const next = this.next;

    if (this.fading) {
      const p = (performance.now() - this.fadeStartedAt) / (this.fadeLength * 1000);
      const g = crossfadeGains(p);
      cur.volume = this.volume * g.out;
      next.volume = this.volume * g.in;
      if (p >= 1) {
        cur.pause();
        cur.currentTime = 0;
        next.volume = this.volume;
        this.active = 1 - this.active;
        this.fading = false;
      }
      return;
    }

    const fade = crossfadeFor(cur.duration);
    if (!fade || cur.paused) return;
    const remaining = cur.duration - cur.currentTime;
    // Start a little early so a slow timer tick never lets the track hit its end.
    if (remaining <= fade + 0.4) {
      this.fadeLength = Math.max(0.2, Math.min(fade, remaining - 0.05));
      next.currentTime = 0;
      next.volume = 0;
      const p = next.play();
      p?.catch(() => {
        /* the active player keeps looping on its own */
        this.fading = false;
      });
      this.fading = true;
      this.fadeStartedAt = performance.now();
    }
  }
}
