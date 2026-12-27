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

/**
 * Slider position (0–1) → loudness. Ears hear volume logarithmically, so a straight
 * line makes the bottom half of the slider sound almost as loud as the top. A squared
 * curve spreads loudness evenly along the slider, and 0 is true silence.
 */
export function perceivedGain(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  const t = Math.min(1, v);
  return t * t;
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
  /** Waiting for the second player to actually start before fading. */
  private pending = false;
  /**
   * Set when the browser refuses to start the second player outside a tap (iPhone,
   * Android WebView). From then on the first player just repeats on its own instead of
   * retrying every tick, which used to pulse the volume and sound like "tu-tu-tu".
   */
  private crossfadeBlocked = false;
  private fadeOutTimer: ReturnType<typeof setInterval> | null = null;
  /** Per-player gain stages when Web Audio routing is available (needed on iPhone). */
  private gains = new Map<HTMLAudioElement, GainNode>();
  onError: (() => void) | null = null;

  /**
   * `ctx` routes both players through Web Audio gain nodes. iOS (Safari and the app's
   * WebView) ignores `audio.volume` entirely, so without this the slider did nothing.
   */
  constructor(src: string, volume: number, ctx?: AudioContext | null) {
    this.volume = volume;
    const make = () => {
      const a = new Audio();
      a.preload = "auto";
      a.src = src;
      // Safety net: if a cross-fade is ever missed, the track still repeats on its own.
      a.loop = true;
      a.onerror = () => {
        if (!this.stopped) this.onError?.();
      };
      return a;
    };
    this.a = make();
    this.b = make();
    if (ctx) {
      try {
        for (const el of [this.a, this.b]) {
          const gain = ctx.createGain();
          ctx.createMediaElementSource(el).connect(gain);
          gain.connect(ctx.destination);
          el.volume = 1;
          this.gains.set(el, gain);
        }
      } catch {
        this.gains.clear();
      }
    }
    this.level(this.a, volume);
    this.level(this.b, 0);
  }

  /** Set one player's loudness through its gain node, or the element when unrouted. */
  private level(el: HTMLAudioElement, v: number) {
    const x = Math.max(0, Math.min(1, v));
    const gain = this.gains.get(el);
    if (gain) {
      gain.gain.value = x;
      el.muted = x === 0;
    } else {
      el.volume = x;
    }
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
    if (!this.fading) this.level(this.cur, v);
  }

  /** Fades both players out over `ms`, then stops — used when handing over to Web Audio. */
  fadeOutAndStop(ms = 1200) {
    if (this.stopped) return;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const from = [this.a, this.b].map((el) => this.gains.get(el)?.gain.value ?? el.volume);
    const t0 = performance.now();
    this.fadeOutTimer = setInterval(() => {
      const k = Math.max(0, 1 - (performance.now() - t0) / ms);
      this.level(this.a, (from[0] ?? 0) * k);
      this.level(this.b, (from[1] ?? 0) * k);
      if (k <= 0) this.stop();
    }, 50);
  }

  stop() {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.fadeOutTimer) clearInterval(this.fadeOutTimer);
    this.fadeOutTimer = null;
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
    for (const gain of this.gains.values()) {
      try {
        gain.disconnect();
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
      this.level(cur, this.volume * g.out);
      this.level(next, this.volume * g.in);
      if (p >= 1) {
        cur.pause();
        cur.currentTime = 0;
        this.level(next, this.volume);
        this.active = 1 - this.active;
        this.fading = false;
      }
      return;
    }

    if (this.pending || this.crossfadeBlocked) return;
    const fade = crossfadeFor(cur.duration);
    if (!fade || cur.paused) return;
    const remaining = cur.duration - cur.currentTime;
    // Start a little early so a slow timer tick never lets the track hit its end.
    if (remaining <= fade + 0.4) {
      next.currentTime = 0;
      this.level(next, 0);
      this.pending = true;
      const begin = () => {
        if (this.stopped) return;
        this.pending = false;
        const left = cur.duration - cur.currentTime;
        this.fadeLength = Math.max(0.2, Math.min(fade, left > 0.25 ? left - 0.05 : fade));
        this.fading = true;
        this.fadeStartedAt = performance.now();
      };
      let p: Promise<void> | undefined;
      try {
        p = next.play();
      } catch {
        p = Promise.reject(new Error("play failed"));
      }
      (p ?? Promise.resolve()).then(begin, () => {
        // Not allowed to start the second player: keep the first one looping natively.
        this.pending = false;
        this.crossfadeBlocked = true;
        this.level(next, 0);
        this.level(cur, this.volume);
      });
    }
  }
}
