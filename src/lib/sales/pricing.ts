// Price card, guardrail and price research (Part 9 of the playbook).
import type { SalesConfig } from "./config";
import { DEFAULT_CONFIG } from "./config";
import type { PlanPrice } from "./templates";

/** The playbook's recommended card (v1, a hypothesis). Applied only when an admin presses Apply. */
export const RECOMMENDED_CARD: Record<string, Record<12 | 24 | 36, number>> = {
  reagent: { 12: 149900, 24: 249900, 36: 349900 },
  catalyst: { 12: 249900, 24: 419900, 36: 549900 },
  panacea: { 12: 299900, 24: 499900, 36: 649900 },
};

export const priceOf = (p: PlanPrice | undefined, months: number) =>
  !p ? null : months === 24 ? p.price_two_year : months === 36 ? p.price_three_year : p.price_year;

/** Panacea vs Reagent + Catalyst bought separately, for one duration. */
export function bundleSaving(plans: PlanPrice[], months: 12 | 24 | 36) {
  const get = (id: string) =>
    priceOf(
      plans.find((p) => p.id === id && p.enabled),
      months,
    );
  const pan = get("panacea"),
    rea = get("reagent"),
    cat = get("catalyst");
  if (!pan || !rea || !cat) return null;
  const saving = rea + cat - pan;
  return saving > 0 ? { saving, percent: Math.round((saving / (rea + cat)) * 100) } : null;
}

export interface OfferDraft {
  discount_type: string;
  discount_value: number;
  plan_ids: string[];
  months: number[];
}
/** Mirrors the database guardrail so the admin sees a breach before saving. */
export function guardrailBreaches(
  offer: OfferDraft,
  plans: PlanPrice[],
  cfg: SalesConfig = DEFAULT_CONFIG,
) {
  if (!["percent", "amount", "target_price"].includes(offer.discount_type)) return [];
  const out: { plan: string; months: number; list: number; final: number }[] = [];
  for (const p of plans.filter(
    (x) => x.enabled && (offer.plan_ids.length === 0 || offer.plan_ids.includes(x.id)),
  )) {
    for (const m of offer.months.length ? offer.months : [12, 24, 36]) {
      const list = priceOf(p, m);
      if (!list || list <= 0) continue;
      const final =
        offer.discount_type === "percent"
          ? Math.round((list * (100 - offer.discount_value)) / 100)
          : offer.discount_type === "amount"
            ? list - offer.discount_value
            : Math.min(offer.discount_value, list);
      if (
        final < Math.round((list * cfg.pricing.minPercentOfList) / 100) ||
        (p.id === "panacea" && m === 12 && final < cfg.pricing.panaceaFloorPaise)
      )
        out.push({ plan: p.name, months: m, list, final });
    }
  }
  return out;
}

export interface SurveyAnswer {
  too_cheap: number;
  bargain: number;
  expensive: number;
  too_expensive: number;
}
/** Van Westendorp price sensitivity: four cumulative curves and the acceptable range. */
export function vanWestendorp(rows: SurveyAnswer[]) {
  if (rows.length === 0) return null;
  const values = rows.flatMap((r) => [r.too_cheap, r.bargain, r.expensive, r.too_expensive]);
  const lo = Math.max(0, Math.floor(Math.min(...values) / 100) * 100);
  const hi = Math.ceil(Math.max(...values) / 100) * 100;
  const step = Math.max(50, Math.round((hi - lo) / 60 / 50) * 50 || 50);
  const n = rows.length;
  const points: {
    price: number;
    tooCheap: number;
    cheap: number;
    expensive: number;
    tooExpensive: number;
  }[] = [];
  for (let p = lo; p <= hi; p += step) {
    points.push({
      price: p,
      tooCheap: rows.filter((r) => r.too_cheap >= p).length / n,
      cheap: rows.filter((r) => r.bargain >= p).length / n,
      expensive: rows.filter((r) => r.expensive <= p).length / n,
      tooExpensive: rows.filter((r) => r.too_expensive <= p).length / n,
    });
  }
  const cross = (
    a: (x: (typeof points)[number]) => number,
    b: (x: (typeof points)[number]) => number,
  ) => {
    for (let i = 1; i < points.length; i++) {
      const p0 = points[i - 1]!,
        p1 = points[i]!;
      const d0 = a(p0) - b(p0);
      const d1 = a(p1) - b(p1);
      if (d0 === 0) return p0.price;
      if (Math.sign(d0) !== Math.sign(d1)) {
        const t = d0 / (d0 - d1);
        return Math.round(p0.price + t * (p1.price - p0.price));
      }
    }
    return null;
  };
  return {
    n,
    points,
    pmc: cross(
      (x) => x.tooCheap,
      (x) => 1 - x.cheap,
    ), // point of marginal cheapness
    pme: cross(
      (x) => x.tooExpensive,
      (x) => 1 - x.expensive,
    ), // point of marginal expensiveness
    opp: cross(
      (x) => x.tooCheap,
      (x) => x.tooExpensive,
    ), // optimal price point
    ipp: cross(
      (x) => x.cheap,
      (x) => x.expensive,
    ), // indifference price point
  };
}
