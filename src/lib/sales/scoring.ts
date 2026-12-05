// Hybrid priority: hard rules decide P0 and exclusions, a transparent points score ranks the rest.
// Every point added or removed is returned as a reason so the "Why this priority" panel can show it.
import type { Lead, Tier } from "./types";
import type { SalesConfig, QueueKey } from "./config";
import { DEFAULT_CONFIG } from "./config";

const HOUR = 3600_000;
const DAY = 24 * HOUR;

export interface Reason {
  label: string;
  points?: number;
  rule?: string;
}
export interface Priority {
  tier: Tier;
  score: number;
  reasons: Reason[];
  hold: string | null;
  hardRule: string | null;
  slaMinutes: number | null;
  flags: {
    activationRisk: boolean;
    parked: boolean;
    snoozed: boolean;
    needsPhone: boolean;
    renewal: boolean;
  };
}

export function normalisePhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^\d]/g, "");
  const ten =
    digits.length === 12 && digits.startsWith("91")
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith("0")
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : null;
}
export const phoneValid = (lead: Lead) =>
  !lead.lead?.phone_invalid && normalisePhone(lead.phone) !== null;
export const whatsappNumber = (lead: Lead) =>
  normalisePhone(lead.lead?.whatsapp) ?? normalisePhone(lead.phone);

export function isFinalYearOrIntern(year: string | null | undefined) {
  return !!year && /(fourth|4th|final|intern|housemanship|post mbbs)/i.test(year);
}
export function yearShort(year: string | null | undefined) {
  if (!year) return "Year unknown";
  const m = year.match(/(First|Second|Third|Fourth)/i);
  if (m)
    return `${{ first: "1st", second: "2nd", third: "3rd", fourth: "4th" }[(m[1] ?? "").toLowerCase() as "first"]} year`;
  if (/intern|housemanship/i.test(year)) return "Intern";
  if (/post/i.test(year)) return "Post MBBS";
  return year;
}

/** Plan-fit rules from Part 9: recommend one plan per year. */
export function recommendedPlan(
  year: string | null | undefined,
): { plan: string; alt?: string; note: string } | null {
  if (!year) return null;
  if (/first|1st/i.test(year))
    return {
      plan: "reagent",
      alt: "panacea",
      note: "Needs preclinical now; Panacea 3 years covers the whole degree",
    };
  if (/second|2nd/i.test(year)) return { plan: "reagent", note: "Paraclinical is the heavy load" };
  if (/third|3rd/i.test(year))
    return { plan: "panacea", alt: "reagent", note: "Needs paraclinical now and clinical next" };
  if (/fourth|4th|final/i.test(year))
    return { plan: "panacea", alt: "catalyst", note: "NEET PG-bound; the whole bank appears" };
  if (/intern|housemanship|post/i.test(year))
    return { plan: "panacea", note: "Whole bank; Exam Sprint if the exam is ≤ 6 months away" };
  return null;
}

export function trialState(lead: Lead, now = Date.now()) {
  if (!lead.trial) return null;
  const start = Date.parse(lead.trial.starts_at);
  const end = Date.parse(lead.trial.ends_at);
  const length = Math.max(1, Math.round((end - start) / DAY));
  const day = Math.min(length, Math.max(1, Math.floor((now - start) / DAY) + 1));
  const hoursLeft = (end - now) / HOUR;
  const daysLeft = Math.ceil(hoursLeft / 24);
  return { start, end, length, day, hoursLeft, daysLeft, active: end > now, expired: end <= now };
}

export function activationStatus(lead: Lead): "Not started" | "Started" | "Active" | "Heavy" {
  const n = lead.trial ? lead.usage.in_trial : lead.usage.total;
  if (n === 0) return "Not started";
  if (n < 10) return "Started";
  if (n < 50) return "Active";
  return "Heavy";
}

export function accuracy(lead: Lead) {
  const total = lead.trial ? lead.usage.in_trial : lead.usage.total;
  const correct = lead.trial ? lead.usage.in_trial_correct : lead.usage.correct;
  return total ? Math.round((correct / total) * 100) : null;
}

export function isPaying(lead: Lead) {
  return lead.paid.active;
}

export function renewalDaysLeft(lead: Lead, now = Date.now()) {
  if (!lead.paid.active || !lead.paid.active_ends_at) return null;
  return Math.ceil((Date.parse(lead.paid.active_ends_at) - now) / DAY);
}

