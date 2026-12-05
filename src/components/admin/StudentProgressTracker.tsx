import { useState, useDeferredValue } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  GraduationCap,
  Search,
  Download,
  BookOpen,
  Award,
  Clock,
  Smartphone,
  ChevronRight,
  TrendingUp,
  FileSpreadsheet,
  AlertCircle,
  CheckCircle2,
  Phone,
  Shield,
  Sparkles,
  BarChart2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { consoleUsers, studentDetail, type Subscription } from "@/lib/admin";
import { downloadColorCodedExcelReport, downloadExcelReport } from "@/lib/excel-export";
import { dateLabel } from "@/lib/subscriptions";
import { cn } from "@/lib/utils";

interface StudentProgressTrackerProps {
  onDetail: (id: string) => void;
  onAllocate: (id: string, name: string) => void;
}

export function StudentProgressTracker({ onDetail, onAllocate }: StudentProgressTrackerProps) {
  const [search, setSearch] = useState("");
  const term = useDeferredValue(search);
  const [offset, setOffset] = useState(0);
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);

  // Fetch all students
  const usersQuery = useQuery({
    queryKey: ["admin", "users", term, offset, false],
    queryFn: () => consoleUsers(term, offset, false),
  });

  // Selected student deep detail
  const detailQuery = useQuery({
    queryKey: ["admin", "detail", selectedStudentId],
    queryFn: () => (selectedStudentId ? studentDetail(selectedStudentId) : null),
    enabled: !!selectedStudentId,
  });

  const students = usersQuery.data ?? [];

  // Export to Excel function
  const handleExportExcel = () => {
    if (!students.length) return;

    const exportRows = students.map((s) => {
      const isSubscribed = !!s.plan_id;
      const priority = !isSubscribed ? "🔴 High - Unsubscribed Lead" : "🟢 Subscribed Doctor";

      return {
        name: s.full_name || "Student",
        email: s.email,
        phone: s.phone || "—",
        college: s.college || "—",
        study_year: s.study_year || "—",
        plan: s.plan_id ? `${s.plan_id} (${s.months || 12} mo)` : "No Active Plan",
        payment_status: s.payment_status || "None",
        priority: priority,
      };
    });

    const columns = [
      { key: "name", label: "Student Name", width: 22 },
      { key: "email", label: "Email Address", width: 26 },
      { key: "phone", label: "Phone Number", width: 16 },
      { key: "college", label: "Medical College", width: 24 },
      { key: "study_year", label: "Academic Year", width: 18 },
      { key: "plan", label: "Current Subscription", width: 20 },
      { key: "payment_status", label: "Payment Status", width: 16 },
      { key: "priority", label: "Marketing / Sales Priority", width: 26 },
    ];

    downloadColorCodedExcelReport(
      `elixir-student-progress-directory-${new Date().toISOString().slice(0, 10)}`,
      "Elixir Student Learning & Progress Directory",
      columns,
      exportRows,
      (row) => (row.priority.includes("🔴") ? "high" : "low")
    );
  };

  return (
    <section className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl text-primary font-display flex items-center gap-2">
            <GraduationCap className="h-6 w-6 text-accent" /> Student Learning Progress Tracker
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Track individual performance, question mastery, focus sessions, and subscription standing for every doctor.
          </p>
        </div>

        <Button
          onClick={handleExportExcel}
          variant="outline"
          disabled={!students.length}
          className="gap-2 shrink-0 bg-primary/5 hover:bg-primary/10 border-primary/20 text-primary font-medium"
        >
          <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          Export All Progress (.xlsx)
        </Button>
      </div>

      {/* Search Bar */}
      <div className="flex max-w-xl items-center gap-2 rounded-lg border bg-card px-3 py-1 shadow-xs">
        <Search className="h-4 w-4 text-muted-foreground shrink-0" />
        <Input
          placeholder="Search student by name, email, phone, or college..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setOffset(0);
          }}
          className="border-0 shadow-none focus-visible:ring-0 text-sm"
        />
      </div>

      {/* Main Student Directory Table */}
      {usersQuery.isPending ? (
        <div className="py-12 text-center text-muted-foreground">Loading student records…</div>
      ) : usersQuery.error ? (
        <div className="py-12 text-center text-destructive">Failed to load student progress records.</div>
      ) : !students.length ? (
        <div className="py-12 text-center text-muted-foreground">No students found matching your search.</div>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-xs">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="border-b bg-muted/60 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="w-14 px-4 py-3.5">S.No.</th>
                <th className="px-4 py-3.5">Doctor / Student</th>
                <th className="px-4 py-3.5">Medical College & Year</th>
                <th className="px-4 py-3.5">Subscription Status</th>
                <th className="px-4 py-3.5">Approach Priority</th>
                <th className="px-4 py-3.5 text-right">Progress Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {students.map((s, idx) => {
                const hasPlan = !!s.plan_id;
                return (
                  <tr key={s.user_id} className="hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3.5 align-top tabular-nums text-muted-foreground">{offset + idx + 1}</td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        {s.phone && (
                          <a
                            href={`tel:${s.phone.replace(/[^+\d]/g, "")}`}
                            aria-label={`Call ${s.full_name || "student"}`}
                            title={`Call ${s.phone}`}
                            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <p className="font-semibold text-primary">{s.full_name || "Doctor"}</p>
                      </div>
                      <p className="text-xs text-muted-foreground">{s.email}</p>
                      {s.phone && (
                        <p className="text-xs text-muted-foreground flex items-center gap-1 mt-0.5">
                          <Phone className="h-3 w-3" /> {s.phone}
                        </p>
                      )}
                    </td>

                    <td className="px-4 py-3.5 max-w-xs">
                      <p className="font-medium text-foreground">{s.college || "College not set"}</p>
                      <p className="text-xs text-muted-foreground">{s.study_year || "Year not specified"}</p>
                    </td>

                    <td className="px-4 py-3.5">
                      {hasPlan ? (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/20 capitalize">
                          <CheckCircle2 className="h-3 w-3" />
                          {s.plan_id} {s.months ? `· ${s.months}m` : ""}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium bg-rose-500/10 text-rose-700 dark:text-rose-400 border border-rose-500/20">
                          <AlertCircle className="h-3 w-3" />
                          Unsubscribed
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5">
                      {!hasPlan ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300/40">
                          🔴 Approach First (Lead)
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs font-medium bg-muted text-muted-foreground">
                          🟢 Active Customer
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedStudentId(s.user_id)}
                          className="gap-1.5 h-8 text-xs font-medium"
                        >
                          <BarChart2 className="h-3.5 w-3.5 text-accent" />
                          Track Progress
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => onAllocate(s.user_id, s.full_name || s.email)}
                          className="h-8 text-xs"
                        >
                          Allocate
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Bottom Export & Pagination Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t pt-4">
        <div className="flex items-center gap-3">
          <Button
            variant="outline"
            disabled={offset === 0}
            onClick={() => setOffset(Math.max(0, offset - 50))}
          >
            Previous
          </Button>
          <span className="text-xs text-muted-foreground">
            {students.length ? `${offset + 1}–${offset + students.length}` : "0"}
          </span>
          <Button
            variant="outline"
            disabled={students.length < 50}
            onClick={() => setOffset(offset + 50)}
          >
            Next
          </Button>
        </div>

        {/* Scroll-to-bottom Excel Download */}
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground">
            {students.length} student records listed
          </span>
          <Button
            onClick={handleExportExcel}
            className="gap-2 bg-[#072a2b] text-[#f3fbfb] hover:bg-[#0e4547] font-semibold"
          >
            <Download className="h-4 w-4 text-[#5fcfcb]" />
            Download Excel Spreadsheet (.xlsx)
          </Button>
        </div>
      </div>

      {/* Detailed Student Progress Modal */}
      {selectedStudentId && (
        <Dialog open onOpenChange={(open) => !open && setSelectedStudentId(null)}>
          <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle className="text-2xl text-primary font-display flex items-center gap-2">
                <GraduationCap className="h-6 w-6 text-accent" /> Student Learning Record
              </DialogTitle>
              <DialogDescription>
                {detailQuery.data?.email || "Academic progress, MCQ mastery, and study metrics"}
              </DialogDescription>
            </DialogHeader>

            {detailQuery.isPending ? (
              <p className="py-8 text-center text-muted-foreground">Loading student progress…</p>
            ) : detailQuery.data ? (
              <div className="space-y-6">
                {/* Highlight Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-xl border bg-muted/40 p-3.5">
                    <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5 text-primary" /> Questions Solved
                    </p>
                    <p className="mt-1 text-2xl font-bold text-primary font-display">
                      {detailQuery.data.attempts}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-muted/40 p-3.5">
                    <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                      <Award className="h-3.5 w-3.5 text-emerald-600" /> Correct Answers
                    </p>
                    <p className="mt-1 text-2xl font-bold text-emerald-700 dark:text-emerald-400 font-display">
                      {detailQuery.data.correct}
                    </p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {detailQuery.data.attempts > 0
                        ? `${Math.round((detailQuery.data.correct / detailQuery.data.attempts) * 100)}% accuracy`
                        : "No attempts"}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-muted/40 p-3.5">
                    <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5 text-accent" /> Bookmarks Saved
                    </p>
                    <p className="mt-1 text-2xl font-bold text-accent font-display">
                      {detailQuery.data.bookmarks}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-muted/40 p-3.5">
                    <p className="text-xs text-muted-foreground font-medium flex items-center gap-1.5">
                      <Smartphone className="h-3.5 w-3.5 text-primary" /> Active Devices
                    </p>
                    <p className="mt-1 text-2xl font-bold text-primary font-display">
                      {detailQuery.data.devices.length}
                    </p>
                  </div>
                </div>

                {/* Profile Details */}
                <div className="rounded-xl border bg-card p-4 space-y-2 text-sm">
                  <h4 className="font-semibold text-foreground text-xs uppercase tracking-wider text-muted-foreground">
                    Doctor Profile & Education
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <span className="text-xs text-muted-foreground">Full Name:</span>
                      <div className="flex items-center gap-2">
                        {detailQuery.data.profile.phone && (
                          <a
                            href={`tel:${detailQuery.data.profile.phone.replace(/[^+\d]/g, "")}`}
                            aria-label={`Call ${detailQuery.data.profile.full_name || "student"}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-400"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                        )}
                        <p className="font-semibold text-primary">
                          {detailQuery.data.profile.full_name || "Doctor"}
                        </p>
                      </div>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Phone:</span>
                      <p className="font-medium text-foreground">
                        {detailQuery.data.profile.phone || "Not provided"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Medical College:</span>
                      <p className="font-medium text-foreground">
                        {detailQuery.data.profile.college || "—"}
                      </p>
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground">Course / Year:</span>
                      <p className="font-medium text-foreground">
                        {detailQuery.data.profile.study_year || "—"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Subscriptions History */}
                <div className="space-y-2">
                  <h4 className="font-semibold text-foreground text-sm flex items-center gap-1.5">
                    <Shield className="h-4 w-4 text-accent" /> Subscription & Access History
                  </h4>
                  {detailQuery.data.subscriptions.length ? (
                    <div className="divide-y rounded-xl border bg-card">
                      {detailQuery.data.subscriptions.map((s, idx) => (
                        <div key={s.id} className="p-3 flex items-center justify-between text-xs">
                          <div>
                            <p className="font-semibold capitalize text-primary">{idx + 1}. {s.plan_id}</p>
                            <p className="text-muted-foreground">
                              {dateLabel(s.starts_at)} → {dateLabel(s.ends_at)}
                            </p>
                          </div>
                          <span
                            className={cn(
                              "px-2 py-0.5 rounded text-[11px] font-semibold",
                              s.revoked
                                ? "bg-destructive/15 text-destructive"
                                : Date.parse(s.ends_at) < Date.now()
                                ? "bg-muted text-muted-foreground"
                                : "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                            )}
                          >
                            {s.revoked ? "Revoked" : Date.parse(s.ends_at) < Date.now() ? "Expired" : "Active"}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No subscriptions assigned.</p>
                  )}
                </div>

                {/* Recent Journey Activity */}
                <div className="space-y-2">
                  <h4 className="font-semibold text-foreground text-sm flex items-center gap-1.5">
                    <TrendingUp className="h-4 w-4 text-primary" /> Purchase & App Journey Steps
                  </h4>
                  {detailQuery.data.journey.length ? (
                    <div className="divide-y rounded-xl border bg-card max-h-48 overflow-y-auto">
                      {detailQuery.data.journey.map((j, idx) => (
                        <div key={j.id} className="p-2.5 flex items-center justify-between text-xs">
                          <div>
                            <span className="font-medium text-foreground capitalize">
                              {idx + 1}. {j.stage.replace(/_/g, " ")}
                            </span>
                            {j.plan_id && (
                              <span className="text-muted-foreground ml-1.5">({j.plan_id})</span>
                            )}
                          </div>
                          <span className="text-muted-foreground">
                            {new Date(j.created_at).toLocaleString("en-IN")} · {j.platform}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground italic">No purchase journey logged yet.</p>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2 border-t">
                  <Button
                    variant="outline"
                    onClick={() => {
                      const id = selectedStudentId;
                      const name = detailQuery.data?.profile.full_name || detailQuery.data?.email || "";
                      setSelectedStudentId(null);
                      onAllocate(id, name);
                    }}
                  >
                    Allocate Subscription
                  </Button>
                  <Button onClick={() => setSelectedStudentId(null)}>Close</Button>
                </div>
              </div>
            ) : null}
          </DialogContent>
        </Dialog>
      )}
    </section>
  );
}
