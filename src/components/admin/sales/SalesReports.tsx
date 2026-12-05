import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { SalesRole } from "@/lib/sales/types";
import { dispositionLabel } from "@/lib/sales/config";
import { fetchReport, salesKeys } from "@/lib/sales/api";
import { computeReport } from "@/lib/sales/reports";
import { buildWorkbook, downloadWorkbook, packFilename, type Sheet } from "@/lib/sales/export";
import { Empty, Kpi, Loading, Section, rupee, useSales, useTeamName } from "./shared";

const iso = (d: Date) => d.toISOString().slice(0, 10);

function Bars({ rows }: { rows: { label: string; n: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <Empty>No data in this period.</Empty>;
  return (
    <ul className="space-y-1.5">
      {rows.slice(0, 12).map((r) => (
        <li key={r.label} className="text-xs">
          <div className="flex justify-between">
            <span>{r.label}</span>
            <span className="tabular-nums">{r.n}</span>
          </div>
          <div className="mt-0.5 h-1.5 rounded bg-muted">
            <div className="h-1.5 rounded bg-primary" style={{ width: `${(r.n / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function SalesReports({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const name = useTeamName(ctx.team.data);
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 86400_000)));
  const [to, setTo] = useState(iso(new Date()));
  const fromIso = new Date(`${from}T00:00:00+05:30`).toISOString();
  const toIso = new Date(`${to}T23:59:59+05:30`).toISOString();
  const raw = useQuery({
    queryKey: salesKeys.report(fromIso, toIso),
    queryFn: () => fetchReport(fromIso, toIso),
  });
  const r = useMemo(
    () => (raw.data ? computeReport(raw.data, fromIso, toIso) : null),
    [raw.data, fromIso, toIso],
  );
  const preset = (days: number) => {
    setFrom(iso(new Date(Date.now() - days * 86400_000)));
    setTo(iso(new Date()));
  };

  function exportReport() {
    if (!r) return;
    const sheets: Sheet[] = [
      {
        name: "Funnel",
        title: `Funnel (distinct people) ${from} → ${to}`,
        columns: [
          { label: "Step", width: 18 },
          { label: "People", num: true },
          { label: "% of previous", num: true },
        ],
        rows: r.funnel.map((f, i) => [
          f.step,
          f.n,
          i ? (r.funnel[i - 1]!.n ? Math.round((f.n / r.funnel[i - 1]!.n) * 100) : null) : null,
        ]),
      },
      {
        name: "Daily",
        title: "Daily activity",
        columns: [
          "Date",
          "Viewed plans",
          "Opened payment",
          "Paid",
          "Revenue ₹",
          "Trials",
          "Calls",
          "Connected",
        ].map((label, i) => ({ label, num: i > 0 })),
        rows: r.daily.map((d) => [
          d.day,
          d.views,
          d.checkout,
          d.paid,
          d.revenue,
          d.trials,
          d.calls,
          d.connected,
        ]),
      },
      {
        name: "Trial cohorts",
        title: "Trial cohorts by week",
        columns: [
          "Week of",
          "Started",
          "Activated (10+ q in 5 days)",
          "Converted",
          "Revenue ₹ per 100 trials",
        ].map((label, i) => ({ label, num: i > 0, width: 18 })),
        rows: r.cohorts.map((c) => [c.week, c.started, c.activated, c.converted, c.revenuePer100]),
      },
      {
        name: "Callers",
        title: "Caller productivity",
        columns: [
          "Caller",
          "Calls",
          "Connected",
          "Connect %",
          "Payment links",
          "WhatsApps",
          "Paid within 7 days",
        ].map((label, i) => ({ label, num: i > 0, width: 15 })),
        rows: r.callers.map((c) => [
          name(c.id),
          c.calls,
          c.connected,
          c.calls ? Math.round((c.connected / c.calls) * 100) : null,
          c.links,
          c.whatsapps,
          c.converted,
        ]),
      },
      {
        name: "Scripts",
        title: "Script performance by version",
        columns: [
          "Script",
          "Version",
          "Calls",
          "Connected",
          "Paid within 7 days",
          "Paid per 100 calls",
        ].map((label, i) => ({ label, num: i > 0 })),
        rows: r.scripts.map((s) => [
          s.key,
          s.version,
          s.calls,
          s.connected,
          s.paid,
          s.calls ? Math.round((s.paid / s.calls) * 1000) / 10 : null,
        ]),
      },
      {
        name: "Objections",
        title: "Objections heard",
        columns: [
          { label: "Objection", width: 20 },
          { label: "Times", num: true },
        ],
        rows: r.objections.map((o) => [o.label, o.n]),
      },
      {
        name: "Plans",
        title: "Revenue by plan",
        columns: [
          { label: "Plan", width: 20 },
          { label: "Purchases", num: true },
          { label: "Revenue ₹", num: true },
        ],
        rows: r.byPlan.map((p) => [p.label, p.n, p.revenue / 100]),
      },
    ];
    downloadWorkbook(packFilename("sales-report", role), buildWorkbook(sheets, `${from} to ${to}`));
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Sales reports</h1>
          <p className="text-sm text-muted-foreground">
            Distinct people, not events. Internal and duplicate accounts are left out.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {[7, 30, 90].map((d) => (
            <Button key={d} size="sm" variant="outline" onClick={() => preset(d)}>
              {d}d
            </Button>
          ))}
          <Input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="h-9 w-40"
          />
          <Input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="h-9 w-40"
          />
          <Button size="sm" onClick={exportReport} disabled={!r}>
            <Download className="mr-1.5 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>
      <Loading q={raw}>
        {r && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Kpi label="Revenue" value={rupee(r.revenue)} hint={`${r.paidPeople} people paid`} />
              <Kpi label="Discounts given" value={rupee(r.discount)} />
              <Kpi
                label="Plan view → paid"
                value={
                  r.funnel[1]!.n
                    ? `${Math.round((r.paidPeople / r.funnel[1]!.n) * 1000) / 10}%`
                    : "—"
                }
              />
              <Kpi
                label="Speed to lead (median)"
                value={r.slaMedian != null ? `${r.slaMedian} min` : "—"}
                hint={
                  r.slaCount
                    ? `${r.slaWithin60} of ${r.slaCount} within 60 min`
                    : "No recovery calls yet"
                }
                tone={r.slaMedian != null ? (r.slaMedian <= 60 ? "good" : "hot") : undefined}
              />
              <Kpi
                label="New sign-ups"
                value={r.signups}
                hint={`${r.callbacksBooked} callbacks booked`}
              />
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <Section title="Funnel">
                <div className="space-y-2">
                  {r.funnel.map((f, i) => {
                    const prev = i ? r.funnel[i - 1]!.n : f.n;
                    return (
                      <div key={f.step}>
                        <div className="flex justify-between text-sm">
                          <span>{f.step}</span>
                          <span className="tabular-nums">
                            {f.n}
                            {i > 0 && prev ? (
                              <span className="ml-2 text-xs text-muted-foreground">
                                {Math.round((f.n / prev) * 100)}%
                              </span>
                            ) : null}
                          </span>
                        </div>
                        <div className="mt-1 h-2.5 rounded bg-muted">
                          <div
                            className="h-2.5 rounded bg-primary"
                            style={{
                              width: `${r.funnel[0]!.n ? (f.n / r.funnel[0]!.n) * 100 : 0}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                  <p className="pt-1 text-xs text-muted-foreground">
                    {r.failed} people had a failed or cancelled payment.
                  </p>
                </div>
              </Section>
              <Section title="Daily: plan views, checkouts and paid">
                <div className="h-56">
                  <ResponsiveContainer>
                    <LineChart data={r.daily}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis
                        dataKey="day"
                        tickFormatter={(d: string) => d.slice(5)}
                        fontSize={10}
                      />
                      <YAxis allowDecimals={false} fontSize={10} width={28} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Line dataKey="views" name="Viewed plans" stroke="#0e7490" dot={false} />
                      <Line dataKey="checkout" name="Opened payment" stroke="#f59e0b" dot={false} />
                      <Line dataKey="paid" name="Paid" stroke="#16a34a" dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </Section>
              <Section title="Calls per day">
                <div className="h-56">
                  <ResponsiveContainer>
                    <BarChart data={r.daily}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                      <XAxis
                        dataKey="day"
                        tickFormatter={(d: string) => d.slice(5)}
                        fontSize={10}
                      />
                      <YAxis allowDecimals={false} fontSize={10} width={28} />
                      <Tooltip />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="calls" name="Calls" fill="#94a3b8" />
                      <Bar dataKey="connected" name="Connected" fill="#0e7490" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Section>
              <Section title="Trial cohorts (by week started)">
                {r.cohorts.length ? (
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="py-1">Week of</th>
                        <th>Started</th>
                        <th>Activated</th>
                        <th>Converted</th>
                        <th>₹ / 100 trials</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.cohorts.map((c) => (
                        <tr key={c.week} className="border-t">
                          <td className="py-1">{c.week}</td>
                          <td>{c.started}</td>
                          <td>
                            {c.activated}{" "}
                            <span className="text-xs text-muted-foreground">
                              {c.started ? Math.round((c.activated / c.started) * 100) : 0}%
                            </span>
                          </td>
                          <td>
                            {c.converted}{" "}
                            <span className="text-xs text-muted-foreground">
                              {c.started ? Math.round((c.converted / c.started) * 100) : 0}%
                            </span>
                          </td>
                          <td>₹{c.revenuePer100.toLocaleString("en-IN")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <Empty>No trials started in this period.</Empty>
                )}
              </Section>
              <Section title="Callers">
                {r.callers.length ? (
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="py-1">Caller</th>
                        <th>Calls</th>
                        <th>Connected</th>
                        <th>Links</th>
                        <th>Paid in 7d</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.callers.map((c) => (
                        <tr key={c.id} className="border-t">
                          <td className="py-1">{name(c.id)}</td>
                          <td>{c.calls}</td>
                          <td>
                            {c.connected}{" "}
                            <span className="text-xs text-muted-foreground">
                              {c.calls ? Math.round((c.connected / c.calls) * 100) : 0}%
                            </span>
                          </td>
                          <td>{c.links}</td>
                          <td>{c.converted}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <Empty>No calls logged in this period.</Empty>
                )}
              </Section>
              <Section title="Call outcomes">
                <Bars
                  rows={r.outcomes.map((o) => ({ label: dispositionLabel(o.label), n: o.n }))}
                />
              </Section>
              <Section title="Objections heard">
                <Bars rows={r.objections} />
              </Section>
              <Section title="Lost reasons and competitors">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Bars rows={r.lost} />
                  <Bars rows={r.competitors} />
                </div>
                {r.tolerance.length > 0 && (
                  <p className="mt-3 text-xs text-muted-foreground">
                    Price students said they'd pay: median ₹
                    {[...r.tolerance]
                      .sort((a, b) => a - b)
                      [Math.floor(r.tolerance.length / 2)]!.toLocaleString("en-IN")}{" "}
                    ({r.tolerance.length} answers)
                  </p>
                )}
              </Section>
              <Section title="Scripts (paid within 7 days of the call)">
                {r.scripts.length ? (
                  <table className="w-full text-sm">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="py-1">Script</th>
                        <th>Calls</th>
                        <th>Connected</th>
                        <th>Paid</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.scripts.map((s) => (
                        <tr key={`${s.key}${s.version}`} className="border-t">
                          <td className="py-1">
                            {s.key} v{s.version}
                          </td>
                          <td>{s.calls}</td>
                          <td>{s.connected}</td>
                          <td>{s.paid}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <Empty>Log calls with a script to compare versions.</Empty>
                )}
              </Section>
              <Section title="Revenue by plan">
                {r.byPlan.length ? (
                  <ul className="space-y-1 text-sm">
                    {r.byPlan.map((p) => (
                      <li key={p.label} className="flex justify-between">
                        <span>{p.label}</span>
                        <span className="tabular-nums">
                          {p.n} · {rupee(p.revenue)}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>No verified payments in this period.</Empty>
                )}
                <div className="mt-3">
                  <p className="mb-1 text-xs font-semibold">Coupons used</p>
                  <Bars rows={r.byCoupon} />
                </div>
              </Section>
              <Section title="Sign-ups by source and year">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Bars rows={r.sources} />
                  <Bars rows={r.years} />
                </div>
              </Section>
              <Section title="Price changes (purchases per 100 plan viewers, 14 days either side)">
                {r.changes.length ? (
                  <ul className="space-y-2 text-sm">
                    {r.changes.map((c) => (
                      <li key={c.day} className="border-b pb-2">
                        <p className="font-medium">
                          {c.day}:{" "}
                          {c.changes
                            .map(
                              (x) =>
                                `${x.plan_id} ${x.months}m ${rupee(x.old_paise)}→${rupee(x.new_paise)}`,
                            )
                            .join(", ")}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Before: {c.before.per100 ?? "—"} ({c.before.paid}/{c.before.views}) ·
                          After: {c.after.per100 ?? "—"} ({c.after.paid}/{c.after.views})
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>
                    No price changes recorded yet. Changes are logged automatically from now on.
                  </Empty>
                )}
              </Section>
            </div>
          </>
        )}
      </Loading>
    </div>
  );
}
