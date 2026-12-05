import { describe, expect, it } from "vitest";
import type { Lead } from "./types";
import {
  computePriority,
  queueFor,
  normalisePhone,
  recommendedPlan,
  scriptFor,
  trialState,
} from "./scoring";
import { planOutcome, istParts, clampToCallingHours, nextAttemptTime } from "./outcomes";
import { fillTemplate, templateVars, paymentLink } from "./templates";
import { guardrailBreaches, vanWestendorp, bundleSaving } from "./pricing";
import { mergeConfig, DEFAULT_CONFIG } from "./config";
import { buildLibrary } from "./scripts";
import { paymentMismatch } from "./export";

const NOW = Date.parse("2026-12-05T06:30:00Z"); // 12:00 IST
const iso = (h: number) => new Date(NOW + h * 3600_000).toISOString();
function lead(over: Partial<Lead> = {}): Lead {
  return {
    id: "u1",
    email: "a@b.c",
    full_name: "Saanika Kr",
    phone: "+91 98765 43210",
    college: "BGS",
    college_state: "Karnataka",
    study_year: "MBBS - Fourth year",
    target_exam: null,
    admission_year: 2022,
    city: null,
    created_at: iso(-24 * 20),
    last_sign_in_at: null,
    lead: null,
    trial: null,
    trial_request: null,
    paid: {
      active: false,
      granted: false,
      active_plan: null,
      active_ends_at: null,
      ever_paid: false,
      first_paid_at: null,
      last_ends_at: null,
    },
    usage: {
      total: 0,
      correct: 0,
      last7: 0,
      in_trial: 0,
      in_trial_correct: 0,
      first5: 0,
      last_attempt_at: null,
      last_seen_at: null,
      days14: 0,
      best_subject: null,
      weak_subject: null,
      weak_pct: null,
    },
    journey: {
      plan_days7: 0,
      plan_views: 0,
      plan_days: 0,
      coupon_at: null,
      checkout_at: null,
      failed_at: null,
      last_at: null,
      latest_stage: null,
      last_plan: null,
      last_months: null,
      platform: null,
    },
    payments: {
      attempts: 0,
      last_status: null,
      last_at: null,
      last_unpaid_at: null,
      verified_at: null,
      last_plan: null,
      last_coupon: null,
    },
    contact: {
      last_contact_at: null,
      last_contact_channel: null,
      last_call_at: null,
      last_call_outcome: null,
      calls30: 0,
      calls: 0,
      connected: 0,
      declined: 0,
      unanswered_streak: 0,
      asked_price: false,
      last_intent: null,
      last_objections: [],
      last_note: null,
    },
    tasks: { open: 0, overdue: 0, next: null },
    college_paying: 0,
    ...over,
  };
}
const leadRow = (over: Record<string, unknown>) =>
  ({
    user_id: "u1",
    owner_id: null,
    board_bucket: "new",
    tags: [],
    is_internal: false,
    do_not_contact: false,
    phone_invalid: false,
    extensions_used: 0,
    ...over,
  }) as unknown as Lead["lead"];