/** Attempts in the last 30 days, shown as "Attempt 2 of 6". */
export function attemptLabel(lead: Lead, cfg: SalesConfig = DEFAULT_CONFIG) {
  return `Attempt ${Math.min(lead.contact.calls30 + 1, cfg.cadence.maxAttempts30d)} of ${cfg.cadence.maxAttempts30d}`;
}

export function computePriority(
  lead: Lead,
  cfg: SalesConfig = DEFAULT_CONFIG,
  now = Date.now(),
): Priority {
  const w = cfg.scoring.weights;
  const l = lead.lead;
  const reasons: Reason[] = [];
  const trial = trialState(lead, now);
  const validPhone = phoneValid(lead);
  const renewalLeft = renewalDaysLeft(lead, now);
  const flags = {
    activationRisk:
      !!trial &&
      trial.active &&
      now - trial.start >= 5 * DAY &&
      lead.usage.in_trial < cfg.trial.activationThreshold,
    parked: !!l?.parked_until && Date.parse(l.parked_until) > now,
    snoozed: !!l?.snoozed_until && Date.parse(l.snoozed_until) > now,
    needsPhone: !validPhone,
    renewal: renewalLeft !== null && renewalLeft <= 60,
  };

  // ---- exclusions
  const holdWith = (hold: string): Priority => ({
    tier: "Hold",
    score: 0,
    reasons: [{ label: hold, rule: "Excluded" }],
    hold,
    hardRule: null,
    slaMinutes: null,
    flags,
  });
  if (l?.is_internal) return holdWith("Internal or test account");
  if (l?.merged_into) return holdWith("Duplicate of another student");
  if (l?.do_not_contact) return holdWith("Do Not Contact");
  if (l?.consent_call === false && l?.consent_whatsapp === false)
    return holdWith("Consent withdrawn");
  if (lead.paid.active && !flags.renewal)
    return holdWith("Active paying subscriber (renewal later)");
  if (flags.parked)
    return holdWith(
      `Parked: unreachable until ${new Date(l!.parked_until!).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`,
    );
  if (flags.snoozed)
    return holdWith(
      `Snoozed until ${new Date(l!.snoozed_until!).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}${l?.snooze_reason ? ` · ${l.snooze_reason}` : ""}`,
    );

  // ---- hard rules
  let hardRule: string | null = null;
  let floor: Tier | null = null;
  let sla: number | null = null;
  const paidAfter = (iso: string | null) =>
    !!iso &&
    !!lead.payments.verified_at &&
    Date.parse(lead.payments.verified_at) >= Date.parse(iso) - 5 * 60_000;
  const notPaid = !lead.paid.active;
  if (
    notPaid &&
    lead.journey.checkout_at &&
    now - Date.parse(lead.journey.checkout_at) <= 24 * HOUR &&
    !paidAfter(lead.journey.checkout_at)
  ) {
    hardRule = "Opened payment or checkout in the last 24h and not paid";
    floor = "P0";
    sla = 60;
  }
  const lastFail =
    [
      lead.journey.failed_at,
      lead.payments.last_status === "rejected" ? lead.payments.last_at : null,
    ]
      .filter(Boolean)
      .sort()
      .pop() ?? null;
  if (
    !hardRule &&
    notPaid &&
    lastFail &&
    now - Date.parse(lastFail) <= 72 * HOUR &&
    !paidAfter(lastFail)
  ) {
    hardRule = "Payment failed or rejected in the last 72h";
    floor = "P0";
    sla = 60;
  }
  if (!hardRule && notPaid && trial && trial.active && trial.hoursLeft <= 48) {
    hardRule = "Trial ends in 48 hours or less and not paid";
    floor = "P0";
    sla = Math.max(0, Math.round(trial.hoursLeft * 60));
  }
  const next = lead.tasks.next;
  if (
    !hardRule &&
    next &&
    next.channel === "call" &&
    ["callback", "update"].includes(next.kind) &&
    Date.parse(next.due_at) <= now + 15 * 60_000
  ) {
    hardRule = "Student asked for a callback at this time";
    floor = "P0";
    sla = 15;
  }
  if (!hardRule && renewalLeft !== null && renewalLeft <= 7) {
    hardRule = "Subscription ends within 7 days";
    floor = "P0";
    sla = 24 * 60;
  }
  if (!floor && notPaid && trial && trial.active && trial.hoursLeft > 48 && trial.daysLeft <= 5) {
    floor = "P1";
    reasons.push({ label: "Trial ends in 3–5 days", rule: "Minimum P1" });
    sla = 24 * 60;
  }
  if (!floor && trial && now - trial.start <= DAY) {
    floor = "P1";
    reasons.push({
      label: "New trial approved in the last 24h (welcome call)",
      rule: "Minimum P1",
    });
    sla = 24 * 60;
  }
  if (!floor && renewalLeft !== null && renewalLeft <= 30) {
    floor = "P1";
    reasons.push({ label: "Renewal due within 30 days", rule: "Minimum P1" });
  }
  if (hardRule) reasons.unshift({ label: hardRule, rule: "Hard rule → P0" });

  // ---- points
  let score = 0;
  const add = (cond: boolean, points: number, label: string) => {
    if (cond && points) {
      score += points;
      reasons.push({ label, points });
    }
  };
  add(
    !!lead.journey.checkout_at && now - Date.parse(lead.journey.checkout_at) <= 7 * DAY,
    w.openedPayment7d,
    "Opened payment screen in the last 7 days",
  );
  add(
    !!lead.journey.coupon_at || !!lead.journey.last_plan,
    w.choseOrCoupon,
    "Chose a plan or reached the coupon screen",
  );
  const viewDays = Math.min(lead.journey.plan_days, w.planViewDaysCap);
  add(
    viewDays > 0,
    viewDays * w.planViewDay,
    `Viewed plans on ${viewDays} day${viewDays === 1 ? "" : "s"}`,
  );
  add(lead.contact.asked_price, w.askedPrice, "Asked a price or plan question on a call");
  add(
    l?.board_bucket === "interested" ||
      (lead.contact.last_intent ?? 0) >= 4 ||
      (l?.intent ?? 0) >= 4,
    w.interestedOrIntent45,
    "Interested, or intent 4–5 on the last call",
  );
  const used = trial ? lead.usage.in_trial : lead.usage.total;
  add(used >= 50, w.attempts50, `Attempted ${used} questions`);
  add(used >= 10 && used < 50, w.attempts10, `Attempted ${used} questions`);
  add(
    !!lead.usage.last_seen_at && now - Date.parse(lead.usage.last_seen_at) <= 3 * DAY,
    w.active3d,
    "Active in the last 3 days",
  );
  if (flags.activationRisk)
    reasons.push({ label: `Activation risk: ${used} questions after 5+ days of trial`, points: 0 });
  add(
    !!trial && notPaid && trial.active && trial.hoursLeft <= 48,
    w.trialEnds48h,
    "Trial ends in ≤ 48h",
  );
  add(
    !!trial && notPaid && trial.active && trial.hoursLeft > 48 && trial.daysLeft <= 5,
    w.trialEnds3to5d,
    "Trial ends in 3–5 days",
  );
  add(
    !!l?.exam_date && Date.parse(l.exam_date) - now <= 183 * DAY && Date.parse(l.exam_date) > now,
    w.examWithin6m,
    "Exam within 6 months",
  );
  add(isFinalYearOrIntern(lead.study_year), w.finalYearOrIntern, "Final year or intern");
  add(
    !!(lead.target_exam || l?.exam_target),
    w.examTarget,
    `Exam target: ${lead.target_exam || l?.exam_target}`,
  );
  add(
    lead.college_paying >= 3,
    w.collegePaying3,
    `${lead.college_paying} paying students at their college`,
  );
  add(!!recommendedPlan(lead.study_year), w.yearPlanFit, "A plan fits their year");
  add(validPhone, w.validPhone, "Valid phone number");
  add(!validPhone, w.noPhone, "No valid phone");
  add(
    !!lead.contact.last_call_at && now - Date.parse(lead.contact.last_call_at) < DAY,
    w.calledLast24h,
    "Called in the past 24h (cooldown)",
  );
  const streak = lead.contact.unanswered_streak;
  add(streak >= 2, w.unansweredEach * (streak - 1), `${streak} unanswered attempts in a row`);
  add(
    l?.lost_reason === "Bought elsewhere" &&
      !!l.bucket_changed_at &&
      now - Date.parse(l.bucket_changed_at) < 90 * DAY,
    w.boughtElsewhere,
    "Lost: bought elsewhere (re-opens after 90 days)",
  );
  add(lead.contact.declined >= 2, w.declinedTwice, "Declined twice");
  score = Math.max(0, Math.min(100, score));

  let tier: Tier =
    score >= cfg.scoring.p0
      ? "P0"
      : score >= cfg.scoring.p1
        ? "P1"
        : score >= cfg.scoring.p2
          ? "P2"
          : "P3";
  const rank: Record<Tier, number> = { P0: 0, P1: 1, P2: 2, P3: 3, Hold: 4 };
  if (floor && rank[floor] < rank[tier]) tier = floor;
  if (!hardRule && tier === "P0" && score >= cfg.scoring.p0)
    reasons.unshift({ label: `Score ${score} ≥ ${cfg.scoring.p0}`, rule: "P0 by score" });
  if (tier === "P0" && sla === null) sla = 60;
  if (tier === "P1" && sla === null) sla = 24 * 60;
  if (tier === "P2" && sla === null) sla = 3 * 24 * 60;
  return { tier, score, reasons, hold: null, hardRule, slaMinutes: sla, flags };
}

