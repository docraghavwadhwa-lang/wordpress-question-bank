import { describe, expect, it } from "vitest";
import { matchStudents, normalizeSearch } from "./StudentSearch";
import type { Scored } from "./shared";

const mk = (id: string, full_name: string | null, email: string, phone: string | null = null, college: string | null = null) =>
  ({ lead: { id, full_name, email, phone, college }, p: {}, queue: null }) as unknown as Scored;

const items = [
  mk("1", "Rahul Sharma", "rahul@x.com", "+91 98765 43210", "AIIMS Delhi"),
  mk("2", "Priya Rahulkar", "priya@x.com", "9123456789"),
  mk("3", null, "anon.student@x.com"),
  mk("4", "Arjun Mehta", "arjun@x.com", null, "KMC Manipal"),
];

describe("sales student search", () => {
  it("normalizes case, accents and spaces", () => {
    expect(normalizeSearch("  Rāhul   SHARMA ")).toBe("rahul sharma");
  });
  it("finds by name and ranks name-start matches first", () => {
    expect(matchStudents(items, "rahul").map((s) => s.lead.id)).toEqual(["1", "2"]);
    expect(matchStudents(items, "sharma rahul").map((s) => s.lead.id)).toEqual(["1"]);
  });
  it("finds by email, phone digits and college", () => {
    expect(matchStudents(items, "anon").map((s) => s.lead.id)).toEqual(["3"]);
    expect(matchStudents(items, "98765 432").map((s) => s.lead.id)).toEqual(["1"]);
    expect(matchStudents(items, "manipal").map((s) => s.lead.id)).toEqual(["4"]);
  });
  it("returns nothing for an empty query", () => {
    expect(matchStudents(items, "  ")).toEqual([]);
  });
});
