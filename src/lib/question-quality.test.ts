import { describe, expect, it } from "vitest";
import { isWellFormedQuestion } from "./question-quality";

describe("isWellFormedQuestion", () => {
  it("accepts a normal question", () => {
    expect(isWellFormedQuestion({ stem: "Dipsomania is", options: ["Desire to burn things", "Craving for alcohol", "Stealing", "Hair pulling"], answer: "B" })).toBe(true);
  });
  it("accepts match-the-following answers and image options", () => {
    expect(isWellFormedQuestion({ stem: "Match", options: ["1-D, 2-B, 3-A, 4-C", "1-C, 2-B, 3-D, 4-A", "<img src='x.png'>", "1-C, 2-D, 3-B, 4-A"], answer: "A" })).toBe(true);
  });
  it("rejects the jumbled Psychiatry import from the app screenshot", () => {
    expect(isWellFormedQuestion({
      stem: "Dipsomania",
      options: [
        "Intense desire to burn things", "1-D, 2-B, 3-A, 4-C", "1-C, 2-B, 3-D, 4-A", "1-C, 2-D, 3-B, 4-A",
        "1-D, 2-C, 3-B, 4-A 3. In OCD, which of the options below is associated with an unfavorable outcome when treated with exposure and response prevention?",
        "Pathological doubt", "Magical thinking", "Hoarding", "Contamination obsession 4. What is the likely diagnosis?",
      ],
      answer: "A",
    })).toBe(false);
  });
  it("rejects an option that swallowed the next question even with 5 options", () => {
    expect(isWellFormedQuestion({ stem: "Q", options: ["a", "b", "c", "d", "1-D, 2-C 3. In OCD, which option is linked to a poor outcome?"], answer: "A" })).toBe(false);
  });
  it("rejects missing stem, too few options and an answer outside the options", () => {
    expect(isWellFormedQuestion({ stem: " ", options: ["a", "b"], answer: "A" })).toBe(false);
    expect(isWellFormedQuestion({ stem: "Q", options: ["a"], answer: "A" })).toBe(false);
    expect(isWellFormedQuestion({ stem: "Q", options: ["a", "b", "c"], answer: "D" })).toBe(false);
    expect(isWellFormedQuestion({ stem: "Q", options: ["a", "", "c"], answer: "A" })).toBe(false);
  });
});