describe("priority", () => {
  it("makes a checkout in the last 24h P0 with a 60 minute SLA", () => {
    const p = computePriority(
      lead({ journey: { ...lead().journey, checkout_at: iso(-3), last_plan: "panacea" } }),
      DEFAULT_CONFIG,
      NOW,
    );
    expect(p.tier).toBe("P0");
    expect(p.slaMinutes).toBe(60);
    expect(p.reasons[0]?.rule).toContain("P0");
  });
  it("does not chase a checkout that was already paid", () => {
    const p = computePriority(
      lead({
        journey: { ...lead().journey, checkout_at: iso(-3) },
        payments: { ...lead().payments, verified_at: iso(-2) },
      }),
      DEFAULT_CONFIG,
      NOW,
    );
    expect(p.hardRule).toBeNull();
  });
  it("holds internal, Do Not Contact and paying students", () => {
    expect(
      computePriority(lead({ lead: leadRow({ is_internal: true }) }), DEFAULT_CONFIG, NOW).tier,
    ).toBe("Hold");
    expect(
      computePriority(lead({ lead: leadRow({ do_not_contact: true }) }), DEFAULT_CONFIG, NOW).tier,
    ).toBe("Hold");
    expect(
      computePriority(
        lead({
          paid: { ...lead().paid, active: true, ever_paid: true, active_ends_at: iso(24 * 200) },
        }),
        DEFAULT_CONFIG,
        NOW,
      ).tier,
    ).toBe("Hold");
  });
  it("brings a renewal into the renewal queue within 60 days", () => {
    const l = lead({
      paid: { ...lead().paid, active: true, ever_paid: true, active_ends_at: iso(24 * 20) },
    });
    const p = computePriority(l, DEFAULT_CONFIG, NOW);
    expect(p.tier).toBe("P1");
    expect(queueFor(l, p, NOW)).toBe("renewal");
  });
  it("puts a trial ending in 30 hours in Expiring ≤ 48h with the expiry script", () => {
    const l = lead({
      trial: { starts_at: iso(-24 * 13), ends_at: iso(30), plan_id: "panacea" },
      usage: { ...lead().usage, in_trial: 40, total: 40 },
    });
    const p = computePriority(l, DEFAULT_CONFIG, NOW);
    expect(p.tier).toBe("P0");
    expect(queueFor(l, p, NOW)).toBe("expiring48");
    expect(scriptFor(l, p, "expiring48", NOW)).toBe("expiry");
  });
  it("flags activation risk after 5 days with almost no questions", () => {
    const l = lead({
      trial: { starts_at: iso(-24 * 6), ends_at: iso(24 * 8), plan_id: "panacea" },
      usage: { ...lead().usage, in_trial: 2, total: 2 },
      contact: { ...lead().contact, calls: 1 },
    });
    const p = computePriority(l, DEFAULT_CONFIG, NOW);
    expect(p.flags.activationRisk).toBe(true);
    expect(queueFor(l, p, NOW)).toBe("activation");
  });
  it("scores points and caps at 100", () => {
    const l = lead({
      journey: {
        ...lead().journey,
        checkout_at: iso(-24 * 3),
        coupon_at: iso(-24 * 3),
        plan_days: 5,
      },
      usage: { ...lead().usage, total: 80, last_seen_at: iso(-5) },
      target_exam: "NEET PG",
      college_paying: 4,
    });
    const p = computePriority(l, DEFAULT_CONFIG, NOW);
    expect(p.score).toBe(100);
    expect(p.tier).toBe("P0");
  });
  it("penalises no phone and cooldown", () => {
    const p = computePriority(
      lead({ phone: "123", contact: { ...lead().contact, last_call_at: iso(-2) } }),
      DEFAULT_CONFIG,
      NOW,
    );
    expect(p.flags.needsPhone).toBe(true);
    expect(p.reasons.some((r) => r.points === -30)).toBe(true);
  });
  it("sends never-started directory students to their queue", () => {
    const l = lead();
    expect(queueFor(l, computePriority(l, DEFAULT_CONFIG, NOW), NOW)).toBe("directory");
  });
});

describe("helpers", () => {
  it("normalises Indian numbers", () => {
    expect(normalisePhone("098765 43210")).toBe("+919876543210");
    expect(normalisePhone("+91-98765-43210")).toBe("+919876543210");
    expect(normalisePhone("12345")).toBeNull();
  });
  it("recommends a plan per year", () => {
    expect(recommendedPlan("MBBS - First year")?.plan).toBe("reagent");
    expect(recommendedPlan("MBBS - Fourth year")?.plan).toBe("panacea");
    expect(recommendedPlan(null)).toBeNull();
  });
  it("counts trial days", () => {
    const t = trialState(
      lead({
        trial: { starts_at: iso(-24 * 9 - 1), ends_at: iso(24 * 5 - 1), plan_id: "panacea" },
      }),
      NOW,
    )!;
    expect(t.day).toBe(10);
    expect(t.length).toBe(14);
  });
  it("merges saved settings over defaults", () => {
    const c = mergeConfig({ scoring: { p0: 75 }, unknown: 1 });
    expect(c.scoring.p0).toBe(75);
    expect(c.scoring.weights.openedPayment7d).toBe(30);
  });
  it("lets a saved script version replace the default", () => {
    const lib = buildLibrary([
      {
        id: "1",
        key: "welcome",
        kind: "script",
        title: "New welcome",
        situation: "Welcome",
        channel: "call",
        status: "live",
        version: 2,
        body: { sections: [] },
        created_at: iso(0),
      },
    ]);
    expect(lib.scripts.find((s) => s.key === "welcome")?.version).toBe(2);
  });
});

