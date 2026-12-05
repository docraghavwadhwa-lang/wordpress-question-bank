// "Sales Pack": one Excel workbook, a tab per report, every row a person you can act on.
// Written as SpreadsheetML so priority colours, frozen headers, filters and dropdowns survive in Excel and Google Sheets.
import type { Lead, Interaction, SalesPayment, TeamMember, Tier, SalesRole } from "./types";
import type { Priority } from "./scoring";
import {
  activationStatus,
  accuracy,
  attemptLabel,
  queueFor,
  scriptFor,
  trialState,
  normalisePhone,
  renewalDaysLeft,
} from "./scoring";
import {
  DISPOSITIONS,
  LOST_REASONS,
  OBJECTION_TAGS,
  QUEUES,
  dispositionLabel,
  planName,
  type SalesConfig,
} from "./config";
import type { ReportSummary } from "./reports";

type Cell = string | number | null | undefined;
export interface SheetColumn {
  label: string;
  width?: number;
  num?: boolean;
  list?: readonly string[];
}
export interface Sheet {
  name: string;
  title: string;
  columns: SheetColumn[];
  rows: Cell[][];
  priorityCol?: number;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const TIER_STYLE: Record<string, string> = { P0: "P0", P1: "P1", P2: "P2", P3: "P3", Hold: "Hold" };
const STYLES = `
<Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="11"/></Style>
<Style ss:ID="Title"><Font ss:FontName="Calibri" ss:Size="13" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#072a2b" ss:Pattern="Solid"/></Style>
<Style ss:ID="Meta"><Font ss:FontName="Calibri" ss:Size="10" ss:Italic="1" ss:Color="#475569"/></Style>
<Style ss:ID="Head"><Font ss:FontName="Calibri" ss:Size="11" ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#0e4547" ss:Pattern="Solid"/><Alignment ss:Vertical="Center" ss:WrapText="1"/></Style>
<Style ss:ID="Text"><NumberFormat ss:Format="@"/></Style>
<Style ss:ID="P0"><Font ss:Bold="1" ss:Color="#991B1B"/><Interior ss:Color="#FEE2E2" ss:Pattern="Solid"/></Style>
<Style ss:ID="P1"><Font ss:Bold="1" ss:Color="#9A3412"/><Interior ss:Color="#FFEDD5" ss:Pattern="Solid"/></Style>
<Style ss:ID="P2"><Font ss:Bold="1" ss:Color="#854D0E"/><Interior ss:Color="#FEF9C3" ss:Pattern="Solid"/></Style>
<Style ss:ID="P3"><Font ss:Color="#374151"/><Interior ss:Color="#F3F4F6" ss:Pattern="Solid"/></Style>
<Style ss:ID="Hold"><Font ss:Color="#1E3A8A"/><Interior ss:Color="#DBEAFE" ss:Pattern="Solid"/></Style>`;

const colName = (i: number) => {
  let s = "";
  i++;
  while (i > 0) {
    const m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
};

export function buildWorkbook(sheets: Sheet[], meta: string) {
  const ws = sheets
    .map((sh) => {
      const n = sh.columns.length;
      const rows = sh.rows
        .map(
          (r) =>
            `<Row>${sh.columns
              .map((c, i) => {
                const v = r[i];
                if (v === null || v === undefined || v === "")
                  return `<Cell><Data ss:Type="String"></Data></Cell>`;
                const style =
                  i === sh.priorityCol && typeof v === "string"
                    ? TIER_STYLE[v.split(" ")[0] ?? ""]
                    : undefined;
                if (c.num && typeof v === "number" && Number.isFinite(v))
                  return `<Cell${style ? ` ss:StyleID="${style}"` : ""}><Data ss:Type="Number">${v}</Data></Cell>`;
                return `<Cell ss:StyleID="${style ?? "Text"}"><Data ss:Type="String">${esc(String(v))}</Data></Cell>`;
              })
              .join("")}</Row>`,
        )
        .join("");
      const validations = sh.columns
        .map((c, i) =>
          c.list
            ? `<DataValidation xmlns="urn:schemas-microsoft-com:office:excel"><Range>R4C${i + 1}:R${Math.max(4, sh.rows.length + 203)}C${i + 1}</Range><Type>List</Type><Value>&quot;${esc(c.list.join(",").replace(/"/g, ""))}&quot;</Value></DataValidation>`
            : "",
        )
        .join("");
      return `<Worksheet ss:Name="${esc(sh.name.slice(0, 31))}"><Table>${sh.columns.map((c) => `<Column ss:Width="${(c.width ?? 14) * 6.5}"/>`).join("")}
<Row ss:Height="22"><Cell ss:MergeAcross="${Math.max(0, n - 1)}" ss:StyleID="Title"><Data ss:Type="String">${esc(sh.title)}</Data></Cell></Row>
<Row><Cell ss:MergeAcross="${Math.max(0, n - 1)}" ss:StyleID="Meta"><Data ss:Type="String">${esc(`Exported ${sh.rows.length} rows · ${meta}`)}</Data></Cell></Row>
<Row ss:Height="30">${sh.columns.map((c) => `<Cell ss:StyleID="Head"><Data ss:Type="String">${esc(c.label)}</Data></Cell>`).join("")}</Row>${rows}</Table>
<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"><FreezePanes/><FrozenNoSplit/><SplitHorizontal>3</SplitHorizontal><TopRowBottomPane>3</TopRowBottomPane><ActivePane>2</ActivePane></WorksheetOptions>
${n ? `<AutoFilter x:Range="R3C1:R${sh.rows.length + 3}C${n}" xmlns="urn:schemas-microsoft-com:office:excel"/>` : ""}${validations}</Worksheet>`;
    })
    .join("");
  return `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:html="http://www.w3.org/TR/REC-html40"><Styles>${STYLES}</Styles>${ws}</Workbook>`;
}
void colName;

export function downloadWorkbook(filename: string, xml: string) {
  const blob = new Blob([xml], { type: "application/vnd.ms-excel;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const packFilename = (report: string, role: SalesRole | null) =>
  `elixir-${report}-${new Date().toISOString().slice(0, 10)}-${role ?? "admin"}.xls`;

const d = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
    : "";
const dt = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
const yn = (b: boolean | null | undefined) => (b === null || b === undefined ? "" : b ? "Y" : "N");
const rs = (paise: number | null | undefined) => (paise == null ? null : Math.round(paise) / 100);
const tierText = (p: Priority) => p.tier;
const reasonText = (p: Priority) =>
  p.reasons
    .slice(0, 4)
    .map((r) => (r.points ? `${r.label} (${r.points > 0 ? "+" : ""}${r.points})` : r.label))
    .join("; ");
const daysSince = (iso: string | null | undefined) =>
  iso ? Math.floor((Date.now() - Date.parse(iso)) / 86400_000) : null;
const consent = (l: Lead) =>
  l.lead?.do_not_contact
    ? "Do Not Contact"
    : l.lead?.consent_call === false
      ? "Withdrawn"
      : l.lead?.consent_call
        ? "Given"
        : "Not recorded";
const stageOf = (l: Lead) =>
  l.paid.active && l.paid.ever_paid
    ? "Paid"
    : l.lead?.board_bucket === "lost"
      ? "Lost"
      : l.lead?.board_bucket === "offer_sent"
        ? "Offer sent"
        : l.lead?.board_bucket === "interested"
          ? "Interested"
          : l.contact.calls > 0
            ? "Contacted"
            : "New";

export interface PackInput {
  leads: { lead: Lead; p: Priority }[];
  log: Interaction[];
  payments: SalesPayment[] | null;
  team: TeamMember[];
  report: ReportSummary | null;
  cfg: SalesConfig;
  role: SalesRole | null;
  filterLabel: string;
}

export function buildSalesPack(input: PackInput): Sheet[] {
  const { leads, log, payments, team, report, cfg, role } = input;
  const who = (id: string | null | undefined) =>
    id ? (team.find((t) => t.user_id === id)?.name ?? "Teammate") : "";
  const mask = (phone: string | null) =>
    role === "viewer"
      ? (phone ?? "").replace(/\d(?=\d{2})/g, "•")
      : (normalisePhone(phone) ?? phone ?? "");
  const byId = new Map(leads.map((x) => [x.lead.id, x]));
  const now = Date.now();

  const callSheet: Sheet = {
    name: "Call Sheet",
    title: "Call Sheet (today) — work top to bottom",
    priorityCol: 0,
    columns: [
      { label: "Priority", width: 9 },
      { label: "Score", num: true, width: 7 },
      { label: "Name", width: 22 },
      { label: "Phone", width: 15 },
      { label: "WhatsApp", width: 15 },
      { label: "Year", width: 12 },
      { label: "College", width: 26 },
      { label: "Trial Days Left", num: true },
      { label: "Usage (questions)", num: true },
      { label: "Last Called", width: 16 },
      { label: "Last Outcome", width: 20 },
      { label: "Attempt", width: 12 },
      { label: "Why Now", width: 40 },
      { label: "Script to Use", width: 16 },
      { label: "Best Time", width: 12 },
      { label: "Notes", width: 30 },
      { label: "Outcome", width: 22, list: DISPOSITIONS.map((x) => x.label) },
      { label: "Intent", list: ["1", "2", "3", "4", "5"], width: 7 },
      { label: "Next Action", width: 18 },
      { label: "Next Date", width: 14 },
    ],
    rows: leads
      .filter((x) => x.p.tier !== "Hold" && x.p.tier !== "P3" && queueFor(x.lead, x.p, now))
      .map(({ lead, p }) => {
        const t = trialState(lead, now);
        return [
          tierText(p),
          p.score,
          lead.full_name,
          mask(lead.phone),
          role === "viewer" ? "" : (lead.lead?.whatsapp ?? ""),
          lead.study_year,
          lead.college,
          t?.active ? Math.max(0, t.daysLeft) : null,
          t ? lead.usage.in_trial : lead.usage.total,
          dt(lead.contact.last_call_at),
          dispositionLabel(lead.contact.last_call_outcome),
          attemptLabel(lead, cfg),
          reasonText(p),
          scriptFor(lead, p, queueFor(lead, p, now), now),
          lead.lead?.preferred_call_time ?? "",
          "",
          "",
          "",
          "",
          "",
        ];
      }),
  };

  const callLog: Sheet = {
    name: "Call Log",
    title: "Call Log — who all did we call",
    columns: [
      { label: "Date", width: 12 },
      { label: "Time", width: 9 },
      { label: "Caller", width: 16 },
      { label: "Student", width: 22 },
      { label: "Phone", width: 15 },
      { label: "Channel", width: 11 },
      { label: "Disposition", width: 24 },
      { label: "Duration (s)", num: true },
      { label: "Intent", num: true, width: 7 },
      { label: "Objection Tags", width: 22 },
      { label: "Script Version", width: 14 },
      { label: "Queue", width: 14 },
      { label: "Notes", width: 36 },
      { label: "Next Action", width: 18 },
      { label: "Next Date", width: 14 },
      { label: "Paid within 7 days", width: 10 },
    ],
    rows: log
      .filter((i) =>
        ["call", "whatsapp", "sms", "email", "payment_link", "offer"].includes(i.channel),
      )
      .map((i) => {
        const l = byId.get(i.user_id)?.lead;
        const paid7 = l?.payments.verified_at
          ? Date.parse(l.payments.verified_at) >= Date.parse(i.created_at) &&
            Date.parse(l.payments.verified_at) - Date.parse(i.created_at) <= 7 * 86400_000
          : false;
        return [
          d(i.created_at),
          new Date(i.created_at).toLocaleTimeString("en-IN", {
            hour: "numeric",
            minute: "2-digit",
          }),
          who(i.actor_id),
          l?.full_name ?? "",
          mask(l?.phone ?? null),
          i.channel,
          i.channel === "call" ? dispositionLabel(i.disposition) : (i.disposition ?? ""),
          i.duration_seconds,
          i.intent,
          i.objections.join(", "),
          i.script_key ? `${i.script_key} v${i.script_version ?? 0}` : "",
          i.queue ?? "",
          i.notes ?? "",
          i.next_action ?? "",
          dt(i.next_action_at),
          yn(paid7),
        ];
      }),
  };

  const pipeline: Sheet = {
    name: "Pipeline",
    title: "Purchase progress / pipeline",
    priorityCol: 23,
    columns: [
      "Name",
      "Phone",
      "Email",
      "College",
      "Year",
      "Pipeline Stage",
      "Time in Stage (days)",
      "Stage Entered",
      "Plans Viewed (count)",
      "Plans Viewed Days",
      "Last Plan Viewed",
      "Coupon Tried",
      "Payment Attempts",
      "Last Payment Status",
      "Trial Status",
      "Days Left",
      "Usage",
      "Source",
      "Owner",
      "Attempts",
      "Last Called",
      "Last Outcome",
      "Next Action",
      "Priority",
      "Score",
      "Reason",
      "Next Action Date",
      "Internal Account",
      "Duplicate Of",
    ].map((label) => ({
      label,
      width: label.length > 14 ? 18 : 14,
      num: [
        "Plans Viewed (count)",
        "Plans Viewed Days",
        "Payment Attempts",
        "Days Left",
        "Usage",
        "Attempts",
        "Score",
        "Time in Stage (days)",
      ].includes(label),
    })),
    rows: leads.map(({ lead, p }) => {
      const t = trialState(lead, now);
      return [
        lead.full_name,
        mask(lead.phone),
        lead.email,
        lead.college,
        lead.study_year,
        stageOf(lead),
        daysSince(lead.lead?.bucket_changed_at ?? lead.created_at),
        d(lead.lead?.bucket_changed_at ?? lead.created_at),
        lead.journey.plan_views,
        lead.journey.plan_days,
        lead.journey.last_plan
          ? `${planName(lead.journey.last_plan)} ${lead.journey.last_months ?? 12}m`
          : "",
        lead.payments.last_coupon ?? (lead.journey.coupon_at ? "Opened" : ""),
        lead.payments.attempts,
        lead.payments.last_status ?? "",
        t ? (t.active ? "Active" : "Expired") : "None",
        t?.active ? Math.max(0, t.daysLeft) : null,
        lead.usage.total,
        lead.lead?.source ?? "",
        who(lead.lead?.owner_id),
        lead.contact.calls30,
        dt(lead.contact.last_call_at),
        dispositionLabel(lead.contact.last_call_outcome),
        lead.tasks.next?.title ?? "",
        tierText(p),
        p.score,
        reasonText(p),
        dt(lead.tasks.next?.due_at),
        yn(lead.lead?.is_internal),
        lead.lead?.merged_into ?? "",
      ];
    }),
  };

  const trialsSheet: Sheet = {
    name: "Trials",
    title: "Trial requests and trials",
    priorityCol: 25,
    columns: [
      "Student Name",
      "Phone",
      "WhatsApp",
      "Email",
      "College",
      "Year",
      "Trial Start",
      "Trial End",
      "Days Left",
      "Extension Used",
      "Questions Attempted",
      "Accuracy %",
      "Last Active",
      "Days Since Last Active",
      "Activation Status",
      "Request Status",
      "Approved By",
      "Reviewed Date",
      "Owner",
      "Last Called",
      "Last Outcome",
      "Attempts",
      "Next Action",
      "Next Action Date",
      "Intent",
      "Priority",
      "Score",
      "Priority Reason",
      "Converted",
      "Plan Bought",
      "Source",
      "Consent Status",
    ].map((label) => ({
      label,
      width: 15,
      num: [
        "Days Left",
        "Questions Attempted",
        "Accuracy %",
        "Days Since Last Active",
        "Attempts",
        "Intent",
        "Score",
      ].includes(label),
    })),
    rows: leads
      .filter((x) => x.lead.trial || x.lead.trial_request)
      .map(({ lead, p }) => {
        const t = trialState(lead, now);
        return [
          lead.full_name,
          mask(lead.phone),
          lead.lead?.whatsapp ?? "",
          lead.email,
          lead.college,
          lead.study_year,
          d(lead.trial?.starts_at),
          d(lead.trial?.ends_at),
          t?.active ? Math.max(0, t.daysLeft) : t ? 0 : null,
          lead.lead?.extensions_used ? `Y (${lead.lead.extensions_used})` : "N",
          lead.usage.in_trial,
          accuracy(lead),
          d(lead.usage.last_seen_at),
          daysSince(lead.usage.last_seen_at),
          activationStatus(lead),
          lead.trial_request?.status ?? "",
          who(lead.trial_request?.reviewed_by),
          lead.trial_request?.status === "pending" ? "" : d(lead.trial_request?.reviewed_at),
          who(lead.lead?.owner_id),
          dt(lead.contact.last_call_at),
          dispositionLabel(lead.contact.last_call_outcome),
          lead.contact.calls,
          lead.tasks.next?.title ?? "",
          dt(lead.tasks.next?.due_at),
          lead.lead?.intent ?? lead.contact.last_intent,
          tierText(p),
          p.score,
          reasonText(p),
          yn(lead.paid.ever_paid),
          lead.paid.active_plan ? planName(lead.paid.active_plan) : "",
          lead.lead?.source ?? "",
          consent(lead),
        ];
      }),
  };

  const subs: Sheet = {
    name: "Subscriptions",
    title: "Paying and granted subscribers",
    columns: [
      "Student Name",
      "Phone",
      "Email",
      "College",
      "Year",
      "Source",
      "Plan",
      "Ends",
      "Days Remaining",
      "Renewal Due Date",
      "Renewal Owner",
      "Usage last 7 days",
      "Questions total",
    ].map((label) => ({
      label,
      width: 15,
      num: ["Days Remaining", "Usage last 7 days", "Questions total"].includes(label),
    })),
    rows: leads
      .filter((x) => x.lead.paid.active || x.lead.paid.granted)
      .map(({ lead }) => {
        const left = renewalDaysLeft(lead, now);
        const end = lead.paid.active_ends_at;
        return [
          lead.full_name,
          mask(lead.phone),
          lead.email,
          lead.college,
          lead.study_year,
          lead.paid.ever_paid ? "Paid" : "Admin grant",
          planName(lead.paid.active_plan),
          d(end),
          left,
          end ? d(new Date(Date.parse(end) - 60 * 86400_000).toISOString()) : "",
          who(lead.lead?.owner_id),
          lead.usage.last7,
          lead.usage.total,
        ];
      }),
  };

  const pay: Sheet | null = payments
    ? {
        name: "Payments",
        title: "Payment requests with names, mismatches and recovery",
        columns: [
          "Student Name",
          "Phone",
          "Year",
          "College",
          "Plan",
          "Duration",
          "List Price ₹",
          "Coupon / Offer",
          "Discount ₹",
          "Discount %",
          "Amount Paid ₹",
          "Gateway Status",
          "Verified At",
          "Mismatch Flag",
          "Attempt Number",
          "Recovery Task Created",
          "Recovered",
          "Reconciled / Flag",
          "Requested At",
        ].map((label) => ({
          label,
          width: 15,
          num: [
            "List Price ₹",
            "Discount ₹",
            "Discount %",
            "Amount Paid ₹",
            "Attempt Number",
            "Duration",
          ].includes(label),
        })),
        rows: payments.map((pm) => [
          pm.full_name,
          mask(pm.phone),
          pm.study_year,
          pm.college,
          planName(pm.plan_id),
          pm.months,
          rs(pm.list_paise),
          pm.coupon_code ?? "",
          rs(pm.discount_amount_paise),
          pm.discount_percent,
          rs(pm.total_paise),
          pm.status,
          dt(pm.verified_paid_at),
          paymentMismatch(pm).join("; "),
          pm.attempt_number,
          yn(pm.recovery_task),
          pm.status === "approved" || pm.verified_paid_at ? "" : yn(pm.later_paid),
          pm.flag ? `${pm.flag.state}${pm.flag.reason ? `: ${pm.flag.reason}` : ""}` : "",
          dt(pm.created_at),
        ]),
      }
    : null;

  const progress: Sheet = {
    name: "Student progress",
    title: "Student progress directory",
    priorityCol: 18,
    columns: [
      "Name",
      "Phone",
      "Email",
      "College",
      "Year",
      "Questions Attempted",
      "Correct",
      "Accuracy %",
      "Days Active (last 14)",
      "Last Active",
      "Strongest Subject",
      "Weakest Subject",
      "Joined Date",
      "State",
      "Admission Year",
      "Exam Target",
      "Exam Date",
      "Trial End",
      "Priority",
      "Score",
      "Owner",
      "Last Called",
      "Next Action",
      "Consent",
    ].map((label) => ({
      label,
      width: 15,
      num: [
        "Questions Attempted",
        "Correct",
        "Accuracy %",
        "Days Active (last 14)",
        "Admission Year",
        "Score",
      ].includes(label),
    })),
    rows: leads.map(({ lead, p }) => [
      lead.full_name,
      mask(lead.phone),
      lead.email,
      lead.college,
      lead.study_year,
      lead.usage.total,
      lead.usage.correct,
      lead.usage.total ? Math.round((lead.usage.correct / lead.usage.total) * 100) : null,
      lead.usage.days14,
      d(lead.usage.last_seen_at),
      lead.usage.best_subject ?? "",
      lead.usage.weak_subject ?? "",
      d(lead.created_at),
      lead.college_state ?? "",
      lead.admission_year,
      lead.lead?.exam_target ?? lead.target_exam ?? "",
      d(lead.lead?.exam_date),
      d(lead.trial?.ends_at),
      tierText(p),
      p.score,
      who(lead.lead?.owner_id),
      dt(lead.contact.last_call_at),
      lead.tasks.next?.title ?? "",
      consent(lead),
    ]),
  };

  const directory: Sheet = {
    name: "Students directory",
    title: "Students directory (data quality)",
    priorityCol: 22,
    columns: [
      "Name",
      "Email",
      "Phone",
      "College",
      "Year",
      "Source",
      "Joined Date",
      "Profile Completeness %",
      "Missing Fields",
      "Internal Account",
      "Duplicate Of",
      "Phone Valid",
      "WhatsApp Number",
      "Language",
      "Preferred Call Time",
      "Exam Target and Date",
      "Trial Taken",
      "Ever Paid",
      "Referral Code",
      "Referred By",
      "College Paying Count",
      "Owner",
      "Priority",
      "Score",
      "Stage",
      "Consent",
      "Do Not Contact",
    ].map((label) => ({
      label,
      width: 15,
      num: ["Profile Completeness %", "College Paying Count", "Score"].includes(label),
    })),
    rows: leads.map(({ lead, p }) => {
      const fields: [string, unknown][] = [
        ["Name", lead.full_name],
        ["Phone", lead.phone],
        ["College", lead.college],
        ["Year", lead.study_year],
        ["State", lead.college_state],
        ["Exam target", lead.target_exam ?? lead.lead?.exam_target],
      ];
      const missing = fields.filter(([, v]) => !v).map(([k]) => k);
      return [
        lead.full_name,
        lead.email,
        mask(lead.phone),
        lead.college,
        lead.study_year,
        lead.lead?.source ?? "",
        d(lead.created_at),
        Math.round(((fields.length - missing.length) / fields.length) * 100),
        missing.join(", "),
        yn(lead.lead?.is_internal),
        lead.lead?.merged_into
          ? (byId.get(lead.lead.merged_into)?.lead.full_name ?? lead.lead.merged_into)
          : "",
        yn(normalisePhone(lead.phone) !== null && !lead.lead?.phone_invalid),
        lead.lead?.whatsapp ?? "",
        lead.lead?.language ?? "",
        lead.lead?.preferred_call_time ?? "",
        [lead.lead?.exam_target ?? lead.target_exam, d(lead.lead?.exam_date)]
          .filter(Boolean)
          .join(" · "),
        yn(!!lead.trial),
        yn(lead.paid.ever_paid),
        lead.lead?.referral_code ?? "",
        lead.lead?.referred_by ? (byId.get(lead.lead.referred_by)?.lead.full_name ?? "") : "",
        lead.college_paying,
        who(lead.lead?.owner_id),
        tierText(p),
        p.score,
        stageOf(lead),
        consent(lead),
        yn(lead.lead?.do_not_contact),
      ];
    }),
  };

  const stages = ["New", "Contacted", "Interested", "Offer sent", "Paid", "Lost"];
  const summary: Sheet = {
    name: "Pipeline Summary",
    title: "Pipeline summary",
    columns: [
      { label: "Stage", width: 14 },
      { label: "People", num: true },
      { label: "% of previous", num: true },
      { label: "Avg days in stage", num: true },
      { label: "Oldest lead", width: 22 },
      { label: "Top year", width: 18 },
      { label: "Top college", width: 28 },
    ],
    rows: stages.map((s, i) => {
      const xs = leads.filter((x) => !x.lead.lead?.is_internal && stageOf(x.lead) === s);
      const prev =
        i === 0
          ? null
          : leads.filter((x) => !x.lead.lead?.is_internal && stageOf(x.lead) === stages[i - 1])
              .length;
      const ages = xs.map(
        (x) => daysSince(x.lead.lead?.bucket_changed_at ?? x.lead.created_at) ?? 0,
      );
      const top = (k: (l: Lead) => string | null) => {
        const m = new Map<string, number>();
        xs.forEach((x) => {
          const v = k(x.lead);
          if (v) m.set(v, (m.get(v) ?? 0) + 1);
        });
        return Array.from(m.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
      };
      const oldest = xs
        .slice()
        .sort(
          (a, b) =>
            Date.parse(a.lead.lead?.bucket_changed_at ?? a.lead.created_at) -
            Date.parse(b.lead.lead?.bucket_changed_at ?? b.lead.created_at),
        )[0];
      return [
        s,
        xs.length,
        prev ? Math.round((xs.length / prev) * 100) : null,
        ages.length ? Math.round(ages.reduce((a, b) => a + b, 0) / ages.length) : null,
        oldest?.lead.full_name ?? "",
        top((l) => l.study_year),
        top((l) => l.college),
      ];
    }),
  };

  const lostLeads = leads.filter(
    (x) => x.lead.lead?.board_bucket === "lost" && !x.lead.lead?.is_internal,
  );
  const lost: Sheet = {
    name: "Lost Reasons",
    title: "Why people do not buy",
    columns: [
      { label: "Reason", width: 18, list: LOST_REASONS },
      { label: "Count", num: true },
      { label: "%", num: true },
      { label: "Plans", width: 20 },
      { label: "Years", width: 24 },
      { label: "Price quoted ₹ (avg)", num: true },
      { label: "Competitors named", width: 22 },
      { label: "Notes", width: 50 },
    ],
    rows: LOST_REASONS.map((reason) => {
      const xs = lostLeads.filter((x) => x.lead.lead?.lost_reason === reason);
      const tol = xs.map((x) => x.lead.lead?.price_tolerance_paise).filter((v): v is number => !!v);
      return [
        reason,
        xs.length,
        lostLeads.length ? Math.round((xs.length / lostLeads.length) * 100) : 0,
        Array.from(
          new Set(xs.map((x) => planName(x.lead.journey.last_plan)).filter((v) => v !== "—")),
        ).join(", "),
        Array.from(new Set(xs.map((x) => x.lead.study_year).filter(Boolean))).join(", "),
        tol.length ? Math.round(tol.reduce((a, b) => a + b, 0) / tol.length / 100) : null,
        Array.from(new Set(xs.map((x) => x.lead.lead?.competitor).filter(Boolean))).join(", "),
        xs
          .map((x) => x.lead.lead?.lost_note)
          .filter(Boolean)
          .join(" | "),
      ];
    }).filter((r) => (r[1] as number) > 0),
  };

  const traffic: Sheet | null = report
    ? {
        name: "Traffic",
        title: "Traffic and sales activity (distinct people per day)",
        columns: [
          "Date",
          "Viewed Plans",
          "Opened Payment",
          "Paid",
          "Revenue ₹",
          "New Trials",
          "Calls Made",
          "Calls Connected",
          "Weekday",
        ].map((label) => ({ label, num: !["Date", "Weekday"].includes(label), width: 13 })),
        rows: report.daily.map((x) => [
          x.day,
          x.views,
          x.checkout,
          x.paid,
          x.revenue,
          x.trials,
          x.calls,
          x.connected,
          new Date(x.day).toLocaleDateString("en-IN", { weekday: "short" }),
        ]),
      }
    : null;

  const readme: Sheet = {
    name: "README",
    title: "Elixir Sales Pack — how to read it",
    priorityCol: 1,
    columns: [
      { label: "Item", width: 26 },
      { label: "Meaning", width: 90 },
    ],
    rows: [
      ["Filter", input.filterLabel],
      [
        "P0",
        "P0 Hot: a hard rule fired (checkout or payment failed recently, trial ends ≤ 48h, callback due now) or score ≥ " +
          cfg.scoring.p0 +
          ". Call within the SLA.",
      ],
      [
        "P1",
        `P1 Today: score ${cfg.scoring.p1}–${cfg.scoring.p0 - 1}, or trial ends in 3–5 days, or new trial in 24h.`,
      ],
      ["P2", `P2 This week: score ${cfg.scoring.p2}–${cfg.scoring.p1 - 1}.`],
      ["P3", `P3 Nurture: score below ${cfg.scoring.p2}. No calls, messages only.`],
      [
        "Hold",
        "Hold: internal/test account, duplicate, Do Not Contact, parked, snoozed or already paying.",
      ],
      [
        "Score",
        "0–100 points from intent, engagement, urgency, fit and reachability. Weights are editable in Sales › Settings.",
      ],
      [
        "Attempt",
        `Calls in the last 30 days. Max ${cfg.cadence.maxAttempts30d}, then the lead is parked for ${cfg.cadence.parkDays} days.`,
      ],
      ["Queues", QUEUES.map((q) => q.label).join(" · ")],
      ["Outcome", DISPOSITIONS.map((x) => x.label).join(" · ")],
      ["Objections", OBJECTION_TAGS.join(" · ")],
      [
        "Counting",
        "Funnel numbers count distinct people, not events. Internal and duplicate accounts are excluded.",
      ],
      [
        "Role",
        role === "viewer"
          ? "Viewer export: phone numbers are masked."
          : role === "caller"
            ? "Caller export: only your leads."
            : "Admin export: all leads.",
      ],
    ],
  };
  const tierSet: Tier[] = ["P0", "P1", "P2", "P3", "Hold"];
  void tierSet;
  return [
    readme,
    callSheet,
    callLog,
    pipeline,
    summary,
    lost,
    trialsSheet,
    subs,
    ...(pay ? [pay] : []),
    progress,
    directory,
    ...(traffic ? [traffic] : []),
  ];
}

/** Payments that don't add up: below the cheapest plan, not list minus coupon, or a duplicate ₹0 subscription. */
export function paymentMismatch(pm: SalesPayment): string[] {
  const out: string[] = [];
  const paid = pm.status === "approved" || !!pm.verified_paid_at;
  if (paid && pm.min_plan_paise && pm.total_paise < pm.min_plan_paise * 0.5)
    out.push("Below the cheapest plan");
  if (
    pm.list_paise &&
    Math.abs(pm.list_paise - (pm.discount_amount_paise ?? 0) - pm.total_paise) > 100
  )
    out.push("Not list price minus discount");
  if (paid && pm.linked_subscriptions === 0) out.push("No linked subscription");
  if (pm.linked_subscriptions > 1) out.push("Several subscriptions linked");
  if (pm.zero_value_twins > 0) out.push("Duplicate ₹0 subscription");
  if (pm.is_internal) out.push("Internal account");
  return out;
}
