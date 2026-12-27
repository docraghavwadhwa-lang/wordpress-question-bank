import { describe, expect, it } from "vitest";
import { QOTD_SUBJECTS, qotdKindOf, quoteForDay, subjectForDay } from "./daily";

describe("question of the day", () => {
  it("only uses Radiology, Medicine, OBG, Paediatrics and Psychiatry, all of them", () => {
    const seen = new Set(Array.from({ length: 2000 }, (_, i) => subjectForDay(`k${i}`)));
    expect([...seen].sort()).toEqual(["Medicine", "Obstetrics & Gyenacology", "Pediatrics", "Psychiatry", "Radiology"]);
    expect(QOTD_SUBJECTS).toHaveLength(5);
  });
  it("same day gives the same pick, quotes change across days", () => {
    expect(subjectForDay("2026-10-26")).toBe(subjectForDay("2026-10-26"));
    const qs = new Set(Array.from({ length: 30 }, (_, i) => quoteForDay(`2026-11-${i}`)));
    expect(qs.size).toBeGreaterThan(20);
  });
});

describe("qotdKindOf", () => {
  it("treats a case scenario as a clinical vignette", () => {
    expect(
      qotdKindOf(
        "A 45-year-old man presents with sudden onset chest pain radiating to the back and unequal pulses in both arms. What is the most likely diagnosis?",
      ),
    ).toBe("vignette");
  });
  it("treats a short direct question as a single liner", () => {
    expect(qotdKindOf("<b>Drug of choice</b> for absence seizures is:")).toBe("oneliner");
  });
});

describe("qotd style is decided by length alone", () => {
  it("a short question with 'or' is a single liner", () => {
    expect(qotdKindOf("Which is more common, direct or indirect inguinal hernia?")).toBe("oneliner");
  });
  it("a long question is a vignette even without case words", () => {
    expect(
      qotdKindOf(
        "Regarding the mechanism of action, adverse effects, contraindications and monitoring requirements of amiodarone or dronedarone, which of the following statements is correct?",
      ),
    ).toBe("vignette");
  });
});