describe("call outcomes (3-2-1 cadence)", () => {
  it("retries the same evening after a morning no-answer", () => {
    const plan = planOutcome({ disposition: "not_picked", lead: lead(), now: NOW });
    const due = istParts(Date.parse(plan.tasks[0]!.due_at));
    expect(due.h).toBe(19);
    expect(plan.lead_patch["board_bucket"]).toBe("not_picked");
  });
  it("switches to WhatsApp after three unanswered and pauses a week", () => {
    const plan = planOutcome({
      disposition: "not_picked",
      lead: lead({ contact: { ...lead().contact, unanswered_streak: 2, calls30: 2 } }),
      now: NOW,
    });
    expect(plan.tasks[0]!.template_key).toBe("missed_you");
    expect(Date.parse(plan.tasks[1]!.due_at) - NOW).toBeGreaterThanOrEqual(
      7 * 86400_000 - 3600_000,
    );
  });
  it("parks after six attempts in 30 days", () => {
    const plan = planOutcome({
      disposition: "busy",
      lead: lead({ contact: { ...lead().contact, calls30: 5 } }),
      now: NOW,
    });
    expect(plan.tasks).toHaveLength(0);
    expect(plan.lead_patch["parked_until"]).toBeTruthy();
  });
  it("requires a callback for needs-time and a reason for not interested", () => {
    expect(
      planOutcome({ disposition: "spoke_needs_time", lead: lead(), now: NOW }).needs.callback,
    ).toBe(true);
    expect(
      planOutcome({
        disposition: "spoke_not_interested",
        lead: lead(),
        now: NOW,
        lostReason: "Price",
      }).lead_patch["lost_reason"],
    ).toBe("Price");
  });
  it("keeps tasks inside calling hours", () => {
    const late = new Date(Date.parse("2026-12-05T17:00:00Z")); // 22:30 IST
    expect(istParts(clampToCallingHours(late).getTime()).h).toBe(9);
    const evening = Date.parse("2026-12-05T14:00:00Z"); // 19:30 IST
    expect(istParts(nextAttemptTime(evening).getTime()).h).toBe(10);
  });
});

describe("templates and pricing", () => {
  const plans = [
    {
      id: "reagent",
      name: "Elixir Reagent",
      price_year: 149900,
      price_two_year: 249900,
      price_three_year: 349900,
      enabled: true,
    },
    {
      id: "catalyst",
      name: "Elixir Catalyst",
      price_year: 249900,
      price_two_year: 419900,
      price_three_year: 599900,
      enabled: true,
    },
    {
      id: "panacea",
      name: "Elixir Panacea",
      price_year: 399900,
      price_two_year: 599900,
      price_three_year: 899900,
      enabled: true,
    },
  ];
  it("fills variables from the lead", () => {
    const vars = templateVars(
      lead({ trial: { starts_at: iso(-24 * 12), ends_at: iso(30), plan_id: "panacea" } }),
      { caller: "Riya", plans, now: NOW },
    );
    expect(
      fillTemplate("Hi {{first_name}}, {{caller}} here. {{plan_reco}} is ₹{{price}}", vars),
    ).toBe("Hi Saanika, Riya here. Panacea is ₹3,999");
    expect(fillTemplate("{{nope}}", vars)).toBe("{{nope}}");
  });
  it("builds a checkout link with an offer", () => {
    expect(paymentLink("panacea", 12, "TRIAL300")).toContain("coupon=TRIAL300");
  });
  it("blocks offers below the floor", () => {
    expect(
      guardrailBreaches(
        {
          discount_type: "target_price",
          discount_value: 149900,
          plan_ids: ["panacea"],
          months: [12],
        },
        plans,
      ),
    ).toHaveLength(1);
    expect(
      guardrailBreaches(
        { discount_type: "amount", discount_value: 30000, plan_ids: [], months: [12] },
        plans,
      ),
    ).toHaveLength(0);
  });
  it("computes the bundle saving", () => {
    expect(
      bundleSaving([plans[0]!, plans[1]!, { ...plans[2]!, price_year: 299900 }], 12)?.saving,
    ).toBe(99900);
    expect(bundleSaving(plans, 12)).toBeNull();
  });
  it("finds the Van Westendorp range", () => {
    const rows = Array.from({ length: 20 }, (_, i) => ({
      too_cheap: 800 + i * 20,
      bargain: 1800 + i * 30,
      expensive: 3000 + i * 40,
      too_expensive: 4200 + i * 50,
    }));
    const vw = vanWestendorp(rows)!;
    expect(vw.pmc).not.toBeNull();
    expect(vw.pme).not.toBeNull();
    expect(vw.pmc!).toBeLessThan(vw.pme!);
  });
  it("flags payments that don't add up", () => {
    const base = {
      status: "approved",
      verified_paid_at: iso(0),
      total_paise: 1499,
      list_paise: 149900,
      discount_amount_paise: 0,
      min_plan_paise: 149900,
      linked_subscriptions: 1,
      zero_value_twins: 1,
      is_internal: false,
    } as never;
    expect(paymentMismatch(base)).toEqual(
      expect.arrayContaining(["Below the cheapest plan", "Duplicate ₹0 subscription"]),
    );
  });
});
