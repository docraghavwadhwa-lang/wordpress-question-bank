// Report numbers counted as distinct people, internal and duplicate accounts excluded.
import type { ReportData } from "./types";

const dayKey = (iso: string) =>
  new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(0, 10);
const isPaid = (p: { status: string; verified: string | null }) =>
  !!p.verified || p.status === "approved";
const weekKey = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 330 * 60_000);
  const day = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
};

export function computeReport(r: ReportData, fromIso: string, toIso: string) {
  const internal = new Set(r.internal);
  const from = Date.parse(fromIso),
    to = Date.parse(toIso);
  const inRange = (iso: string) => {
    const t = Date.parse(iso);
    return t >= from && t <= to;
  };
  const ok = (u: string) => !internal.has(u);
  const journey = r.journey.filter((j) => ok(j.u));
  const people = (pred: (s: string) => boolean) =>
    new Set(journey.filter((j) => pred(j.s)).map((j) => j.u));
  const paidRows = r.payments.filter((p) => ok(p.u) && isPaid(p) && inRange(p.verified ?? p.t));
  const visited = new Set([
    ...r.visits.filter((v) => ok(v.u)).map((v) => v.u),
    ...r.active_days.filter((v) => ok(v.u)).map((v) => v.u),
    ...journey.map((j) => j.u),
  ]);
  const viewed = people((s) => s === "plans_viewed");
  const coupon = people((s) => s === "coupon_page");
  const opened = people((s) => s === "payment_page" || s === "payment_opened");
  const paid = new Set(paidRows.map((p) => p.u));
  const funnel = [
    { step: "Visited", n: visited.size },
    { step: "Viewed plans", n: viewed.size },
    { step: "Opened coupon", n: coupon.size },
    { step: "Opened payment", n: opened.size },
    { step: "Paid", n: paid.size },
  ];
  const failed = new Set(
    journey.filter((j) => j.s === "payment_failed" || j.s === "payment_cancelled").map((j) => j.u),
  );
  const revenue = paidRows.reduce((s, p) => s + p.total, 0);
  const discount = paidRows.reduce((s, p) => s + (p.disc ?? 0), 0);

  // Daily series
  const days: string[] = [];
  for (let t = from; t <= to; t += 86400_000) days.push(dayKey(new Date(t).toISOString()));
  const uniqDays = Array.from(new Set(days));
  const calls = r.interactions.filter((i) => i.c === "call" && ok(i.u));
  const daily = uniqDays.map((d) => ({
    day: d,
    views: new Set(
      journey.filter((j) => j.s === "plans_viewed" && dayKey(j.t) === d).map((j) => j.u),
    ).size,
    checkout: new Set(
      journey
        .filter((j) => (j.s === "payment_page" || j.s === "payment_opened") && dayKey(j.t) === d)
        .map((j) => j.u),
    ).size,
    paid: new Set(paidRows.filter((p) => dayKey(p.verified ?? p.t) === d).map((p) => p.u)).size,
    revenue:
      paidRows.filter((p) => dayKey(p.verified ?? p.t) === d).reduce((s, p) => s + p.total, 0) /
      100,
    calls: calls.filter((c) => dayKey(c.t) === d).length,
    connected: calls.filter((c) => dayKey(c.t) === d && (c.d ?? "").startsWith("spoke")).length,
    trials: r.trials.filter((t) => ok(t.u) && dayKey(t.start) === d).length,
  }));

  // Paid within 7 days of an interaction
  const firstPaidAfter = (u: string, t: string) =>
    r.payments.some(
      (p) =>
        p.u === u &&
        isPaid(p) &&
        Date.parse(p.verified ?? p.t) >= Date.parse(t) &&
        Date.parse(p.verified ?? p.t) - Date.parse(t) <= 7 * 86400_000,
    );

  // Trial cohorts by week
  const cohorts = new Map<
    string,
    { week: string; started: number; activated: number; converted: number; revenue: number }
  >();
  for (const t of r.trials.filter((x) => ok(x.u))) {
    const k = weekKey(t.start);
    const c = cohorts.get(k) ?? { week: k, started: 0, activated: 0, converted: 0, revenue: 0 };
    c.started++;
    if (t.first5 >= 10) c.activated++;
    const pays = r.payments.filter(
      (p) => p.u === t.u && isPaid(p) && Date.parse(p.verified ?? p.t) >= Date.parse(t.start),
    );
    if (pays.length) {
      c.converted++;
      c.revenue += pays.reduce((s, p) => s + p.total, 0);
    }
    cohorts.set(k, c);
  }
  const cohortRows = Array.from(cohorts.values())
    .sort((a, b) => a.week.localeCompare(b.week))
    .map((c) => ({
      ...c,
      revenuePer100: c.started ? Math.round((c.revenue / 100 / c.started) * 100) : 0,
    }));

  // Callers
  const byCaller = new Map<
    string,
    { calls: number; connected: number; links: number; whatsapps: number; converted: number }
  >();
  for (const i of r.interactions.filter((x) => ok(x.u))) {
    const k = i.a ?? "system";
    const c = byCaller.get(k) ?? { calls: 0, connected: 0, links: 0, whatsapps: 0, converted: 0 };
    if (i.c === "call") {
      c.calls++;
      if ((i.d ?? "").startsWith("spoke")) c.connected++;
      if (firstPaidAfter(i.u, i.t)) c.converted++;
    }
    if (i.c === "payment_link") c.links++;
    if (i.c === "whatsapp") c.whatsapps++;
    byCaller.set(k, c);
  }
  const callbacksBooked = r.tasks.filter((t) => t.src === "human" && inRange(t.c)).length;

  const count = <T>(xs: T[], key: (x: T) => string | null | undefined) => {
    const m = new Map<string, number>();
    for (const x of xs) {
      const k = key(x);
      if (k) m.set(k, (m.get(k) ?? 0) + 1);
    }
    return Array.from(m.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([label, n]) => ({ label, n }));
  };
  const outcomes = count(calls, (c) => c.d);
  const objections = count(
    r.interactions.filter((i) => ok(i.u)).flatMap((i) => i.o.map((o) => ({ o }))),
    (x) => x.o,
  );
  const lost = count(
    r.profiles.filter((p) => ok(p.u)),
    (p) => p.lost,
  );
  const competitors = count(
    r.profiles.filter((p) => ok(p.u)),
    (p) => p.comp,
  );
  const tolerance = r.profiles.filter((p) => ok(p.u) && p.tol).map((p) => p.tol! / 100);

  // Script performance per version
  const scripts = new Map<
    string,
    { key: string; version: number; calls: number; connected: number; paid: number }
  >();
  for (const c of calls.filter((x) => x.k)) {
    const id = `${c.k}@${c.v ?? 0}`;
    const s = scripts.get(id) ?? { key: c.k!, version: c.v ?? 0, calls: 0, connected: 0, paid: 0 };
    s.calls++;
    if ((c.d ?? "").startsWith("spoke")) s.connected++;
    if (firstPaidAfter(c.u, c.t)) s.paid++;
    scripts.set(id, s);
  }

  // Speed to lead: P0 recovery tasks, created → first call after it
  const sla: number[] = [];
  for (const t of r.tasks.filter((x) => x.k === "recovery" && inRange(x.c))) {
    const first = calls
      .filter((c) => c.u === t.u && Date.parse(c.t) >= Date.parse(t.c))
      .map((c) => Date.parse(c.t))
      .sort((a, b) => a - b)[0];
    if (first) sla.push((first - Date.parse(t.c)) / 60_000);
  }
  sla.sort((a, b) => a - b);

  // Plans and offers
  const byPlan = count(paidRows, (p) => `${p.p} · ${p.m}m`).map((x) => ({
    ...x,
    revenue: paidRows
      .filter((p) => `${p.p} · ${p.m}m` === x.label)
      .reduce((s, p) => s + p.total, 0),
  }));
  const byCoupon = count(paidRows, (p) => p.coupon ?? "No coupon");

  // Price changes: purchases per 100 plan-view people, 14 days before vs after
  const changes = Array.from(new Set(r.price_changes.map((c) => dayKey(c.changed_at)))).map((d) => {
    const t = Date.parse(d);
    const win = (a: number, b: number) => {
      const v = new Set(
        journey
          .filter((j) => j.s === "plans_viewed" && Date.parse(j.t) >= a && Date.parse(j.t) < b)
          .map((j) => j.u),
      ).size;
      const pd = new Set(
        r.payments
          .filter(
            (p) =>
              ok(p.u) &&
              isPaid(p) &&
              Date.parse(p.verified ?? p.t) >= a &&
              Date.parse(p.verified ?? p.t) < b,
          )
          .map((p) => p.u),
      ).size;
      return { views: v, paid: pd, per100: v ? Math.round((pd / v) * 1000) / 10 : null };
    };
    return {
      day: d,
      before: win(t - 14 * 86400_000, t),
      after: win(t, t + 14 * 86400_000),
      changes: r.price_changes.filter((c) => dayKey(c.changed_at) === d),
    };
  });

  // Signups by source and year
  const signups = r.profiles.filter((p) => ok(p.u) && inRange(p.t));
  const sources = count(signups, (p) => p.src ?? "Unknown");
  const years = count(signups, (p) => p.y ?? "Unknown");
  const platforms = count(
    journey.filter((j) => inRange(j.t)),
    (j) => j.f ?? "unknown",
  );

  return {
    funnel,
    failed: failed.size,
    revenue,
    discount,
    paidPeople: paid.size,
    daily,
    cohorts: cohortRows,
    callbacksBooked,
    callers: Array.from(byCaller.entries())
      .map(([id, v]) => ({ id, ...v }))
      .filter((x) => x.id !== "system"),
    outcomes,
    objections,
    lost,
    competitors,
    tolerance,
    scripts: Array.from(scripts.values()).sort((a, b) => b.calls - a.calls),
    slaMedian: sla.length ? Math.round(sla[Math.floor(sla.length / 2)] ?? 0) : null,
    slaWithin60: sla.length ? sla.filter((m) => m <= 60).length : 0,
    slaCount: sla.length,
    byPlan,
    byCoupon,
    changes,
    sources,
    years,
    platforms,
    signups: signups.length,
  };
}
export type ReportSummary = ReturnType<typeof computeReport>;
