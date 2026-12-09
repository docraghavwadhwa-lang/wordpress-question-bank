import { describe, expect, it } from "vitest";
import { diagnose, draftReady, fixPunctuation, proposePunctuation, proposeSplit } from "./question-repair";

const glued = {
  stem: "Dipsomania",
  options: [
    "Intense desire to burn things", "1-D, 2-B, 3-A, 4-C", "1-C, 2-B, 3-D, 4-A", "1-C, 2-D, 3-B, 4-A",
    "1-D, 2-C, 3-B, 4-A 3. In OCD, which of the options below is associated with an unfavorable outcome when treated with exposure and response prevention?",
    "Pathological doubt", "Magical thinking", "Hoarding",
    "Contamination obsession 4. What is the likely diagnosis in a 35 year old with low mood?",
    "Depression", "Dysthymia",
  ],
  answer: "A",
  explanation: "Dipsomania is craving for alcohol.",
};

describe("diagnose", () => {
  it("flags the merged Psychiatry question", () => {
    expect(diagnose(glued)).toEqual(expect.arrayContaining(["glued_question", "too_many_options"]));
  });
  it("passes a clean question, including match-the-following and numbered-start options", () => {
    expect(diagnose({ stem: "Q", options: ["1-D, 2-B, 3-A, 4-C", "3. Hoarding", "c", "d"], answer: "B" })).toEqual([]);
  });
  it("flags blank, out-of-range and repeated options", () => {
    expect(diagnose({ stem: "Q", options: ["a", "", "c"], answer: "D" })).toEqual(["empty_option", "answer_out_of_range"]);
    expect(diagnose({ stem: "Q", options: ["Same", "same", "c"], answer: "A" })).toEqual(["duplicate_options"]);
  });
});

describe("proposeSplit", () => {
  it("recovers every merged question without losing any text", () => {
    const parts = proposeSplit(glued)!;
    expect(parts).toHaveLength(3);
    expect(parts[0]).toMatchObject({ stem: "Dipsomania", answer: "A", options: ["Intense desire to burn things", "1-D, 2-B, 3-A, 4-C", "1-C, 2-B, 3-D, 4-A", "1-C, 2-D, 3-B, 4-A", "1-D, 2-C, 3-B, 4-A"] });
    expect(parts[1]!.stem).toMatch(/^In OCD, which/);
    expect(parts[1]!.options).toEqual(["Pathological doubt", "Magical thinking", "Hoarding", "Contamination obsession"]);
    expect(parts[1]!.answer).toBeNull();
    expect(parts[2]!.stem).toMatch(/^What is the likely diagnosis/);
    expect(parts[2]!.options).toEqual(["Depression", "Dysthymia"]);
    expect(draftReady(parts[0]!)).toBe(true);
    expect(draftReady(parts[1]!)).toBe(false); // admin must choose the answer
    expect(draftReady({ ...parts[1]!, answer: "C" })).toBe(true);
  });
  it("returns null when nothing is merged", () => {
    expect(proposeSplit({ stem: "Q", options: ["a", "b"], answer: "A", explanation: null })).toBeNull();
  });
});

describe("fixPunctuation", () => {
  it("fixes spacing and doubled marks", () => {
    expect(fixPunctuation("Which  of the following ,is true ??")).toBe("Which of the following, is true?");
    expect(fixPunctuation("Fever,cough and rash .Next")).toBe("Fever, cough and rash. Next");
    expect(fixPunctuation("( see above )")).toBe("(see above)");
    expect(fixPunctuation("It is common..Treat early")).toBe("It is common. Treat early");
  });
  it("leaves numbers, abbreviations, ellipses, HTML and entities alone", () => {
    for (const s of ["1-D, 2-B, 3-A, 4-C", "Dose 1,000 mg at 3:2 ratio", "e.g. U.S.A. and Fig.2", "Wait...", "<b>Bold</b> text<img src=\"/qimg/a,b.png\">", "A&nbsp;B &amp; C", "pH 7.4"]) {
      expect(fixPunctuation(s)).toBe(s);
    }
  });
  it("reports whether a question changed", () => {
    expect(proposePunctuation({ stem: "OK.", options: ["a", "b"], explanation: null }).changed).toBe(false);
    expect(proposePunctuation({ stem: "OK", options: ["a ,b", "c"], explanation: null }).changed).toBe(true);
  });
});
