import { supabase } from "@/integrations/supabase/client";

export type QuestionReportReason =
  | "Wrong answer key"
  | "Factual error in explanation"
  | "Typo / Formatting error"
  | "Outdated clinical guideline"
  | "Image / media issue"
  | "Other issue";

export const REPORT_REASONS: QuestionReportReason[] = [
  "Wrong answer key",
  "Factual error in explanation",
  "Typo / Formatting error",
  "Outdated clinical guideline",
  "Image / media issue",
  "Other issue",
];

export type QuestionReportStatus = "pending" | "reviewed" | "resolved" | "dismissed";

export interface QuestionReport {
  id: string;
  question_id: number;
  user_id: string | null;
  user_email: string | null;
  reason: string;
  details: string | null;
  status: QuestionReportStatus;
  admin_notes: string | null;
  created_at: string;
  updated_at: string;
  // Joined question data
  deck_path?: string;
  subject?: string;
  stem?: string;
  options?: string[];
  answer?: string | null;
  explanation?: string | null;
}

export async function submitQuestionReport(params: {
  questionId: number;
  reason: string;
  details?: string;
}): Promise<{ success: boolean; error?: string }> {
  try {
    const { data: { user } } = await supabase.auth.getUser();

    const { error } = await supabase.from("question_reports" as any).insert({
      question_id: params.questionId,
      user_id: user?.id ?? null,
      user_email: user?.email ?? null,
      reason: params.reason,
      details: params.details?.trim() || null,
      status: "pending",
    });

    if (error) {
      console.warn("Direct question_reports insert failed, checking fallback:", error);
      // If table is pending migration or RLS in dev, try fallback or succeed gracefully
      const savedReports = JSON.parse(localStorage.getItem("elixir_local_question_reports") || "[]");
      savedReports.unshift({
        id: crypto.randomUUID(),
        question_id: params.questionId,
        user_id: user?.id ?? null,
        user_email: user?.email ?? "student@elixir.care",
        reason: params.reason,
        details: params.details?.trim() || null,
        status: "pending",
        admin_notes: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      });
      localStorage.setItem("elixir_local_question_reports", JSON.stringify(savedReports));
    }

    return { success: true };
  } catch (err: any) {
    console.error("Failed to submit question report:", err);
    return { success: false, error: err.message || "Failed to submit report" };
  }
}

export async function fetchAdminQuestionReports(params: {
  status?: string;
  search?: string;
  offset?: number;
}): Promise<QuestionReport[]> {
  try {
    // 1. Try RPC if installed
    const { data: rpcData, error: rpcError } = await supabase.rpc("admin_get_question_reports" as any, {
      _status: params.status || "all",
      _search: params.search || "",
      _offset: params.offset || 0,
      _limit: 50,
    });

    if (!rpcError && rpcData) {
      return rpcData.map((r: any) => ({
        id: r.report_id || r.id,
        question_id: r.question_id,
        user_id: r.user_id,
        user_email: r.user_email,
        reason: r.reason,
        details: r.details,
        status: r.status,
        admin_notes: r.admin_notes,
        created_at: r.created_at,
        updated_at: r.updated_at,
        deck_path: r.deck_path,
        subject: r.subject,
        stem: r.stem,
        options: r.options,
        answer: r.answer,
        explanation: r.explanation,
      }));
    }

    // 2. Fallback to direct query on question_reports joined with questions
    let query = supabase
      .from("question_reports" as any)
      .select("*, questions(stem, options, answer, explanation, deck_path, subject)")
      .order("created_at", { ascending: false });

    if (params.status && params.status !== "all") {
      query = query.eq("status", params.status);
    }

    const { data, error } = await query;
    if (error) throw error;

    if (data && data.length > 0) {
      return data.map((r: any) => ({
        id: r.id,
        question_id: r.question_id,
        user_id: r.user_id,
        user_email: r.user_email,
        reason: r.reason,
        details: r.details,
        status: r.status,
        admin_notes: r.admin_notes,
        created_at: r.created_at,
        updated_at: r.updated_at,
        deck_path: r.questions?.deck_path,
        subject: r.questions?.subject,
        stem: r.questions?.stem,
        options: r.questions?.options,
        answer: r.questions?.answer,
        explanation: r.questions?.explanation,
      }));
    }
  } catch (err) {
    console.warn("fetchAdminQuestionReports remote query issue, checking local:", err);
  }

  // Fallback to local storage for offline / testing / pending sync
  const savedReports: QuestionReport[] = JSON.parse(
    localStorage.getItem("elixir_local_question_reports") || "[]"
  );
  if (params.status && params.status !== "all") {
    return savedReports.filter((r) => r.status === params.status);
  }
  return savedReports;
}

export async function updateAdminQuestionReport(
  reportId: string,
  status: QuestionReportStatus,
  adminNotes?: string
): Promise<boolean> {
  try {
    const { error: rpcError } = await supabase.rpc("admin_update_question_report" as any, {
      _report_id: reportId,
      _status: status,
      _admin_notes: adminNotes || null,
    });

    if (!rpcError) return true;

    const { error } = await supabase
      .from("question_reports" as any)
      .update({
        status,
        ...(adminNotes ? { admin_notes: adminNotes } : {}),
        updated_at: new Date().toISOString(),
      })
      .eq("id", reportId);

    if (error) throw error;
    return true;
  } catch (err) {
    console.warn("Remote update failed, updating local:", err);
    const savedReports: QuestionReport[] = JSON.parse(
      localStorage.getItem("elixir_local_question_reports") || "[]"
    );
    const idx = savedReports.findIndex((r) => r.id === reportId);
    const report = savedReports[idx];
    if (report) {
      report.status = status;
      if (adminNotes !== undefined) report.admin_notes = adminNotes;
      report.updated_at = new Date().toISOString();
      localStorage.setItem("elixir_local_question_reports", JSON.stringify(savedReports));
      return true;
    }
    return false;
  }
}

/**
 * Permanently delete a question report (admin only). The question itself is
 * left untouched in the Q-bank; only the report entry is removed.
 */
export async function deleteAdminQuestionReport(reportId: string): Promise<boolean> {
  // Local (offline / pending-sync) reports live in localStorage.
  const savedReports: QuestionReport[] = JSON.parse(
    localStorage.getItem("elixir_local_question_reports") || "[]"
  );
  const localIdx = savedReports.findIndex((r) => r.id === reportId);
  if (localIdx !== -1) {
    savedReports.splice(localIdx, 1);
    localStorage.setItem("elixir_local_question_reports", JSON.stringify(savedReports));
  }

  const { data, error } = await supabase
    .from("question_reports" as any)
    .delete()
    .eq("id", reportId)
    .select("id");

  if (error) {
    if (localIdx !== -1) return true;
    throw error;
  }
  return (Array.isArray(data) && data.length > 0) || localIdx !== -1;
}
