// Personal coupons: a sales offer locked to one student's account (audience "student").
// The database (quote_plan) enforces the lock, dates, plan, duration and single use at checkout.
import type { Offer } from "./types";

export type PersonalDiscount = "percent" | "amount";
export type PersonalStatus = "active" | "scheduled" | "used" | "expired" | "paused";

export const isPersonalFor = (o: Pick<Offer, "audience" | "audience_value">, userId: string) =>
  o.audience === "student" && o.audience_value === userId;

/** Offers a caller may put in this student's payment link: public ones plus their own personal coupons. */
export const usableBy = (o: Pick<Offer, "audience" | "audience_value">, userId: string) =>
  o.audience !== "student" || o.audience_value === userId;

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function randomSuffix(length = 4, rnd: () => number = Math.random) {
  let s = "";
  for (let i = 0; i < length; i++) s += ALPHABET[Math.floor(rnd() * ALPHABET.length)];
  return s;
}

/** e.g. RAGHAV20-K7QX (20% off) or RAGHAV500-K7QX (₹500 off). Always matches ^[A-Z0-9_-]{3,32}$. */
export function personalCode(
  name: string | null | undefined,
  type: PersonalDiscount,
  value: number,
  rnd: () => number = Math.random,
) {
  const words = (name ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^A-Z]/g, ""))
    .filter((w) => w && !["DR", "MR", "MS", "MRS", "PROF"].includes(w));
  const first = words[0]?.slice(0, 10) || "ELIXIR";
  const amount = type === "percent" ? value : Math.round(value / 100);
  return `${first}${amount > 0 ? amount : ""}-${randomSuffix(4, rnd)}`.slice(0, 32);
}

export function cleanCode(v: string) {
  return v
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
}

export const validCode = (v: string) => /^[A-Z0-9_-]{3,32}$/.test(v);

export function personalStatus(
  o: Pick<Offer, "enabled" | "starts_at" | "ends_at" | "one_per_student" | "purchases">,
  now = Date.now(),
): PersonalStatus {
  if (o.one_per_student && (o.purchases ?? 0) > 0) return "used";
  if (o.ends_at && Date.parse(o.ends_at) <= now) return "expired";
  if (!o.enabled) return "paused";
  if (o.starts_at && Date.parse(o.starts_at) > now) return "scheduled";
  return "active";
}

export const STATUS_LABEL: Record<PersonalStatus, string> = {
  active: "Active",
  scheduled: "Starts later",
  used: "Used",
  expired: "Expired",
  paused: "Paused",
};

export function discountLabel(o: Pick<Offer, "discount_type" | "discount_value">) {
  if (o.discount_type === "percent") return `${o.discount_value}% off`;
  const r = `₹${Math.round(o.discount_value / 100).toLocaleString("en-IN")}`;
  if (o.discount_type === "amount") return `${r} off`;
  if (o.discount_type === "target_price") return `Pay ${r}`;
  return `+${o.discount_value} months`;
}

/** End of the chosen day in India (23:59:59 IST) as an ISO timestamp. */
export function endOfDayIST(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return new Date(`${date}T23:59:59+05:30`).toISOString();
}

export function dateInDaysIST(days: number, now = Date.now()) {
  return new Date(now + 5.5 * 3600_000 + days * 86_400_000).toISOString().slice(0, 10);
}

export interface PersonalDraft {
  userId: string;
  studentName: string | null;
  code: string;
  type: PersonalDiscount;
  /** Percent (1–100) or paise. */
  value: number;
  planIds: string[];
  months: number[];
  validUntil: string | null;
  note: string;
  reason: string;
}

export function draftProblem(d: PersonalDraft): string | null {
  if (!validCode(d.code)) return "Use a 3–32 character code (letters, numbers, - or _).";
  if (d.type === "percent" && (d.value < 1 || d.value > 100))
    return "Enter a discount from 1 to 100%.";
  if (d.type === "amount" && d.value < 100) return "Enter a discount of at least ₹1.";
  if (d.validUntil && !endOfDayIST(d.validUntil)) return "Choose a valid end date.";
  if (d.validUntil && Date.parse(endOfDayIST(d.validUntil)!) <= Date.now())
    return "The end date has already passed.";
  return null;
}

/** Payload for sales_save_offer. */
export function personalPayload(d: PersonalDraft) {
  const first = (d.studentName ?? "").trim().split(/\s+/)[0];
  return {
    name: first ? `Special offer for ${first}` : "Your special offer",
    kind: "custom",
    code: d.code,
    plan_ids: d.planIds,
    months: d.months,
    discount_type: d.type,
    discount_value: d.value,
    audience: "student",
    audience_value: d.userId,
    starts_at: null,
    ends_at: d.validUntil ? endOfDayIST(d.validUntil) : null,
    seat_limit: 1,
    one_per_student: true,
    combinable: false,
    group_min: null,
    enabled: true,
    approved_reason: d.reason,
    notes: d.note.trim() || null,
  };
}

/** Same offer with only the on/off switch changed, for sales_save_offer (which rewrites every field). */
export function togglePayload(o: Offer, enabled: boolean) {
  return {
    id: o.id,
    name: o.name,
    kind: o.kind,
    code: o.code,
    plan_ids: o.plan_ids,
    months: o.months,
    discount_type: o.discount_type,
    discount_value: o.discount_value,
    audience: o.audience,
    audience_value: o.audience_value,
    starts_at: o.starts_at,
    ends_at: o.ends_at,
    seat_limit: o.seat_limit,
    one_per_student: o.one_per_student,
    combinable: o.combinable,
    group_min: o.group_min,
    enabled,
    approved_reason: o.approved_reason,
    notes: o.notes,
  };
}
