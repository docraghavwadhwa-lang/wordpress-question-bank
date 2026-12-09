import { describe, expect, it } from "vitest";
import { formatDuration, indiaDate } from "./AppUsageDialog";

describe("app usage helpers", () => {
  it("uses the India calendar day", () => {
    // 20:00 UTC on 9 Dec is 01:30 on 10 Dec in India
    const t = Date.parse("2026-12-09T20:00:00Z");
    expect(indiaDate(0, t)).toBe("2026-12-10");
    expect(indiaDate(1, t)).toBe("2026-12-09");
  });
  it("formats durations", () => {
    expect(formatDuration(20)).toBe("<1 min");
    expect(formatDuration(25 * 60)).toBe("25 min");
    expect(formatDuration(95 * 60)).toBe("1h 35m");
  });
});
