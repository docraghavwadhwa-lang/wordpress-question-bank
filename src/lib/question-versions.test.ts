import { describe, expect, it } from "vitest";
import { splitStemVersions } from "./question-versions";

describe("splitStemVersions", () => {
  it("splits a paragraph OR", () => {
    expect(splitStemVersions("<p>A 55 year old man has chest pain. Diagnosis?</p><p><strong>OR</strong></p><p>Most common cause of MI?</p>"))
      .toEqual({ vignette: "<p>A 55 year old man has chest pain. Diagnosis?</p>", oneLiner: "<p>Most common cause of MI?</p>" });
  });
  it("splits a line-break OR", () => {
    expect(splitStemVersions("A child with fever. Next step?<br>OR<br>Drug of choice for typhoid?"))
      .toEqual({ vignette: "A child with fever. Next step?", oneLiner: "Drug of choice for typhoid?" });
  });
  it("splits a newline OR", () => {
    expect(splitStemVersions("Vignette here?\n\nOR\n\nOne liner?")).toEqual({ vignette: "Vignette here?", oneLiner: "One liner?" });
  });
  it("splits an inline capital OR between sentences", () => {
    expect(splitStemVersions("<p>A woman with goitre. Diagnosis? OR Most common thyroid cancer?</p>"))
      .toEqual({ vignette: "<p>A woman with goitre. Diagnosis?", oneLiner: "Most common thyroid cancer?</p>" });
  });
  it("leaves ordinary questions alone", () => {
    expect(splitStemVersions("<p>Which is true or false about the OR checklist?</p>")).toBeNull();
    expect(splitStemVersions("<p>Patient taken to the OR. Next step?</p>")).toBeNull();
    expect(splitStemVersions("<p>Fever or rash is seen in?</p>")).toBeNull();
  });
});
