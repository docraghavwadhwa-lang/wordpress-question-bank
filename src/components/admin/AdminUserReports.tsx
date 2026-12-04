import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldAlert, RefreshCw, CheckCircle2, XCircle, Eye, Gavel } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  fetchAdminUserReports,
  updateAdminUserReport,
  type UserReportStatus,
} from "@/lib/user-safety";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<UserReportStatus, string> = {
  pending: "bg-amber-500/10 text-amber-700 border-amber-500/30",
  reviewed: "bg-sky-500/10 text-sky-700 border-sky-500/30",
  actioned: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30",
  dismissed: "bg-muted text-muted-foreground border-border",
};

export function AdminUserReports() {
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState("pending");

  const {
    data: reports = [],
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: ["admin", "user-reports", statusFilter],
    queryFn: () => fetchAdminUserReports(statusFilter),
  });

  const setStatus = async (id: string, status: UserReportStatus) => {
    try {
      await updateAdminUserReport(id, status);
      toast.success(`Report marked as ${status}`);
      await qc.invalidateQueries({ queryKey: ["admin", "user-reports"] });
      await qc.invalidateQueries({ queryKey: ["admin", "badge_user_reports"] });
    } catch (e: any) {
      toast.error(e?.message || "Failed to update report");
    }
  };

  const who = (name: string | null, handle: string | null) =>
    handle ? `${name || "Doctor"} (@${handle})` : name || "Unknown user";

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-primary flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-destructive" /> Chat reports
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Users and study-room messages reported by students. Review pending reports within 24
            hours.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => void refetch()} className="gap-2">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg border bg-secondary/50 p-1 w-fit">
        {["pending", "reviewed", "actioned", "dismissed", "all"].map((s) => (
          <button
            key={s}
            onClick={() => setStatusFilter(s)}
            className={cn(
              "px-3 py-1.5 rounded-md text-xs font-semibold capitalize transition-all cursor-pointer",
              statusFilter === s
                ? "bg-card text-primary shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {s}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-xs text-muted-foreground">Loading reports...</div>
      ) : error ? (
        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-xs text-destructive">
          Couldn't load chat reports. Make sure the latest database migration has been applied.
        </div>
      ) : reports.length === 0 ? (
        <div className="rounded-xl border bg-card py-16 text-center text-xs text-muted-foreground">
          No {statusFilter === "all" ? "" : statusFilter} chat reports.
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div key={r.report_id} className="rounded-xl border bg-card p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {r.reason}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      against {who(r.reported_name, r.reported_handle)}
                    </span>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Reported by {who(r.reporter_name, r.reporter_handle)} ·{" "}
                    {new Date(r.created_at).toLocaleString("en-IN")} · {r.reports_against_user}{" "}
                    total {r.reports_against_user === 1 ? "report" : "reports"} on this user
                  </p>
                </div>
                <span
                  className={cn(
                    "shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                    STATUS_STYLES[r.status] ?? STATUS_STYLES.pending,
                  )}
                >
                  {r.status}
                </span>
              </div>

              {r.message_text && (
                <div className="rounded-lg border bg-secondary/40 px-3 py-2">
                  <p className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground mb-1">
                    Reported message
                  </p>
                  <p className="text-xs text-foreground break-words">{r.message_text}</p>
                </div>
              )}
              {r.details && <p className="text-xs text-foreground/80 break-words">“{r.details}”</p>}

              <div className="flex flex-wrap gap-2 pt-1 border-t">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5 text-xs mt-2"
                  onClick={() => setStatus(r.report_id, "reviewed")}
                >
                  <Eye className="h-3.5 w-3.5" /> Mark reviewed
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5 text-xs mt-2"
                  onClick={() => setStatus(r.report_id, "actioned")}
                >
                  <Gavel className="h-3.5 w-3.5" /> Action taken
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 gap-1.5 text-xs mt-2"
                  onClick={() => setStatus(r.report_id, "dismissed")}
                >
                  <XCircle className="h-3.5 w-3.5" /> Dismiss
                </Button>
                {r.status !== "pending" && (
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 gap-1.5 text-xs mt-2"
                    onClick={() => setStatus(r.report_id, "pending")}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Reopen
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