export const TIER_LABEL: Record<Tier, string> = {
  P0: "P0 Hot",
  P1: "P1 Today",
  P2: "P2 This week",
  P3: "P3 Nurture",
  Hold: "Hold",
};
export const TIER_ORDER: Record<Tier, number> = { P0: 0, P1: 1, P2: 2, P3: 3, Hold: 4 };

/** One lead sits in the single most urgent queue it qualifies for. */
export function queueFor(lead: Lead, p: Priority, now = Date.now()): QueueKey | null {
  const l = lead.lead;
  if (l?.is_internal || l?.merged_into || l?.do_not_contact) return null;
  if (p.flags.needsPhone && !lead.paid.active) return "needs_phone";
  if (p.flags.snoozed) return "snoozed";
  if (p.flags.parked) return null;
  if (p.flags.renewal) return "renewal";
  if (lead.paid.active) return null;
  if (p.hardRule?.startsWith("Opened payment") || p.hardRule?.startsWith("Payment failed"))
    return "recovery";
  const t = trialState(lead, now);
  if (t?.active && t.hoursLeft <= 48) return "expiring48";
  const next = lead.tasks.next;
  const due = next && Date.parse(next.due_at) <= now + 15 * 60_000;
  if (due && next!.channel === "call" && next!.kind === "callback") return "callbacks";
  if (t?.active && t.daysLeft <= 5) return "expiring3to5";
  if (t?.active && lead.contact.calls === 0 && now - t.start <= 3 * DAY) return "welcome";
  if (p.flags.activationRisk) return "activation";
  if (
    due &&
    next!.channel === "call" &&
    ["call", "follow_up"].includes(next!.kind) &&
    ["not_picked", "busy", "switched_off"].includes(lead.contact.last_call_outcome ?? "")
  )
    return "retry";
  if (due && next!.channel === "call" && next!.kind === "update") return "updates";
  if (due && next!.channel === "call")
    return next!.kind === "welcome"
      ? "welcome"
      : next!.kind === "activation"
        ? "activation"
        : next!.kind === "expiry"
          ? "expiring48"
          : next!.kind === "recovery"
            ? "recovery"
            : next!.kind === "renewal"
              ? "renewal"
              : "retry";
  if (!lead.trial && !lead.paid.ever_paid && !lead.trial_request && lead.contact.calls === 0)
    return "directory";
  return null;
}

