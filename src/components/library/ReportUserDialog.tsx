import { useEffect, useState } from "react";
import { Flag, Ban } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { USER_REPORT_REASONS, reportUser } from "@/lib/user-safety";
import { cn } from "@/lib/utils";

export interface ReportTarget {
  userId: string;
  name: string;
  messageText?: string | null;
}

export function ReportUserDialog({
  target,
  currentUserId,
  groupId,
  isBlocked,
  onClose,
  onBlock,
}: {
  target: ReportTarget | null;
  currentUserId: string;
  groupId?: string | null;
  isBlocked: boolean;
  onClose: () => void;
  onBlock: (userId: string, name: string) => Promise<void> | void;
}) {
  const [reason, setReason] = useState<string>("");
  const [details, setDetails] = useState("");
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (target) {
      setReason("");
      setDetails("");
      setAlsoBlock(!isBlocked);
    }
  }, [target, isBlocked]);

  const submit = async () => {
    if (!target || !reason) return;
    setSubmitting(true);
    try {
      await reportUser({
        reporterId: currentUserId,
        reportedUserId: target.userId,
        reason,
        details,
        messageText: target.messageText ?? null,
        groupId: groupId ?? null,
      });
      if (alsoBlock && !isBlocked) await onBlock(target.userId, target.name);
      toast.success("Report sent. Our team will review it within 24 hours.");
      onClose();
    } catch (err: any) {
      toast.error(err?.message || "Couldn't send your report");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={!!target} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-md bg-[#082428] border border-[#0D4347] text-[#F7F5F0] p-6 shadow-2xl">
        <DialogHeader className="text-left pb-3 border-b border-[#0D4347]">
          <DialogTitle className="text-[#E5B95C] font-display text-lg flex items-center gap-2">
            <Flag className="h-5 w-5" /> Report {target?.name}
          </DialogTitle>
          <DialogDescription className="text-xs text-[#F7F5F0]/60">
            Reports are private. {target?.name} won't know who reported them.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {target?.messageText && (
            <div className="rounded-xl bg-[#0D4347]/40 border border-[#0D4347] px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider font-bold text-[#F7F5F0]/50 mb-1">
                Reported message
              </p>
              <p className="text-xs text-[#F7F5F0] break-words line-clamp-3">
                {target.messageText}
              </p>
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-[#F7F5F0]">What's the problem?</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {USER_REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReason(r)}
                  className={cn(
                    "h-9 rounded-lg border px-3 text-left text-xs font-medium transition-colors",
                    reason === r
                      ? "border-[#E5B95C] bg-[#E5B95C]/15 text-[#E5B95C]"
                      : "border-[#0D4347] bg-[#0D4347]/40 text-[#F7F5F0]/85 hover:border-[#E5B95C]/50",
                  )}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <Textarea
            value={details}
            onChange={(e) => setDetails(e.target.value)}
            placeholder="Add details (optional)"
            rows={2}
            maxLength={1000}
            className="text-xs bg-[#0D4347]/60 border-[#0D4347] text-[#F7F5F0] placeholder:text-[#F7F5F0]/40"
          />

          {!isBlocked && (
            <label className="flex items-center gap-2.5 rounded-xl bg-[#0D4347]/40 border border-[#0D4347] px-3 py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="h-4 w-4 accent-[#E5B95C] cursor-pointer"
              />
              <Ban className="h-3.5 w-3.5 text-[#F7F5F0]/60" />
              <span className="text-xs text-[#F7F5F0]/85">Also block {target?.name}</span>
            </label>
          )}

          <div className="flex gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={onClose}
              className="h-9 flex-1 text-xs font-semibold text-[#F7F5F0] bg-transparent border-[#0D4347] hover:bg-[#0D4347] hover:text-[#F7F5F0]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={submit}
              disabled={!reason || submitting}
              className="h-9 flex-1 text-xs font-bold bg-[#E5B95C] text-[#082428] hover:bg-[#E5B95C]/90"
            >
              {submitting ? "Sending..." : "Send report"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
