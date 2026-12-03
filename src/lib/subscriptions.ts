import { supabase } from "@/integrations/supabase/client";
import { z } from "zod";

export const manualPaymentUpiId = "docraghavwadhwa-1@okicici";
export const DEFAULT_COUPON = "AIR-PG";
export function checkoutCoupon(value: string) { return value.trim().toUpperCase() || DEFAULT_COUPON; }
export const couponSchema = z.object({
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/),
  discount_type: z.enum(["percent", "fixed"]),
  percent: z.number().int().min(0).max(100),
  discount_amount_paise: z.number().int().min(0),
  enabled: z.boolean(),
}).superRefine((coupon, ctx) => {
  if (coupon.discount_type === "percent" && coupon.percent < 1) {
    ctx.addIssue({ code: "custom", path: ["percent"], message: "Percentage coupons need a discount from 1 to 100" });
  }
  if (coupon.discount_type === "fixed" && coupon.discount_amount_paise < 100) {
    ctx.addIssue({ code: "custom", path: ["discount_amount_paise"], message: "Fixed coupons must be at least ₹1" });
  }
});
export const allocationSchema = z.object({ months: z.number().int().min(1).max(36), start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) });
export type PlanMonths = 12 | 24 | 36;
export const planMonths = (m: unknown): PlanMonths => (m === 24 || m === 36 ? m : 12);
export function planPrice(plan: { price_year: number; price_two_year: number } & Record<string, unknown>, months: PlanMonths) { return months === 12 ? plan.price_year : months === 24 ? plan.price_two_year : Number(plan["price_three_year"] ?? 0); }
export function planOriginalPrice(plan: { price_year: number; price_two_year: number; original_price_year: number | null; original_price_two_year: number | null } & Record<string, unknown>, months: PlanMonths) { const o = months === 12 ? plan.original_price_year : months === 24 ? plan.original_price_two_year : (plan["original_price_three_year"] as number | null | undefined); return o ?? planPrice(plan, months); }
export const planName = (id: string) => ({ base: "Elixir Base", reagent: "Elixir Reagent", catalyst: "Elixir Catalyst", panacea: "Elixir Panacea" } as Record<string, string>)[id] ?? "Elixir Pro";
export function freeQuestionCount(total: number) { return Math.floor(total * 0.1); }
export function discountedPrice(paise: number, percent: number) { return Math.round(paise * (100 - percent) / 100); }
export function allocationEnd(start: string, months: number) {
  const date = new Date(`${start}T00:00:00Z`);
  const day = date.getUTCDate(); date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth() + months);
  const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, last)); return date.toISOString().slice(0, 10);
}
export function subscriptionActive(s: { starts_at: string; ends_at: string; revoked: boolean }, now = Date.now()) { return !s.revoked && Date.parse(s.starts_at) <= now && Date.parse(s.ends_at) > now; }
export const money = (paise: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(paise / 100);
export const dateLabel = (date: string) => new Date(date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
export async function fetchPlans() { const { data, error } = await supabase.from("subscription_plans").select("*").order("price_year"); if (error) throw error; return data ?? []; }
export async function fetchPlanSubjects() { const { data, error } = await supabase.from("plan_subjects").select("*"); if (error) throw error; return data ?? []; }
/** Subjects the user has no active subscription for; their paid questions stay locked (10% of each subject stays free). */
export function lockedSubjects(subscriptions: { plan_id: string; starts_at: string; ends_at: string; revoked: boolean; is_trial?: boolean }[], planSubjects: { plan_id: string; subject: string }[], subjects: string[], now = Date.now()) {
  if (subscriptions.some(s => s.is_trial && subscriptionActive(s, now))) return new Set<string>();
  const covered = new Set(planSubjects.filter(ps => subscriptions.some(s => s.plan_id === ps.plan_id && subscriptionActive(s, now))).map(ps => ps.subject));
  return new Set(subjects.filter(s => !covered.has(s)));
}
export async function fetchAccess() {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return { admin: false, subscriptions: [], offlineSubjects: [] as string[] };
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    const { offlineAccessibleSubjects } = await import("./offline-data");
    return { admin: false, subscriptions: [], offlineSubjects: await offlineAccessibleSubjects() };
  }
  const [roles, subs] = await Promise.all([supabase.from("user_roles").select("role").eq("user_id", session.user.id), supabase.from("subscriptions").select("*").eq("user_id", session.user.id).order("ends_at", { ascending: false })]);
  if (roles.error) throw roles.error; if (subs.error) throw subs.error;
  return { admin: roles.data.some(r => r.role === "admin"), subscriptions: subs.data, offlineSubjects: [] as string[] };
}
export async function fetchPayments() { const { data, error } = await supabase.from("payment_requests").select("*").order("created_at", { ascending: false }).limit(100); if (error) throw error; return data ?? []; }
export async function quotePlan(plan: string, months: number, coupon: string) { const { data, error } = await supabase.rpc("quote_plan", { _plan: plan, _months: months, _coupon: coupon }); if (error) throw error; const quote = data?.[0]; if (!quote) throw new Error("Quote unavailable"); return quote; }
export async function submitPayment(plan: string, months: number, coupon: string, reference: string) { const { error } = await supabase.rpc("submit_payment_request", { _plan: plan, _months: months, _coupon: coupon, _reference: reference }); if (error) throw error; }
export async function fetchStudents(search = "", offset = 0) { const { data, error } = await supabase.rpc("admin_students", { _search: search, _offset: offset }); if (error) throw error; return data ?? []; }
export async function approveAccess(user: string, plan: string, months: number, start: string, request?: string) { allocationSchema.parse({ months, start }); const { error } = await supabase.rpc("approve_subscription", { _user: user, _plan: plan, _months: months, _start: start, ... (request ? { _request: request } : {}) }); if (error) throw error; }
export async function fetchCoupons() { const { data, error } = await supabase.from("discount_coupons").select("*").order("created_at", { ascending: false }); if (error) throw error; return data ?? []; }
/** True when the database hasn't received the fixed-amount coupon columns/functions yet. */
export function isMissingFixedCouponSchema(error: { code?: string; message?: string } | null | undefined) {
  if (!error) return false;
  return ["PGRST204", "PGRST202", "42703"].includes(error.code ?? "") || /discount_type|discount_amount_paise/i.test(error.message ?? "");
}
export async function saveCoupon(input: z.input<typeof couponSchema>) {
  const coupon = couponSchema.parse(input);
  const { error } = await supabase.from("discount_coupons").upsert(coupon);
  if (!error) return;
  if (!isMissingFixedCouponSchema(error)) throw error;
  // Older database: percentage coupons still save; fixed ₹ coupons need the fixed-coupon migration.
  if (coupon.discount_type === "fixed") throw new Error("Fixed ₹ coupons need the latest database update. Please save this as a percentage coupon for now.");
  const legacy = await supabase.from("discount_coupons").upsert({ code: coupon.code, percent: coupon.percent, enabled: coupon.enabled } as never);
  if (legacy.error) throw legacy.error;
}