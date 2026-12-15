import { describe, expect, it } from "vitest";
import { addHighlight, applyHighlights, cleanMarks, mergeMarks, overlapsHighlight, rangeOffsets, removeHighlight, type Highlight } from "./question-notes";

describe("highlight ranges", () => {
  it("lets a new colour replace the overlapped part of an older highlight", () => {
    const list: Highlight[] = [{ start: 0, end: 10, color: "yellow" }];
    expect(addHighlight(list, { start: 4, end: 6, color: "pink" })).toEqual([
      { start: 0, end: 4, color: "yellow" }, { start: 4, end: 6, color: "pink" }, { start: 6, end: 10, color: "yellow" },
    ]);
  });
  it("merges touching highlights of the same colour", () => {
    expect(addHighlight([{ start: 0, end: 5, color: "green" }], { start: 5, end: 9, color: "green" })).toEqual([{ start: 0, end: 9, color: "green" }]);
  });
  it("erases a selected range or a tapped highlight", () => {
    const list: Highlight[] = [{ start: 0, end: 10, color: "yellow" }, { start: 20, end: 25, color: "blue" }];
    expect(removeHighlight(list, 2, 4)).toEqual([{ start: 0, end: 2, color: "yellow" }, { start: 4, end: 10, color: "yellow" }, { start: 20, end: 25, color: "blue" }]);
    expect(removeHighlight(list, 21, 21)).toEqual([{ start: 0, end: 10, color: "yellow" }]);
    expect(overlapsHighlight(list, 12, 18)).toBe(false);
    expect(overlapsHighlight(list, 8, 12)).toBe(true);
  });
});

describe("highlight rendering", () => {
  it("wraps text across formatted elements and maps selections back to the same offsets", () => {
    const root = document.createElement("div");
    root.innerHTML = "<p><b>GLUT 1:</b> needs a high-affinity isoform.</p>";
    document.body.appendChild(root);
    applyHighlights(root, [{ start: 4, end: 14, color: "yellow" }]);
    const marks = [...root.querySelectorAll("mark.qb-hl-yellow")].map(m => m.textContent).join("");
    expect(marks).toBe(" 1: needs ");
    expect(root.textContent).toBe("GLUT 1: needs a high-affinity isoform.");
    const range = document.createRange();
    const text = root.querySelector("p")!.lastChild as Text;
    range.setStart(text, text.data.indexOf("high"));
    range.setEnd(text, text.data.indexOf(" isoform"));
    expect(rangeOffsets(root, range)).toEqual({ start: 16, end: 29 });
    root.remove();
  });
});

describe("saved marks", () => {
  it("drops malformed rows instead of breaking the solution", () => {
    expect(cleanMarks({ highlights: [{ start: 3, end: 1, color: "yellow" }, { start: 1, end: 3, color: "purple" }, { start: 1, end: 3, color: "pink" }], notes: [{ id: "a", text: "x", color: "nope" }, { text: "no id" }] }))
      .toMatchObject({ highlights: [{ start: 1, end: 3, color: "pink" }], notes: [{ id: "a", text: "x", color: "teal" }] });
  });
  it("keeps the newest copy of each question", () => {
    const old = { highlights: [], notes: [], updated_at: "2026-12-01T00:00:00.000Z" };
    const fresh = { highlights: [{ start: 0, end: 1, color: "blue" as const }], notes: [], updated_at: "2026-12-02T00:00:00.000Z" };
    expect(mergeMarks({ 1: fresh }, { 1: old })[1]).toBe(fresh);
    expect(mergeMarks({ 1: old }, { 1: fresh })[1]).toBe(fresh);
  });
});

describe("groupNotesByChapter", () => {
  const note = (id: string, updated_at: string) => ({ id, text: id, color: "teal" as const, created_at: updated_at, updated_at });
  it("groups a subject's notes by chapter and topic, newest first", async () => {
    const { groupNotesByChapter } = await import("./question-notes");
    const out = groupNotesByChapter([
      { questionId: 1, deckPath: "Anatomy > 01. General Embryology > Gametogenesis", note: note("a", "2026-01-01") },
      { questionId: 2, deckPath: "Anatomy > 01. General Embryology > Gametogenesis", note: note("b", "2026-02-01") },
      { questionId: 3, deckPath: "Anatomy > 02. Histology > Epithelium", note: note("c", "2026-01-05") },
      { questionId: 4, deckPath: "Physiology > Nerve > Action potential", note: note("d", "2026-01-05") },
    ], "Anatomy");
    expect(out.map(c => [c.chapter, c.count])).toEqual([["01. General Embryology", 2], ["02. Histology", 1]]);
    expect(out[0]!.topics[0]!.topic).toBe("Gametogenesis");
    expect(out[0]!.topics[0]!.notes.map(n => n.note.id)).toEqual(["b", "a"]);
  });
});
