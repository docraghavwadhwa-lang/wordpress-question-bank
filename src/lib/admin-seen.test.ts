import { describe, expect, it } from "vitest";
import { unreadSince } from "./admin-seen";

describe("unreadSince", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  it("uses the last 24 hours when never marked read", () => {
    expect(unreadSince(null, now)).toBe("2026-12-09T12:00:00.000Z");
  });
  it("starts after the last mark-as-read", () => {
    expect(unreadSince("2026-12-10T11:00:00.000Z", now)).toBe("2026-12-10T11:00:00.000Z");
  });
  it("ignores a mark older than 24 hours", () => {
    expect(unreadSince("2026-12-01T00:00:00.000Z", now)).toBe("2026-12-09T12:00:00.000Z");
  });
});

describe("readSeenMap", () => {
  it("reads only known page markers", async () => {
    const { readSeenMap } = await import("./admin-seen");
    expect(readSeenMap({ admin_seen_trials: "2026-12-10T10:00:00.000Z", admin_seen_bogus: "x", admin_seen_audit: 5 })).toEqual({ trials: "2026-12-10T10:00:00.000Z" });
    expect(readSeenMap(null)).toEqual({});
  });
  it("supports a longer window", () => {
    const now = Date.parse("2026-12-10T12:00:00Z");
    expect(unreadSince(null, now, 7 * 86_400_000)).toBe("2026-12-03T12:00:00.000Z");
  });
});

describe("SOURCES", () => {
  it("gives every admin page with a badge an update feed", async () => {
    const { SEEN_KEYS, SOURCES, UNREAD_WINDOW } = await import("./admin-seen");
    for (const key of SEEN_KEYS) {
      expect(SOURCES[key].table).toBeTruthy();
      expect(UNREAD_WINDOW[key]).toBeGreaterThan(0);
    }
  });
});
