import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { crossfadeFor, crossfadeGains, perceivedGain, SeamlessLoop } from "./seamless-loop";

// Durations of the real files in public/sounds (seconds).
const TRACKS: Record<string, number> = {
  rain: 180.024,
  library: 180,
  cafe: 20.427755,
  whitenoise: 9.952653,
  fireplace: 180,
  keyboard: 62.688,
};

let now = 0;
class FakeAudio {
  static all: FakeAudio[] = [];
  duration: number;
  currentTime = 0;
  volume = 1;
  paused = true;
  loop = false;
  preload = "";
  src = "";
  onerror: (() => void) | null = null;
  private startedAt = 0;
  private startedFrom = 0;
  constructor() {
    this.duration = FakeAudio.nextDuration;
    FakeAudio.all.push(this);
  }
  static nextDuration = 0;
  play() {
    this.paused = false;
    this.startedAt = now;
    this.startedFrom = this.currentTime;
    return Promise.resolve();
  }
  pause() {
    this.sync();
    this.paused = true;
  }
  sync() {
    if (this.paused) return;
    const t = this.startedFrom + (now - this.startedAt) / 1000;
    if (t >= this.duration) {
      FakeAudio.hitEnd++;
      if (!this.loop) this.paused = true;
    }
    this.currentTime = this.loop ? t % this.duration : Math.min(t, this.duration);
  }
  static hitEnd = 0;
  removeAttribute() {}
  load() {}
}

describe("seamless ambient loop", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    now = 0;
    FakeAudio.all = [];
    FakeAudio.hitEnd = 0;
    vi.stubGlobal("Audio", FakeAudio);
    vi.spyOn(performance, "now").mockImplementation(() => now);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("maps the volume slider to an even loudness curve with true silence at 0", () => {
    expect(perceivedGain(0)).toBe(0);
    expect(perceivedGain(-1)).toBe(0);
    expect(perceivedGain(0.05)).toBeCloseTo(0.0025, 5);
    expect(perceivedGain(0.5)).toBe(0.25);
    expect(perceivedGain(1)).toBe(1);
    expect(perceivedGain(2)).toBe(1);
  });

  it("controls loudness through Web Audio gain nodes (iPhone ignores audio.volume)", () => {
    FakeAudio.nextDuration = 60;
    const gains: { gain: { value: number }; connect: () => void; disconnect: () => void }[] = [];
    const ctx = {
      destination: {},
      createGain: () => {
        const g = { gain: { value: 1 }, connect: () => {}, disconnect: () => {} };
        gains.push(g);
        return g;
      },
      createMediaElementSource: () => ({ connect: () => {} }),
    } as unknown as AudioContext;
    const loop = new SeamlessLoop("/sounds/rain.mp3", 0.5, ctx);
    const [a, b] = FakeAudio.all as unknown as (FakeAudio & { muted?: boolean })[];
    expect(a?.volume).toBe(1);
    expect(gains[0]?.gain.value).toBe(0.5);
    expect(gains[1]?.gain.value).toBe(0);
    loop.setVolume(0);
    expect(gains[0]?.gain.value).toBe(0);
    expect(a?.muted).toBe(true);
    loop.setVolume(0.3);
    expect(gains[0]?.gain.value).toBe(0.3);
    expect(a?.muted).toBe(false);
    expect(b?.muted).toBe(true);
    loop.stop();
  });

  it("uses a cross-fade of at most 3 s and never more than a quarter of the track", () => {
    expect(crossfadeFor(180)).toBe(3);
    expect(crossfadeFor(9.952653)).toBeCloseTo(2.488, 2);
    expect(crossfadeFor(NaN)).toBe(0);
  });

  it("keeps the combined loudness steady through the cross-fade", () => {
    for (const p of [0, 0.25, 0.5, 0.75, 1]) {
      const g = crossfadeGains(p);
      expect(g.out ** 2 + g.in ** 2).toBeCloseTo(1, 5);
    }
  });

  for (const [name, duration] of Object.entries(TRACKS)) {
    it(`plays ${name} for 5 minutes with no silence and no hard restart`, async () => {
      FakeAudio.nextDuration = duration;
      const loop = new SeamlessLoop(`/sounds/${name}.mp3`, 0.7);
      await loop.play();
      const a = FakeAudio.all[0]!;
      const b = FakeAudio.all[1]!;
      let silentTicks = 0;
      for (let ms = 0; ms < 5 * 60 * 1000; ms += 50) {
        now += 50;
        a.sync();
        b.sync();
        await vi.advanceTimersByTimeAsync(50);
        const audible = [a, b].some((p) => !p.paused && p.volume > 0.01);
        if (!audible) silentTicks++;
      }
      expect(silentTicks).toBe(0);
      // Neither player ever reached its end and restarted with a gap.
      expect(FakeAudio.hitEnd).toBe(0);
      loop.stop();
      expect(a.paused && b.paused).toBe(true);
    });
  }

  it("never pulses the volume when the phone refuses to start the second player", async () => {
    FakeAudio.nextDuration = 10;
    const loop = new SeamlessLoop("/sounds/whitenoise.mp3", 0.7);
    await loop.play();
    const a = FakeAudio.all[0]!;
    const b = FakeAudio.all[1]!;
    b.play = () => Promise.reject(new Error("NotAllowedError"));
    const levels: number[] = [];
    for (let ms = 0; ms < 60 * 1000; ms += 50) {
      now += 50;
      a.sync();
      await vi.advanceTimersByTimeAsync(50);
      levels.push(a.volume);
    }
    // The first player keeps going at full volume, repeating on its own.
    expect(a.paused).toBe(false);
    expect(Math.min(...levels.slice(-1000))).toBeCloseTo(0.7, 5);
    loop.stop();
  });
});
