import { describe, expect, it } from "vitest";
import { dailyMcqTarget } from "./mcq-target";

describe("dailyMcqTarget", () => {
  it("matches the blog's worked example", () => {
    expect(dailyMcqTarget({ questions: 12000, days: 150, revisionPercent: 30, restDaysPerWeek: 1 })).toEqual({ total: 15600, studyDays: 129, perDay: 121 });
  });
  it("returns null without questions or days", () => {
    expect(dailyMcqTarget({ questions: 0, days: 10, revisionPercent: 0, restDaysPerWeek: 0 })).toBeNull();
    expect(dailyMcqTarget({ questions: 100, days: NaN, revisionPercent: 0, restDaysPerWeek: 0 })).toBeNull();
  });
  it("always leaves at least one study day", () => {
    expect(dailyMcqTarget({ questions: 10, days: 1, revisionPercent: 0, restDaysPerWeek: 6 })?.studyDays).toBe(1);
  });
});
