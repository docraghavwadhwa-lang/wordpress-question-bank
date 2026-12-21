import { describe, expect, it } from "vitest";
import { grandKind, groupBySubject, sortGrand, testNumber, testSubject } from "./test-order";
import type { TestRow } from "./tests";

const row = (title: string, series = "Test Series", session = "2024 - 25") =>
  ({ id: title + session, title, series, session, sort_order: 0, num_questions: 200, total_marks: 800, duration_minutes: 180, is_free: false }) as TestRow;

describe("test ordering", () => {
  it("reads numbers and roman numerals", () => {
    expect(testNumber("Grand Test 20")).toBe(20);
    expect(testNumber("Grand Test Iv")).toBe(4);
    expect(testNumber("M13 Pathology Slides (Image Mcqs)")).toBe(13);
    expect(testNumber("Forensic Medicine St1")).toBe(1);
    expect(testNumber("Grand Test 1 (Inicet Pattern)")).toBe(1);
  });
  it("puts grand tests 1→21 first, then INI-CET pattern, mocks and recalls", () => {
    const titles = ["Grand Test 20", "Neet Recall 2 August 2024", "Grand Test 2 (Inicet Pattern)", "Grand Test 3", "Ini Cet Nov 2024 Recall", "Grand Test 1", "Grand test Neet Pg Mock 2024 (New Neet Pg Pattern)", "Inicet Recall May 2024", "Grand Test 1 (Inicet Pattern)", "Grand Test 21", "Grand Test 9 (Inicet Pattern)"];
    expect(sortGrand(titles.map((t) => row(t))).map((t) => t.title)).toEqual([
      "Grand Test 1", "Grand Test 3", "Grand Test 20", "Grand Test 21",
      "Grand Test 1 (Inicet Pattern)", "Grand Test 2 (Inicet Pattern)", "Grand Test 9 (Inicet Pattern)",
      "Grand test Neet Pg Mock 2024 (New Neet Pg Pattern)",
      "Inicet Recall May 2024", "Neet Recall 2 August 2024", "Ini Cet Nov 2024 Recall",
    ]);
    expect(grandKind("Ini Cet Grand Test 2")).toBe("inicet");
  });
  it("groups mini and subject tests by subject", () => {
    expect(testSubject(row("Arrhythmias Mini Test #Tmt", "Test Series Mini"))).toBe("Medicine");
    expect(testSubject(row("Integrated Mini Test 7 Pathology", "Test Series Mini"))).toBe("Pathology");
    expect(testSubject(row("Mini Test 13 Ecgs Only", "Test Series Mini"))).toBe("Medicine");
    expect(testSubject(row("#Wrwu Neet Mini 5 (20 Q)", "Test Series Mini"))).toBe("Numbered mini series");
    expect(testSubject(row("Obg St 2", "Test Series subject"))).toBe("Obstetrics & Gynaecology");
    expect(testSubject(row("Anesthesia Test", "Test Series subject"))).toBe("Anaesthesia");
    expect(testSubject(row("Ent Test Ii", "Test Series subject"))).toBe("ENT");
    const g = groupBySubject([row("Surgery Test 2", "Test Series subject"), row("Anatomy Test", "Test Series subject"), row("Surgery Test 1", "Test Series subject")]);
    expect(g.map(([k]) => k)).toEqual(["Anatomy", "Surgery"]);
    expect(g[1]![1].map((t) => t.title)).toEqual(["Surgery Test 1", "Surgery Test 2"]);
  });
});
