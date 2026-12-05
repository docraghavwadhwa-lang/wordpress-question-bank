import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Download, FileSpreadsheet, Crown, Check, X, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { fetchTrialRequests, fetchTrialEngagement } from "@/lib/trial-requests";
import { studentDetail } from "@/lib/admin";
import { dateLabel } from "@/lib/subscriptions";
import { TRIAL_PRESETS } from "@/lib/trials";
import { downloadColorCodedExcelReport } from "@/lib/excel-export";

export function TrialEngagement({ user }: { user: string }) {
  const row = useQuery({
    queryKey: ["admin", "trial-engagement", user],
    queryFn: () => fetchTrialEngagement(user),
  });
  return (
    <section className="border-t pt-4">
      <h3 className="font-semibold text-primary">Trial engagement</h3>
      {row.error ? (
        <p role="alert" className="text-sm text-destructive">
          Couldn't load trial activity.
        </p>
      ) : row.data ? (
        <>
          <p className="my-2 text-sm">
            {row.data.visits.length} active days · {row.data.questions} questions attempted ·{" "}
            {row.data.correct} correct
          </p>
          <ol className="max-h-48 list-inside list-decimal overflow-y-auto text-sm text-muted-foreground">
            {row.data.visits.map((v) => (
              <li className="border-b py-2" key={v.day}>
                {dateLabel(v.day)} · last seen {new Date(v.last_seen_at).toLocaleTimeString()}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Loading activity…</p>
      )}
    </section>
  );
}

export function Trials({ onDetail }: { onDetail: (user: string) => void }) {
  const rows = useQuery({
    queryKey: ["admin", "trials"],
    queryFn: fetchTrialRequests,
    refetchInterval: 30000,
  });

  const handleExport = () => {
    if (!rows.data?.length) return;

    const columns = [
      { key: "user_id", label: "User ID", width: 22 },
      { key: "days", label: "Requested Days", width: 16 },
      { key: "status", label: "Status", width: 14 },
      { key: "created_at", label: "Requested Date", width: 20 },
      { key: "reviewed_at", label: "Reviewed Date", width: 20 },
      { key: "priority", label: "Outreach Priority", width: 26 },
    ];

    const exportRows = rows.data.map((r) => {
      let priority = "🟢 Low / Normal (Active Trial)";
      if (r.status === "pending") {
        priority = "🔴 High Priority (Awaiting Approval - Approach First)";
      } else if (r.status === "declined") {
        priority = "⚪ Declined";
      } else {
        priority = "🟡 Medium Priority (Follow Up for Full Subscription)";
      }

      return {
        ...r,
        created_at: dateLabel(r.created_at),
        reviewed_at: r.status !== "pending" ? dateLabel(r.updated_at) : "Pending",
        priority,
      };
    });

    downloadColorCodedExcelReport(
      `elixir-trial-requests-${new Date().toISOString().slice(0, 10)}`,
      "Elixir Trial Requests & Conversion Pipeline",
      columns,
      exportRows,
      (r) => (r.priority.includes("🔴") ? "high" : r.priority.includes("🟡") ? "medium" : "low")
    );
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl text-primary font-display flex items-center gap-2">
            <Crown className="h-5 w-5 text-accent" /> Trial requests
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Approve complete Panacea access for 14 days or custom duration. Follow up with doctors nearing expiration.
          </p>
        </div>

        <Button
          onClick={handleExport}
          variant="outline"
          disabled={!rows.data?.length}
          className="gap-2 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          Export Trials (.xlsx)
        </Button>
      </div>

      {rows.error ? (
        <p role="alert" className="text-destructive py-6 text-center">
          Couldn't load trial requests.
        </p>
      ) : rows.isPending ? (
        <p className="py-6 text-center text-muted-foreground">Loading trials…</p>
      ) : !rows.data.length ? (
        <p className="py-6 text-center text-muted-foreground">No trial requests yet.</p>
      ) : (
        <div className="divide-y border-y rounded-xl bg-card">
          {rows.data.map((r, idx) => (
            <TrialRow key={r.id} index={idx} row={r} onDetail={onDetail} />
          ))}
        </div>
      )}

      {/* Bottom Download Bar */}
      <div className="flex items-center justify-between border-t pt-4">
        <span className="text-xs text-muted-foreground">
          {rows.data?.length ?? 0} trial requests recorded
        </span>
        <Button
          onClick={handleExport}
          disabled={!rows.data?.length}
          className="gap-2 bg-[#072a2b] text-[#f3fbfb] hover:bg-[#0e4547] font-semibold"
        >
          <Download className="h-4 w-4 text-[#5fcfcb]" />
          Download Trials Excel (.xlsx)
        </Button>
      </div>
    </section>
  );
}

function TrialRow({
  index,
  row,
  onDetail,
}: {
  index: number;
  row: Awaited<ReturnType<typeof fetchTrialRequests>>[number];
  onDetail: (user: string) => void;
}) {
  const qc = useQueryClient();
  const [days, setDays] = useState(row.days);
  const [busy, setBusy] = useState(false);
  const student = useQuery({
    queryKey: ["admin", "detail", row.user_id],
    queryFn: () => studentDetail(row.user_id),
  });

  async function review(approve: boolean) {
    setBusy(true);
    try {
      const { error } = await supabase.rpc("admin_review_trial", {
        _request: row.id,
        _days: days,
        _approve: approve,
      });
      if (error) throw error;
      toast.success(
        approve ? `Full-access trial approved for ${days} days` : "Trial request declined"
      );
      await qc.invalidateQueries({ queryKey: ["admin"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't review the request");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-4 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="tabular-nums text-muted-foreground">{index + 1}.</span>
          {student.data?.profile.phone && (
            <a
              href={`tel:${student.data.profile.phone.replace(/[^+\d]/g, "")}`}
              aria-label={`Call ${student.data.profile.full_name || student.data.email || "student"}`}
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
            >
              <Phone className="h-3.5 w-3.5" />
            </a>
          )}
          <p className="break-words font-semibold text-primary">
            {student.data?.profile.full_name || student.data?.email || "Student"}
          </p>
        </div>
        <p className="break-words text-sm text-muted-foreground">
          {student.data?.email} · {row.status} · requested {dateLabel(row.created_at)}
        </p>
        <Button
          variant="link"
          className="h-auto px-0 py-1 text-xs"
          onClick={() => onDetail(row.user_id)}
        >
          View student & engagement
        </Button>
      </div>

      {row.status === "pending" && (
        <div className="flex flex-wrap items-center gap-2">
          {TRIAL_PRESETS.map((d) => (
            <Button
              key={d}
              variant={d === days ? "default" : "outline"}
              size="sm"
              onClick={() => setDays(d)}
            >
              {d} days
            </Button>
          ))}
          <Input
            className="w-20 h-8 text-xs"
            aria-label="Trial days"
            type="number"
            min={1}
            max={3650}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
          <Button
            size="sm"
            disabled={busy || !Number.isInteger(days) || days < 1 || days > 3650}
            onClick={() => void review(true)}
          >
            <Check className="h-3.5 w-3.5 mr-1" /> Approve
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => void review(false)}
          >
            <X className="h-3.5 w-3.5 mr-1" /> Decline
          </Button>
        </div>
      )}
    </div>
  );
}
