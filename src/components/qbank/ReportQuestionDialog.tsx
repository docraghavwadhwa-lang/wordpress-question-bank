import React, { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Flag, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { toast } from "sonner";
import {
  REPORT_REASONS,
  type QuestionReportReason,
  submitQuestionReport,
} from "@/lib/question-reports";
import { cn } from "@/lib/utils";

interface ReportQuestionDialogProps {
  questionId: number;
  isOpen: boolean;
  onClose: () => void;
}

export function ReportQuestionDialog({
  questionId,
  isOpen,
  onClose,
}: ReportQuestionDialogProps) {
  const [selectedReason, setSelectedReason] = useState<QuestionReportReason>(
    "Wrong answer key"
  );
  const [details, setDetails] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    try {
      const res = await submitQuestionReport({
        questionId,
        reason: selectedReason,
        details,
      });

      if (res.success) {
        setSubmitted(true);
        toast.success(`Report submitted for Question #${questionId}`);
        setTimeout(() => {
          setSubmitted(false);
          setDetails("");
          onClose();
        }, 1200);
      } else {
        toast.error(res.error || "Failed to submit report. Please try again.");
      }
    } catch (err: any) {
      toast.error(err.message || "Failed to submit report");
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setSubmitted(false);
      setDetails("");
      onClose();
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-md rounded-2xl border border-[#43a9af]/30 bg-card p-6 shadow-2xl">
        <DialogHeader>
          <div className="flex items-center gap-2 text-primary">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-destructive/15 text-destructive">
              <Flag className="h-4 w-4" />
            </span>
            <DialogTitle className="text-xl font-bold">
              Report Question #{questionId}
            </DialogTitle>
          </div>
          <DialogDescription className="text-xs text-muted-foreground pt-1">
            Help our medical faculty maintain accurate question stems, options, and explanations.
          </DialogDescription>
        </DialogHeader>

        {submitted ? (
          <div className="flex flex-col items-center justify-center py-6 text-center space-y-2">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-500">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h3 className="text-base font-bold text-primary">Report Received</h3>
            <p className="text-xs text-muted-foreground max-w-xs">
              Thank you for contributing to Elixir. Our faculty will review Question #{questionId}.
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 pt-2">
            <div className="space-y-2">
              <Label className="text-xs font-semibold text-foreground">
                What is the issue?
              </Label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {REPORT_REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setSelectedReason(reason)}
                    className={cn(
                      "px-3 py-2 rounded-lg text-xs font-medium text-left border transition-all cursor-pointer",
                      selectedReason === reason
                        ? "border-[#4ba09f] bg-[#43a9af]/15 text-primary font-semibold ring-1 ring-[#4ba09f]"
                        : "border-border/60 bg-secondary/50 text-muted-foreground hover:bg-secondary hover:text-foreground"
                    )}
                  >
                    {reason}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="report-details" className="text-xs font-semibold text-foreground">
                Details or correction (optional)
              </Label>
              <Textarea
                id="report-details"
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder="Describe what is incorrect, or provide the reference/explanation..."
                rows={3}
                className="resize-none text-xs border-border/70 focus:border-[#4ba09f]"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClose}
                disabled={submitting}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={submitting}
                className="bg-destructive hover:bg-destructive/90 text-destructive-foreground font-semibold"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Submitting...
                  </>
                ) : (
                  <>
                    <Flag className="h-3.5 w-3.5 mr-1.5" />
                    Submit Report
                  </>
                )}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
