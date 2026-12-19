import { describe, expect, it } from "vitest";
import { chunkText, speakableText } from "./explain-audio";

describe("explanation audio text", () => {
  it("drops images and reads symbols as words", () => {
    const t = speakableText('<p>Ca<sup>2+</sup> ↑ → tetany</p><img src="x.webp" alt="secret"><ul><li>One</li><li>Two</li></ul>');
    expect(t).not.toContain("secret");
    expect(t).toContain("increased");
    expect(t).toContain("leads to");
    expect(t).toMatch(/One\. Two\./);
  });
  it("keeps the first chunk short and never splits mid-sentence", () => {
    const text = Array.from({ length: 30 }, (_, i) => `Sentence number ${i} explains a concept.`).join(" ");
    const chunks = chunkText(text);
    expect(chunks[0]!.length).toBeLessThanOrEqual(320);
    expect(chunks.every((c) => c.endsWith("."))).toBe(true);
    expect(chunks.join(" ")).toBe(text);
  });
});
