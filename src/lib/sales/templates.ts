// Fill {{variables}} from the lead card and build one-tap Call / WhatsApp / payment links.
import type { Lead } from "./types";
import {
  accuracy,
  recommendedPlan,
  trialState,
  whatsappNumber,
  normalisePhone,
  yearShort,
} from "./scoring";
import { planName } from "./config";
import { SITE_URL } from "@/lib/seo";

export interface PlanPrice {
  id: string;
  name: string;
  price_year: number;
  price_two_year: number | null;
  price_three_year: number | null;
  enabled: boolean;
}

const rupees = (paise: number) => Math.round(paise / 100).toLocaleString("en-IN");

export function paymentLink(plan: string, months = 12, coupon?: string | null) {
  const q = new URLSearchParams({ plan, months: String(months) });
  if (coupon) q.set("coupon", coupon);
  return `${SITE_URL}/checkout?${q.toString()}`;
}

export function priceFor(plans: PlanPrice[], plan: string, months = 12) {
  const p = plans.find((x) => x.id === plan);
  if (!p) return null;
  return months === 24 ? p.price_two_year : months === 36 ? p.price_three_year : p.price_year;
}

export function templateVars(
  lead: Lead,
  opts: {
    caller: string;
    plans: PlanPrice[];
    plan?: string;
    months?: number;
    coupon?: string | null;
    referralCode?: string | null;
    rewardMonths?: number;
    now?: number;
  },
) {
  const now = opts.now ?? Date.now();
  const t = trialState(lead, now);
  const reco = recommendedPlan(lead.study_year);
  const planId =
    opts.plan ?? lead.journey.last_plan ?? lead.payments.last_plan ?? reco?.plan ?? "panacea";
  const months = opts.months ?? lead.journey.last_months ?? 12;
  const price = priceFor(opts.plans, planId, months);
  const recoPrice = priceFor(opts.plans, reco?.plan ?? planId, 12);
  const end = lead.paid.active_ends_at ?? lead.trial?.ends_at ?? null;
  const fmtDay = (iso: string | null) =>
    iso
      ? new Date(iso).toLocaleDateString("en-IN", {
          weekday: "long",
          day: "numeric",
          month: "short",
        })
      : "soon";
  const exam = lead.lead?.exam_target || lead.target_exam || "your exam";
  const examDate = lead.lead?.exam_date ? Date.parse(lead.lead.exam_date) : null;
  const subject =
    lead.usage.weak_subject ??
    lead.usage.best_subject ??
    (/(first|second|1st|2nd)/i.test(lead.study_year ?? "") ? "Anatomy" : "Medicine");
  const used = t ? lead.usage.in_trial : lead.usage.total;
  return {
    first_name: (lead.full_name ?? "").trim().split(/\s+/)[0] || "Doctor",
    caller: opts.caller,
    year: yearShort(lead.study_year),
    college: lead.college ?? "your college",
    exam,
    trial_day: t ? String(t.day) : "",
    trial_days: t ? String(t.length) : "14",
    days_left: t ? String(Math.max(0, t.daysLeft)) : "",
    day: fmtDay(
      lead.trial?.ends_at && t?.active
        ? lead.trial.ends_at
        : new Date(now + 2 * 86400_000).toISOString(),
    ),
    trial_started: t
      ? now - t.start < 36 * 3600_000
        ? "yesterday"
        : `on ${new Date(t.start).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}`
      : "recently",
    questions_done: String(used),
    accuracy: String(accuracy(lead) ?? 0),
    subject,
    best: lead.usage.best_subject ?? subject,
    weak_subject: lead.usage.weak_subject ?? subject,
    weak_pct: lead.usage.weak_pct != null ? String(lead.usage.weak_pct) : "—",
    plan: `${planName(planId)} (${months / 12} year${months > 12 ? "s" : ""})`,
    plan_reco: planName(reco?.plan ?? planId),
    price: price ? rupees(price) : recoPrice ? rupees(recoPrice) : "—",
    per_day: price
      ? String(Math.round(price / 100 / (months / 12) / 365))
      : recoPrice
        ? String(Math.round(recoPrice / 100 / 365))
        : "—",
    link: paymentLink(planId, months, opts.coupon),
    end_date: end
      ? new Date(end).toLocaleDateString("en-IN", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : "—",
    signup_date: new Date(lead.created_at).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
    }),
    months_left: examDate
      ? String(Math.max(1, Math.round((examDate - now) / (30.4 * 86400_000))))
      : "a few",
    referral_code: opts.referralCode ?? lead.lead?.referral_code ?? "—",
    reward: `${opts.rewardMonths ?? 1} month${(opts.rewardMonths ?? 1) > 1 ? "s" : ""}`,
    validity: `${months / 12} year${months > 12 ? "s" : ""}`,
    coverage:
      planId === "panacea"
        ? "the whole MBBS question bank"
        : planId === "catalyst"
          ? "clinical subjects + PSM and FMT"
          : "preclinical + paraclinical subjects",
    days: t ? String(Math.max(1, Math.min(t.length, t.day))) : "a few",
  } as Record<string, string>;
}

export function fillTemplate(text: string, vars: Record<string, string>) {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k: string) =>
    vars[k] !== undefined && vars[k] !== "" ? vars[k] : `{{${k}}}`,
  );
}
export const missingVars = (text: string) =>
  Array.from(text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)).map((m) => m[1]);

export function telLink(lead: Lead) {
  const n = normalisePhone(lead.phone);
  return n ? `tel:${n}` : null;
}
export function whatsappLink(lead: Lead, text: string) {
  const n = whatsappNumber(lead);
  return n ? `https://wa.me/${n.replace("+", "")}?text=${encodeURIComponent(text)}` : null;
}
export function smsLink(lead: Lead, text: string) {
  const n = normalisePhone(lead.phone);
  return n ? `sms:${n}?body=${encodeURIComponent(text)}` : null;
}
export function mailLink(lead: Lead, subject: string, body: string) {
  return `mailto:${lead.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Add-to-calendar link for a callback (works with any Google account, no connection needed). */
export function googleCalendarLink(title: string, startIso: string, details: string, minutes = 15) {
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const s = new Date(startIso);
  const e = new Date(s.getTime() + minutes * 60_000);
  return `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(title)}&dates=${fmt(s)}/${fmt(e)}&details=${encodeURIComponent(details)}`;
}

/** An .ics file of every open callback, for any calendar app. */
export function callbacksIcs(
  items: { id: string; title: string; start: string; details: string }[],
) {
  const fmt = (d: Date) =>
    d
      .toISOString()
      .replace(/[-:]/g, "")
      .replace(/\.\d{3}/, "");
  const esc = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Elixir//Sales//EN",
    "CALSCALE:GREGORIAN",
  ];
  for (const i of items) {
    const s = new Date(i.start);
    lines.push(
      "BEGIN:VEVENT",
      `UID:${i.id}@elixir-sales`,
      `DTSTAMP:${fmt(new Date())}`,
      `DTSTART:${fmt(s)}`,
      `DTEND:${fmt(new Date(s.getTime() + 15 * 60_000))}`,
      `SUMMARY:${esc(i.title)}`,
      `DESCRIPTION:${esc(i.details)}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT10M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(i.title)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}
