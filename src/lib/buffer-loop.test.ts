import { describe, expect, it } from "vitest";
import { makeLoopChannels, seamLength, trimPadding } from "./buffer-loop";

const RATE = 8000;

/** A smooth test signal: a slow sine, so any jump at the seam would be obvious. */
function tone(seconds: number, pad = 0): Float32Array {
  const n = Math.round(seconds * RATE);
  const out = new Float32Array(n + 2 * pad);
  for (let i = 0; i < n; i++) out[pad + i] = 0.5 * Math.sin((2 * Math.PI * 3 * i) / RATE) + 0.2;
  return out;
}

describe("gap-free ambient buffer loop", () => {
  it("trims the encoder's silent padding at both ends", () => {
    const pad = 400;
    const [start, end] = trimPadding([tone(4, pad)], RATE);
    expect(start).toBe(pad);
    expect(end).toBe(pad + 4 * RATE);
  });

  it("joins end to start with no jump, so the repeat never clicks or stutters", () => {
    for (const seconds of [10, 20.4, 62.7]) {
      const src = tone(seconds);
      const [out] = makeLoopChannels([src], RATE);
      const seam = seamLength(src.length, RATE);
      expect(out!.length).toBe(src.length - seam);
      // Last sample → first sample on repeat is the same step as between neighbours.
      const wrapStep = Math.abs(out![0]! - out![out!.length - 1]!);
      let maxStep = 0;
      for (let i = 1; i < out!.length; i++)
        maxStep = Math.max(maxStep, Math.abs(out![i]! - out![i - 1]!));
      expect(wrapStep).toBeLessThanOrEqual(maxStep * 1.5 + 1e-3);
      // The blend never clips.
      expect(Math.max(...Array.from(out!.subarray(0, seam)).map(Math.abs))).toBeLessThanOrEqual(1);
    }
  });

  it("keeps at most three minutes in memory", () => {
    const [out] = makeLoopChannels([tone(300)], RATE, 180);
    expect(out!.length).toBe(180 * RATE - seamLength(180 * RATE, RATE));
  });

  it("uses a 3 s seam, or a quarter of very short clips", () => {
    expect(seamLength(180 * RATE, RATE)).toBe(3 * RATE);
    expect(seamLength(8 * RATE, RATE)).toBe(2 * RATE);
  });
});
