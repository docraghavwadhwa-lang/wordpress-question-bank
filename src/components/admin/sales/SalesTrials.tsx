import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { SalesRole } from "@/lib/sales/types";
import { dispositionLabel, planName } from "@/lib/sales/config";
import { activationStatus, trialState, yearShort } from "@/lib/sales/scoring";
import { fetchPaymentsData, flagPayment, salesKeys } from "@/lib/sales/api";
import { paymentMismatch } from "@/lib/sales/export";
import { LeadDrawer } from "./LeadDrawer";
import {
  Empty,
  Kpi,
  Loading,
  Section,
  Select,
  TierBadge,
  ago,
  rupee,
  useSales,
  useSalesAction,
  when,
  type Scored,
} from "./shared";

export function SalesTrials({
  role,
  onRequests,
}: {
  role: SalesRole | null;
  onRequests: () => void;
}) {
  const ctx = useSales();
  const [open, setOpen] = useState<Scored | null>(null);
  const [filter, setFilter] = useState("active");
  const now = Date.now();
  const trials = ctx.scored
    .map((s) => ({ s, t: trialState(s.lead, now) }))
    .filter((x) => x.t && !x.s.lead.lead?.is_internal);
  const rows = trials
    .filter(({ s, t }) =>
      filter === "all"
        ? true
        : filter === "risk"
          ? s.p.flags.activationRisk
          : filter === "ended"
            ? !t!.active && now - t!.end < 14 * 86400_000 && !s.lead.paid.active
            : t!.active,
    )
    .sort((a, b) => a.t!.end - b.t!.end);
  const active = trials.filter((x) => x.t!.active);
  const risk = trials.filter((x) => x.s.p.flags.activationRisk).length;
  const ending48 = active.filter((x) => x.t!.daysLeft <= 2).length;
  const ended14 = trials.filter((x) => !x.t!.active && now - x.t!.end < 14 * 86400_000);
  const converted = ended14.filter((x) => x.s.lead.paid.ever_paid).length;
  const pending = ctx.scored.filter((s) => s.lead.trial_request?.status === "pending").length;
  return (
    <Loading q={ctx.leads}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Trial Desk</h1>
            <p className="text-sm text-muted-foreground">
              Trials sorted by days left. Get them to activation, then to a plan before access ends.
            </p>
          </div>
          {pending > 0 && (
            <Button variant="outline" onClick={onRequests}>
              {pending} trial request{pending > 1 ? "s" : ""} waiting
            </Button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Active trials" value={active.length} />
          <Kpi label="Ending ≤ 48h" value={ending48} tone={ending48 ? "hot" : undefined} />
          <Kpi
            label="Activation risk"
            value={risk}
            hint={`Under ${ctx.cfg.trial.activationThreshold} questions after day 5`}
            tone={risk ? "warn" : undefined}
          />
          <Kpi label="Ended in 14 days → paid" value={`${converted} of ${ended14.length}`} />
        </div>
        <div className="flex gap-2">
          {[
            ["active", "Active"],
            ["risk", "Activation risk"],
            ["ended", "Ended, not paid"],
            ["all", "All"],
          ].map(([k, l]) => (
            <button
              type="button"
              key={k}
              onClick={() => setFilter(k!)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold",
                filter === k ? "bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-2">Priority</th>
                <th className="p-2">Student</th>
                <th className="p-2">Days left</th>
                <th className="p-2">Trial day</th>
                <th className="p-2">Questions</th>
                <th className="p-2">Activation</th>
                <th className="p-2">Last seen</th>
                <th className="p-2">Last call</th>
                <th className="p-2">Extension</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.map(({ s, t }) => (
                <tr
                  key={s.lead.id}
                  onClick={() => setOpen(s)}
                  className="cursor-pointer hover:bg-muted/40"
                >
                  <td className="p-2">
                    <TierBadge p={s.p} />
                  </td>
                  <td className="p-2">
                    <p className="font-medium">{s.lead.full_name || s.lead.email}</p>
                    <p className="text-xs text-muted-foreground">
                      {yearShort(s.lead.study_year)} · {s.lead.college ?? "—"}
                    </p>
                  </td>
                  <td
                    className={cn(
                      "p-2 font-semibold tabular-nums",
                      t!.active && t!.daysLeft <= 2 && "text-rose-700",
                    )}
                  >
                    {t!.active ? Math.max(0, t!.daysLeft) : s.lead.paid.active ? "Paid" : "Ended"}
                  </td>
                  <td className="p-2 text-xs">
                    {Math.min(t!.day, t!.length)} / {t!.length}
                  </td>
                  <td className="p-2 tabular-nums">{s.lead.usage.in_trial}</td>
                  <td className="p-2 text-xs">
                    {activationStatus(s.lead)}
                    {s.p.flags.activationRisk && (
                      <AlertTriangle className="ml-1 inline h-3.5 w-3.5 text-rose-600" />
                    )}
                  </td>
                  <td className="p-2 text-xs">{ago(s.lead.usage.last_seen_at)}</td>
                  <td className="p-2 text-xs">
                    {s.lead.contact.last_call_at
                      ? `${dispositionLabel(s.lead.contact.last_call_outcome)} · ${ago(s.lead.contact.last_call_at)}`
                      : "Never"}
                  </td>
                  <td className="p-2 text-xs">
                    {s.lead.lead?.extensions_used ? "Used" : "Available"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <Empty>No trials here.</Empty>}
        </div>
      </div>
      <LeadDrawer
        item={open ? (ctx.scored.find((s) => s.lead.id === open.lead.id) ?? open) : null}
        ctx={ctx}
        role={role}
        onClose={() => setOpen(null)}
      />
    </Loading>
  );
}

export function SalesRecovery({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const [open, setOpen] = useState<Scored | null>(null);
  const now = Date.now();
  const rows = ctx.scored
    .filter(
      (s) =>
        !s.lead.lead?.is_internal &&
        !s.lead.paid.active &&
        ((s.lead.journey.checkout_at &&
          now - Date.parse(s.lead.journey.checkout_at) < 7 * 86400_000) ||
          (s.lead.payments.last_unpaid_at &&
            now - Date.parse(s.lead.payments.last_unpaid_at) < 7 * 86400_000)),
    )
    .map((s) => {
      const at = Math.max(
        Date.parse(s.lead.journey.checkout_at ?? "1970-01-01"),
        Date.parse(s.lead.payments.last_unpaid_at ?? "1970-01-01"),
        Date.parse(s.lead.journey.failed_at ?? "1970-01-01"),
      );
      return { s, at };
    })
    .sort((a, b) => b.at - a.at);
  const contactedAfter = (s: Scored, at: number) =>
    !!s.lead.contact.last_contact_at && Date.parse(s.lead.contact.last_contact_at) >= at;
  const overdue = rows.filter(
    ({ s, at }) => !contactedAfter(s, at) && now - at > 60 * 60_000 && now - at < 72 * 3600_000,
  ).length;
  return (
    <Loading q={ctx.leads}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Checkout recovery</h1>
          <p className="text-sm text-muted-foreground">
            People who opened payment or had a payment fail in the last 7 days and haven't paid.
            Call within an hour.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Kpi label="To recover" value={rows.length} />
          <Kpi label="Past the 60-minute SLA" value={overdue} tone={overdue ? "hot" : "good"} />
          <Kpi
            label="Contacted since checkout"
            value={rows.filter(({ s, at }) => contactedAfter(s, at)).length}
          />
        </div>
        <Section title="Recovery list">
          {rows.length ? (
            <ul className="divide-y">
              {rows.map(({ s, at }) => (
                <li key={s.lead.id}>
                  <button
                    type="button"
                    onClick={() => setOpen(s)}
                    className="flex w-full items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <TierBadge p={s.p} />
                        <span className="font-medium">{s.lead.full_name || s.lead.email}</span>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {s.lead.journey.failed_at &&
                        Date.parse(s.lead.journey.failed_at) >= at - 1000
                          ? "Payment failed"
                          : "Opened payment"}{" "}
                        · {planName(s.lead.journey.last_plan ?? s.lead.payments.last_plan)}{" "}
                        {s.lead.journey.last_months ? `${s.lead.journey.last_months / 12}y` : ""}
                        {s.lead.payments.last_coupon
                          ? ` · coupon ${s.lead.payments.last_coupon}`
                          : ""}{" "}
                        · {s.lead.payments.attempts} attempt
                        {s.lead.payments.attempts === 1 ? "" : "s"}
                      </p>
                    </div>
                    <div className="shrink-0 text-right text-xs">
                      <p
                        className={cn(
                          !contactedAfter(s, at) && now - at > 3600_000
                            ? "font-semibold text-rose-700"
                            : "text-muted-foreground",
                        )}
                      >
                        {ago(new Date(at).toISOString())}
                      </p>
                      <p className="text-muted-foreground">
                        {contactedAfter(s, at) ? "Contacted" : "Not contacted"}
                      </p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>No open checkouts. Good.</Empty>
          )}
        </Section>
        {role === "admin" && <PaymentCheck />}
      </div>
      <LeadDrawer
        item={open ? (ctx.scored.find((s) => s.lead.id === open.lead.id) ?? open) : null}
        ctx={ctx}
        role={role}
        onClose={() => setOpen(null)}
      />
    </Loading>
  );
}

function PaymentCheck() {
  const payments = useQuery({ queryKey: salesKeys.payments, queryFn: fetchPaymentsData });
  const action = useSalesAction();
  const [only, setOnly] = useState(true);
  const [reason, setReason] = useState<Record<string, string>>({});
  const rows = (payments.data ?? [])
    .map((p) => ({ p, issues: paymentMismatch(p) }))
    .filter((x) => !only || (x.issues.length && !x.p.flag));
  return (
    <Section
      title="Payment check"
      action={
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} />
          Only unreviewed mismatches
        </label>
      }
    >
      <p className="mb-3 text-xs text-muted-foreground">
        Payments that don't add up: below the cheapest plan, not list price minus coupon, no linked
        subscription, or a duplicate ₹0 subscription. Marking one here never changes the payment
        itself.
      </p>
      <Loading q={payments}>
        {rows.length ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="text-left text-xs text-muted-foreground">
                <tr>
                  <th className="p-2">Student</th>
                  <th className="p-2">Plan</th>
                  <th className="p-2">List</th>
                  <th className="p-2">Paid</th>
                  <th className="p-2">Coupon</th>
                  <th className="p-2">Status</th>
                  <th className="p-2">Issues</th>
                  <th className="p-2">Review</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.slice(0, 100).map(({ p, issues }) => (
                  <tr key={p.id}>
                    <td className="p-2">
                      <p className="font-medium">{p.full_name ?? p.email}</p>
                      <p className="text-xs text-muted-foreground">{when(p.created_at)}</p>
                    </td>
                    <td className="p-2 text-xs">
                      {planName(p.plan_id)} · {p.months}m
                    </td>
                    <td className="p-2 tabular-nums">{rupee(p.list_paise)}</td>
                    <td className="p-2 tabular-nums">{rupee(p.total_paise)}</td>
                    <td className="p-2 text-xs">{p.coupon_code ?? "—"}</td>
                    <td className="p-2 text-xs">{p.verified_paid_at ? "Verified" : p.status}</td>
                    <td className="p-2 text-xs text-rose-700">{issues.join(" · ") || "—"}</td>
                    <td className="p-2">
                      {p.flag ? (
                        <button
                          type="button"
                          className="text-xs underline"
                          onClick={() =>
                            void action.run(() => flagPayment(p.id, "", ""), "Flag cleared")
                          }
                        >
                          {p.flag.state}
                          {p.flag.reason ? `: ${p.flag.reason}` : ""} ×
                        </button>
                      ) : (
                        <div className="flex gap-1">
                          <Input
                            className="h-8 w-32 text-xs"
                            placeholder="Reason"
                            value={reason[p.id] ?? ""}
                            onChange={(e) => setReason({ ...reason, [p.id]: e.target.value })}
                          />
                          <Select
                            label="Mark as"
                            value=""
                            onChange={(v) =>
                              void action.run(
                                () => flagPayment(p.id, v, reason[p.id] ?? ""),
                                "Marked",
                              )
                            }
                            className="h-8 text-xs"
                          >
                            <option value="">Mark…</option>
                            <option value="reconciled">Reconciled</option>
                            <option value="test">Test payment</option>
                            <option value="refunded">Refunded</option>
                            <option value="chargeback">Chargeback</option>
                            <option value="ignored">Ignore</option>
                          </Select>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>Nothing to review.</Empty>
        )}
      </Loading>
    </Section>
  );
}