/** Which script fits the lead's situation; the caller can switch. */
export function scriptFor(
  lead: Lead,
  p: Priority,
  queue: QueueKey | null,
  now = Date.now(),
): string {
  if (queue === "recovery") return "recovery";
  if (queue === "renewal") return "renewal";
  if (
    lead.lead?.decision_maker === "parents" &&
    lead.contact.last_call_outcome === "parent_answered"
  )
    return "parent";
  const t = trialState(lead, now);
  if (t?.active && t.hoursLeft <= 48) return "expiry";
  if (p.flags.activationRisk) return "activation";
  if (t?.active && now - t.start <= 2 * DAY) return "welcome";
  if (isFinalYearOrIntern(lead.study_year) && (t?.active || lead.journey.plan_views > 0))
    return "final_year";
  if (t) return "expiry";
  return "directory";
}

export function sortLeads(
  a: { lead: Lead; p: Priority },
  b: { lead: Lead; p: Priority },
  now = Date.now(),
) {
  const t = TIER_ORDER[a.p.tier] - TIER_ORDER[b.p.tier];
  if (t) return t;
  if (b.p.score !== a.p.score) return b.p.score - a.p.score;
  const da = trialState(a.lead, now)?.hoursLeft ?? Infinity;
  const db = trialState(b.lead, now)?.hoursLeft ?? Infinity;
  return da - db;
}
