import { describe, expect, it } from "vitest";
import {
  draftProblem,
  endOfDayIST,
  isPersonalFor,
  personalCode,
  personalPayload,
  personalStatus,
  togglePayload,
  usableBy,
  validCode,
} from "./personal-coupons";
import type { Offer } from "./types";

const seq = () => {
  let i = 0;
  return () => (i++ % 7) / 7;
};
const base: Offer = {
  id: "o1",
  name: "Special offer for Raghav",
  kind: "custom",
  code: "RAGHAV20-ABCD",
  plan_ids: [],
  months: [],
  discount_type: "percent",
  discount_value: 20,
  audience: "student",
  audience_value: "u1",
  starts_at: null,
  ends_at: null,
  seat_limit: 1,
  one_per_student: true,
  combinable: false,
  group_min: null,
  enabled: true,
  approved_reason: null,
  notes: null,
  created_at: "2026-12-08T00:00:00Z",
};
const draft = {
  userId: "u1",
  studentName: "Raghav Wadhwa",
  code: "RAGHAV20-ABCD",
  type: "percent" as const,
  value: 20,
  planIds: [],
  months: [],
  validUntil: null,
  note: "",
  reason: "",
};

describe("personal coupons", () => {
  it("makes valid codes from the student's first name", () => {
    expect(personalCode("Raghav Wadhwa", "percent", 20, seq())).toMatch(/^RAGHAV20-[A-Z2-9]{4}$/);
    expect(personalCode("Dr. Ānya K", "amount", 50000, seq())).toMatch(/^ANYA500-/);
    expect(personalCode(null, "amount", 0, seq())).toMatch(/^ELIXIR-/);
    expect(validCode(personalCode("A".repeat(40), "amount", 99999900))).toBe(true);
  });

  it("locks the offer to one student", () => {
    expect(isPersonalFor(base, "u1")).toBe(true);
    expect(isPersonalFor(base, "u2")).toBe(false);
    expect(usableBy(base, "u2")).toBe(false);
    expect(usableBy({ audience: "everyone", audience_value: null }, "u2")).toBe(true);
  });

  it("builds a single-use, student-only payload for percent and fixed discounts", () => {
    const p = personalPayload({ ...draft, validUntil: "2026-12-15" });
    expect(p).toMatchObject({
      audience: "student",
      audience_value: "u1",
      discount_type: "percent",
      discount_value: 20,
      seat_limit: 1,
      one_per_student: true,
      enabled: true,
      name: "Special offer for Raghav",
      ends_at: "2026-12-15T18:29:59.000Z",
    });
    expect(personalPayload({ ...draft, type: "amount", value: 50000 }).discount_type).toBe(
      "amount",
    );
  });

  it("rejects bad drafts", () => {
    expect(draftProblem(draft)).toBeNull();
    expect(draftProblem({ ...draft, value: 0 })).toMatch(/1 to 100/);
    expect(draftProblem({ ...draft, value: 101 })).toMatch(/1 to 100/);
    expect(draftProblem({ ...draft, type: "amount", value: 50 })).toMatch(/₹1/);
    expect(draftProblem({ ...draft, code: "x" })).toMatch(/3–32/);
    expect(draftProblem({ ...draft, validUntil: "2020-01-01" })).toMatch(/passed/);
    expect(endOfDayIST("nope")).toBeNull();
  });

  it("reports status", () => {
    const now = Date.parse("2026-12-08T10:00:00Z");
    expect(personalStatus(base, now)).toBe("active");
    expect(personalStatus({ ...base, enabled: false }, now)).toBe("paused");
    expect(personalStatus({ ...base, ends_at: "2026-12-01T00:00:00Z" }, now)).toBe("expired");
    expect(personalStatus({ ...base, purchases: 1 }, now)).toBe("used");
    expect(personalStatus({ ...base, starts_at: "2026-12-20T00:00:00Z" }, now)).toBe("scheduled");
  });

  it("toggles without changing anything else", () => {
    const t = togglePayload(base, false);
    expect(t.enabled).toBe(false);
    expect(t).toMatchObject({ id: "o1", code: base.code, audience_value: "u1", seat_limit: 1 });
  });
});
