import React, { useState, useDeferredValue } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Flag,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  Pencil,
  AlertTriangle,
  RefreshCw,
  ExternalLink,
  MessageSquare,
  BookOpen,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  fetchAdminQuestionReports,
  updateAdminQuestionReport,
  deleteAdminQuestionReport,
  type QuestionReport,
  type QuestionReportStatus,
} from "@/lib/question-reports";
import { cn } from "@/lib/utils";
import { Download, FileSpreadsheet } from "lucide-react";
import { downloadColorCodedExcelReport } from "@/lib/excel-export";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export function AdminQuestionReports() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search);
  const [offset, setOffset] = useState(0);

  const {
    data: reports = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["admin", "question-reports", statusFilter, term, offset],
    queryFn: () =>
      fetchAdminQuestionReports({
        status: statusFilter,
        search: term,
        offset,
      }),
  });

  const [reviewingReport, setReviewingReport] = useState<QuestionReport | null>(null);
    const handleExport = () => {
    if (!reports.length) return;
    const columns = [
      { key: "question_id", label: "Question ID", width: 14 },
      { key: "subject", label: "Subject", width: 22 },
      { key: "user_email", label: "Reporter Email", width: 26 },
      { key: "reason", label: "Issue Reason", width: 20 },
      { key: "status", label: "Report Status", width: 14 },
      { key: "created_at", label: "Reported Date", width: 22 },
      { key: "details", label: "Report Details", width: 35 },
      { key: "admin_notes", label: "Admin Resolution Notes", width: 30 },
      { key: "priority", label: "Urgency Status", width: 20 },
    ];
    const exportRows = reports.map((r) => ({
      ...r,
      created_at: new Date(r.created_at).toLocaleString("en-IN"),
      priority: r.status === "resolved" ? "🟢 Resolved" : "🔴 Urgent / Open",
    }));
    downloadColorCodedExcelReport(
      `elixir-question-reports-${new Date().toISOString().slice(0, 10)}`,
      "Question Reports & Content Corrections",
      columns,
      exportRows,
      (r) => (r.priority.includes("🔴") ? "high" : "low")
    );
  };

  const [editingQuestion, setEditingQuestion] = useState<{
    id: number;
    stem: string;
    options: unknown;
    answer: string | null;
    explanation: string | null;
  } | null>(null);

  const [deletingReport, setDeletingReport] = useState<QuestionReport | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const handleDelete = async () => {
    if (!deletingReport) return;
    setDeleteBusy(true);
    try {
      const ok = await deleteAdminQuestionReport(deletingReport.id);
      if (ok) {
        toast.success(`Report on Question #${deletingReport.question_id} deleted`);
        if (reviewingReport?.id === deletingReport.id) setReviewingReport(null);
        setDeletingReport(null);
        await qc.invalidateQueries({ queryKey: ["admin", "question-reports"] });
      } else {
        toast.error("Report could not be deleted. Check that you're signed in as an admin.");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to delete report");
    } finally {
      setDeleteBusy(false);
    }
  };

  const pendingCount = reports.filter((r) => r.status === "pending").length;
  const resolvedCount = reports.filter((r) => r.status === "resolved").length;

  const handleStatusChange = async (
    reportId: string,
    newStatus: QuestionReportStatus,
    adminNotes?: string
  ) => {
    try {
      const ok = await updateAdminQuestionReport(reportId, newStatus, adminNotes);
      if (ok) {
        toast.success(`Report marked as ${newStatus}`);
        await qc.invalidateQueries({ queryKey: ["admin", "question-reports"] });
        if (reviewingReport?.id === reportId) {
          setReviewingReport((prev) => (prev ? { ...prev, status: newStatus, admin_notes: adminNotes ?? prev.admin_notes } : null));
        }
      } else {
        toast.error("Failed to update report status");
      }
    } catch (e: any) {
      toast.error(e.message || "Failed to update report status");
    }
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-primary flex items-center gap-2">
            <Flag className="h-6 w-6 text-destructive" /> Question Reports
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Review student-reported issues, verify answer keys and explanations, and resolve them directly.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            onClick={handleExport}
            variant="outline"
            size="sm"
            disabled={!reports.length}
            className="gap-2 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium"
          >
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" /> Export Reports (.xlsx)
          </Button>
          <Button variant="outline" size="sm" onClick={() => void refetch()} className="gap-2">
            <RefreshCw className="h-4 w-4" /> Refresh
          </Button>
        </div>
      </div>

      {/* Metrics Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Total Reports</p>
          <p className="mt-1 text-2xl font-bold text-foreground">{reports.length}</p>
        </div>
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5">
          <p className="text-xs font-semibold text-amber-700 dark:text-amber-400 uppercase tracking-wider">Pending Review</p>
          <p className="mt-1 text-2xl font-bold text-amber-900 dark:text-amber-300">{pendingCount}</p>
        </div>
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">Resolved</p>
          <p className="mt-1 text-2xl font-bold text-emerald-900 dark:text-emerald-300">{resolvedCount}</p>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-3.5">
          <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Status Filter</p>
          <p className="mt-1 text-sm font-semibold capitalize text-primary">{statusFilter}</p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1 rounded-lg border bg-secondary/50 p-1">
          {["all", "pending", "reviewed", "resolved", "dismissed"].map((s) => (
            <button
              key={s}
              onClick={() => {
                setStatusFilter(s);
                setOffset(0);
              }}
              className={cn(
                "px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-all cursor-pointer",
                statusFilter === s
                  ? "bg-card text-primary shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {s}
            </button>
          ))}
        </div>

        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9 text-xs"
            placeholder="Search by question ID, user email, or issue..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setOffset(0);
            }}
          />
        </div>
      </div>

      {/* Reports List */}
      {isLoading ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Loading reported questions...</p>
      ) : error ? (
        <p className="py-8 text-center text-sm text-destructive">Failed to load reports. Please try again.</p>
      ) : reports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border py-12 text-center">
          <Flag className="mx-auto h-8 w-8 text-muted-foreground/40 mb-2" />
          <p className="text-sm font-semibold text-foreground">No reports found</p>
          <p className="text-xs text-muted-foreground mt-1">There are no reports matching the current filter.</p>
        </div>
      ) : (
        <div className="divide-y rounded-2xl border border-border bg-card overflow-hidden">
          {reports.map((report, idx) => (
            <div
              key={report.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-secondary/20 transition-colors"
            >
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="tabular-nums text-muted-foreground">{idx + 1}.</span>
                  <span className="font-mono text-xs font-bold text-primary px-2 py-0.5 rounded bg-primary/10">
                    Question #{report.question_id}
                  </span>
                  {report.subject && (
                    <span className="text-xs font-medium text-muted-foreground">
                      {report.subject}
                    </span>
                  )}
                  <span
                    className={cn(
                      "text-[10px] font-bold uppercase px-2 py-0.5 rounded-full tracking-wider",
                      report.status === "pending"
                        ? "bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30"
                        : report.status === "resolved"
                        ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30"
                        : report.status === "reviewed"
                        ? "bg-blue-500/15 text-blue-700 dark:text-blue-400 border border-blue-500/30"
                        : "bg-muted text-muted-foreground"
                    )}
                  >
                    {report.status}
                  </span>
                  <span className="text-xs text-muted-foreground/70">
                    {new Date(report.created_at).toLocaleDateString()} at{" "}
                    {new Date(report.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-destructive inline-flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" /> {report.reason}
                  </span>
                  {report.user_email && (
                    <span className="text-xs text-muted-foreground">
                      · from {report.user_email}
                    </span>
                  )}
                </div>

                {report.details && (
                  <p className="text-xs text-foreground/90 bg-secondary/50 p-2.5 rounded-lg border border-border/40">
                    "{report.details}"
                  </p>
                )}

                {report.admin_notes && (
                  <p className="text-xs text-muted-foreground italic">
                    Faculty note: {report.admin_notes}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setReviewingReport(report)}
                  className="gap-1.5 text-xs"
                >
                  <Eye className="h-3.5 w-3.5" /> Review
                </Button>

                {report.status !== "resolved" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleStatusChange(report.id, "resolved")}
                    className="gap-1 text-xs text-emerald-600 hover:text-emerald-700 hover:bg-emerald-500/10"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                  </Button>
                )}

                {report.status === "pending" && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleStatusChange(report.id, "dismissed")}
                    className="gap-1 text-xs text-muted-foreground hover:text-foreground"
                  >
                    <XCircle className="h-3.5 w-3.5" /> Dismiss
                  </Button>
                )}

                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setDeletingReport(report)}
                  aria-label={`Delete report on question ${report.question_id}`}
                  className="gap-1 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Bottom Export Bar */}
      <div className="flex items-center justify-between border-t pt-4">
        <span className="text-xs text-muted-foreground">{reports.length} question reports loaded</span>
        <Button
          onClick={handleExport}
          disabled={!reports.length}
          className="gap-2 bg-[#072a2b] text-[#f3fbfb] hover:bg-[#0e4547] font-semibold"
        >
          <Download className="h-4 w-4 text-[#5fcfcb]" />
          Download Reports Excel (.xlsx)
        </Button>
      </div>

      {/* Review Dialog */}
      {reviewingReport && (
        <ReviewReportDialog
          report={reviewingReport}
          onClose={() => setReviewingReport(null)}
          onStatusChange={handleStatusChange}
          onDelete={() => setDeletingReport(reviewingReport)}
          onEditQuestion={(q) => {
            setReviewingReport(null);
            setEditingQuestion(q);
          }}
        />
      )}

      {/* Delete confirmation */}
      <AlertDialog
        open={!!deletingReport}
        onOpenChange={(o) => {
          if (!o && !deleteBusy) setDeletingReport(null);
        }}
      >
        <AlertDialogContent className="rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Trash2 className="h-5 w-5 text-destructive" /> Delete this report?
            </AlertDialogTitle>
            <AlertDialogDescription>
              The report on Question #{deletingReport?.question_id}
              {deletingReport?.reason ? ` (${deletingReport.reason})` : ""} will be permanently removed.
              The question itself stays in the Q-bank.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteBusy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteBusy}
              onClick={(e) => {
                e.preventDefault();
                void handleDelete();
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteBusy ? "Deleting..." : "Delete report"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Direct Question Editor Dialog */}
      {editingQuestion && (
        <QuestionEditorModal
          question={editingQuestion}
          onClose={() => {
            setEditingQuestion(null);
            void qc.invalidateQueries({ queryKey: ["admin", "question-reports"] });
          }}
        />
      )}
    </section>
  );
}

function ReviewReportDialog({
  report,
  onClose,
  onStatusChange,
  onDelete,
  onEditQuestion,
}: {
  report: QuestionReport;
  onClose: () => void;
  onStatusChange: (id: string, status: QuestionReportStatus, notes?: string) => Promise<void>;
  onDelete: () => void;
  onEditQuestion: (q: {
    id: number;
    stem: string;
    options: unknown;
    answer: string | null;
    explanation: string | null;
  }) => void;
}) {
  const [notes, setNotes] = useState(report.admin_notes || "");
  const [submitting, setSubmitting] = useState(false);

  // Fetch full question data if not already attached
  const { data: questionData, isLoading: questionLoading } = useQuery({
    queryKey: ["admin", "question-detail", report.question_id],
    queryFn: async () => {
      if (report.stem && report.options) {
        return {
          id: report.question_id,
          stem: report.stem,
          options: report.options,
          answer: report.answer ?? null,
          explanation: report.explanation ?? null,
          deck_path: report.deck_path,
          subject: report.subject,
        };
      }
      const { data, error } = await supabase
        .from("questions")
        .select("*")
        .eq("id", report.question_id)
        .single();
      if (error) throw error;
      return data;
    },
  });

  const parsedOptions: string[] = Array.isArray(questionData?.options)
    ? (questionData.options as string[])
    : [];

  const handleSaveNotes = async (newStatus = report.status) => {
    setSubmitting(true);
    try {
      await onStatusChange(report.id, newStatus, notes);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl rounded-2xl border bg-card p-6 shadow-2xl">
        <DialogHeader>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
                <Flag className="h-4 w-4" />
              </span>
              <DialogTitle className="text-xl font-bold">
                Review Report · Question #{report.question_id}
              </DialogTitle>
            </div>
            {questionData && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => onEditQuestion(questionData)}
                className="gap-1.5 text-xs text-primary"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit Question in Q-Bank
              </Button>
            )}
          </div>
          <DialogDescription className="text-xs text-muted-foreground pt-1">
            Submitted {new Date(report.created_at).toLocaleString()} by {report.user_email || "Anonymous student"}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6 pt-2">
          {/* Issue Summary Box */}
          <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-destructive flex items-center gap-1.5">
                <AlertTriangle className="h-4 w-4" /> Reported Issue: {report.reason}
              </span>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-secondary">
                Status: {report.status}
              </span>
            </div>
            {report.details ? (
              <p className="text-xs text-foreground/90 font-medium">"{report.details}"</p>
            ) : (
              <p className="text-xs text-muted-foreground italic">No extra notes provided by student.</p>
            )}
          </div>

          {/* Question Details */}
          {questionLoading ? (
            <p className="py-4 text-xs text-muted-foreground">Loading question content...</p>
          ) : questionData ? (
            <div className="space-y-4 rounded-xl border border-border/80 bg-secondary/20 p-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                  Question Stem
                </p>
                <div
                  className="prose prose-sm dark:prose-invert max-w-none text-sm text-foreground bg-card p-3 rounded-lg border"
                  dangerouslySetInnerHTML={{ __html: questionData.stem }}
                />
              </div>

              {parsedOptions.length > 0 && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5">
                    Options & Answer Key
                  </p>
                  <div className="space-y-1.5">
                    {parsedOptions.map((opt, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isCorrect = questionData.answer?.toUpperCase() === letter;
                      return (
                        <div
                          key={letter}
                          className={cn(
                            "flex items-start gap-2.5 p-2.5 rounded-lg border text-xs",
                            isCorrect
                              ? "border-emerald-500/50 bg-emerald-500/10 font-medium text-emerald-900 dark:text-emerald-300"
                              : "border-border/60 bg-card text-foreground"
                          )}
                        >
                          <span
                            className={cn(
                              "font-bold shrink-0 px-1.5 py-0.5 rounded text-[11px]",
                              isCorrect ? "bg-emerald-500 text-white" : "bg-muted text-muted-foreground"
                            )}
                          >
                            {letter}
                          </span>
                          <span className="flex-1" dangerouslySetInnerHTML={{ __html: opt }} />
                          {isCorrect && (
                            <span className="text-[10px] uppercase font-bold text-emerald-600">
                              Correct Key
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {questionData.explanation && (
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1">
                    Explanation
                  </p>
                  <div
                    className="prose prose-sm dark:prose-invert max-w-none text-xs text-foreground/90 bg-card p-3 rounded-lg border"
                    dangerouslySetInnerHTML={{ __html: questionData.explanation }}
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="py-2 text-xs text-muted-foreground">Question record not found.</p>
          )}

          {/* Admin Notes & Status Actions */}
          <div className="space-y-3 border-t pt-4">
            <Label className="text-xs font-semibold text-foreground">
              Faculty / Admin Review Notes
            </Label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Record what was checked or edited (e.g. 'Updated option B and verified with Harrison 21st ed')..."
              rows={2}
              className="text-xs"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleSaveNotes()}
                  disabled={submitting}
                  className="text-xs"
                >
                  Save Notes
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onDelete}
                  disabled={submitting}
                  className="gap-1 text-xs text-destructive hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Report
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={submitting}
                  onClick={() => handleSaveNotes("reviewed")}
                  className="text-xs text-blue-600 hover:bg-blue-500/10"
                >
                  Mark Reviewed
                </Button>
                <Button
                  size="sm"
                  disabled={submitting}
                  onClick={() => handleSaveNotes("resolved")}
                  className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" /> Mark Resolved
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={submitting}
                  onClick={() => handleSaveNotes("dismissed")}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Dismiss
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function QuestionEditorModal({
  question,
  onClose,
}: {
  question: {
    id: number;
    stem: string;
    options: unknown;
    answer: string | null;
    explanation: string | null;
  };
  onClose: () => void;
}) {
  const [stem, setStem] = useState(question.stem);
  const [options, setOptions] = useState(
    JSON.stringify(question.options, null, 2)
  );
  const [answer, setAnswer] = useState(question.answer ?? "");
  const [explanation, setExplanation] = useState(question.explanation ?? "");
  const [saving, setSaving] = useState(false);

  async function handleSave() {
    setSaving(true);
    try {
      const parsed = JSON.parse(options);
      if (!Array.isArray(parsed) || !parsed.every((o) => typeof o === "string")) {
        throw new Error("Options must be a JSON list of answer strings");
      }

      const { error } = await supabase.rpc("admin_save_question" as any, {
        _id: question.id,
        _stem: stem,
        _options: parsed,
        _answer: answer.trim().toUpperCase(),
        _explanation: explanation,
      });

      if (error) throw error;
      toast.success(`Question #${question.id} updated in database`);
      onClose();
    } catch (e: any) {
      toast.error(e.message || "Failed to save question");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl rounded-2xl border bg-card p-6 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">
            Edit Question #{question.id}
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Changes will update the question in the live database for all students.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          <div>
            <Label className="text-xs font-semibold">Question Stem (HTML)</Label>
            <Textarea
              className="mt-1 min-h-24 font-mono text-xs"
              value={stem}
              onChange={(e) => setStem(e.target.value)}
            />
          </div>

          <div>
            <Label className="text-xs font-semibold">Options (JSON list)</Label>
            <Textarea
              className="mt-1 min-h-24 font-mono text-xs"
              value={options}
              onChange={(e) => setOptions(e.target.value)}
            />
          </div>

          <div>
            <Label className="text-xs font-semibold">Correct Answer Letter (A–E)</Label>
            <Input
              className="mt-1 max-w-xs font-mono text-xs uppercase"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              maxLength={1}
            />
          </div>

          <div>
            <Label className="text-xs font-semibold">Explanation (HTML)</Label>
            <Textarea
              className="mt-1 min-h-28 font-mono text-xs"
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={saving}
              onClick={() => void handleSave()}
              className="bg-primary text-primary-foreground font-semibold"
            >
              {saving ? "Saving..." : "Save Question"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
