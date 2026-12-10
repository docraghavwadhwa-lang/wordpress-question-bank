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
