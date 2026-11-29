import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  submitQuestionReport,
  fetchAdminQuestionReports,
  updateAdminQuestionReport,
  REPORT_REASONS,
} from "./question-reports";

describe("question-reports", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("has valid medical report reasons", () => {
    expect(REPORT_REASONS).toContain("Wrong answer key");
    expect(REPORT_REASONS).toContain("Factual error in explanation");
    expect(REPORT_REASONS.length).toBeGreaterThanOrEqual(5);
  });

  it("submits a question report and stores it locally on fallback", async () => {
    const res = await submitQuestionReport({
      questionId: 101,
      reason: "Wrong answer key",
      details: "Option B is correct according to Nelson 21st ed",
    });
    expect(res.success).toBe(true);

    const reports = await fetchAdminQuestionReports({ status: "all" });
    expect(reports.length).toBeGreaterThan(0);
    const item = reports.find((r) => r.question_id === 101);
    expect(item).toBeDefined();
    expect(item?.reason).toBe("Wrong answer key");
    expect(item?.details).toContain("Nelson 21st ed");
    expect(item?.status).toBe("pending");
  });

  it("updates report status and admin notes", async () => {
    await submitQuestionReport({
      questionId: 202,
      reason: "Typo / Formatting error",
      details: "Typo in stem",
    });

    const list = await fetchAdminQuestionReports({ status: "all" });
    const target = list.find((r) => r.question_id === 202);
    expect(target).toBeDefined();

    const ok = await updateAdminQuestionReport(
      target!.id,
      "resolved",
      "Fixed typo in question stem"
    );
    expect(ok).toBe(true);

    const updatedList = await fetchAdminQuestionReports({ status: "resolved" });
    const updated = updatedList.find((r) => r.id === target!.id);
    expect(updated).toBeDefined();
    expect(updated?.status).toBe("resolved");
    expect(updated?.admin_notes).toBe("Fixed typo in question stem");
  });
});
