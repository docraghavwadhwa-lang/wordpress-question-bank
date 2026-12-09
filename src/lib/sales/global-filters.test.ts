import { describe, expect, it } from "vitest";
import type { Lead } from "./types";
import { EMPTY_FILTERS, matchesGlobalFilters, optionsFrom, statusMatches } from "./global-filters";

const DAY = 86400_000;
const now = Date.parse("2026-12-09T12:00:00Z");
function lead(p: Partial<Lead> = {}): Lead {
  return {
    id: "u1", email: "a@b.c", full_name: "Asha", phone: null, college: "AIIMS Delhi", college_state: "Delhi",
    study_year: "Final Year", target_exam: "NEET PG", admission_year: null, city: null, created_at: "", last_sign_in_at: null,
    lead: null, trial: null, trial_request: null,
    paid: { active: false, granted: false, active_plan: null, active_ends_at: null, ever_paid: false, first_paid_at: null, last_ends_at: null },
    ...p,
  } as Lead;
}

describe("sales global filters", () => {
  it("matches college partially and case-insensitively", () => {
    expect(matchesGlobalFilters(lead(), { ...EMPTY_FILTERS, college: "aiims" }, new Set(), now)).toBe(true);
    expect(matchesGlobalFilters(lead(), { ...EMPTY_FILTERS, college: "KMC" }, new Set(), now)).toBe(false);
  });
  it("filters by trial status", () => {
    const onTrial = lead({ trial: { starts_at: new Date(now - DAY).toISOString(), ends_at: new Date(now + DAY).toISOString(), plan_id: "x" } });
    const ended = lead({ trial: { starts_at: new Date(now - 9 * DAY).toISOString(), ends_at: new Date(now - DAY).toISOString(), plan_id: "x" } });
    expect(statusMatches(onTrial, "on_trial", now)).toBe(true);
    expect(statusMatches(ended, "on_trial", now)).toBe(false);
    expect(statusMatches(ended, "trial_ended", now)).toBe(true);
    expect(statusMatches(lead(), "never_paid", now)).toBe(true);
  });
  it("shows only favourites when asked", () => {
    const f = { ...EMPTY_FILTERS, favorites: true };
    expect(matchesGlobalFilters(lead(), f, new Set(["u1"]), now)).toBe(true);
    expect(matchesGlobalFilters(lead(), f, new Set(), now)).toBe(false);
  });
  it("lists options most common first", () => {
    const ls = [lead({ college: "B" }), lead({ college: "A" }), lead({ college: "A" }), lead({ college: null })];
    expect(optionsFrom(ls, (l) => l.college)).toEqual(["A", "B"]);
  });
});
