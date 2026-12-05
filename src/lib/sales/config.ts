// Defaults from the Elixir Sales Portal Playbook. Admins override any of these in Sales › Settings;
// the database reads the same keys (compliance hours, trial extension rules, pricing floor, cadences).

export interface ScoringWeights {
  openedPayment7d: number;
  choseOrCoupon: number;
  planViewDay: number;
  planViewDaysCap: number;
  askedPrice: number;
  interestedOrIntent45: number;
  attempts50: number;
  attempts10: number;
  active3d: number;
  trialEnds48h: number;
  trialEnds3to5d: number;
  examWithin6m: number;
  finalYearOrIntern: number;
  examTarget: number;
  collegePaying3: number;
  yearPlanFit: number;
  validPhone: number;
  noPhone: number;
  calledLast24h: number;
  unansweredEach: number;
  boughtElsewhere: number;
  declinedTwice: number;
}

export interface SalesConfig {
  scoring: { weights: ScoringWeights; p0: number; p1: number; p2: number };
  cadence: {
    maxAttempts30d: number;
    unansweredBeforeWhatsApp: number;
    pauseDaysAfterWhatsApp: number;
    parkDays: number;
    eveningStartHour: number;
    eveningEndHour: number;
    busyRetryHours: number;
    interestedFollowUpHours: number;
  };
  cadences: Record<string, { enabled: boolean }>;
  compliance: { callingStartHour: number; callingEndHour: number; requireConsent: boolean };
  trial: {
    lengthDays: number;
    activationThreshold: number;
    extensionMinDays: number;
    extensionMaxDays: number;
    maxExtensions: number;
  };
  pricing: {
    panaceaFloorPaise: number;
    minPercentOfList: number;
    socialProofMin: number;
    showYearRecommendation: boolean;
    showTrialCountdown: boolean;
    surveyEnabled: boolean;
  };
  alerts: { enabled: boolean; quietStartHour: number; quietEndHour: number };
  referral: { rewardMonths: number };
  board: { columns: string[] };
}

export const DEFAULT_CONFIG: SalesConfig = {
  scoring: {
    weights: {
      openedPayment7d: 30,
      choseOrCoupon: 25,
      planViewDay: 6,
      planViewDaysCap: 3,
      askedPrice: 15,
      interestedOrIntent45: 20,
      attempts50: 25,
      attempts10: 12,
      active3d: 10,
      trialEnds48h: 25,
      trialEnds3to5d: 15,
      examWithin6m: 10,
      finalYearOrIntern: 12,
      examTarget: 8,
      collegePaying3: 8,
      yearPlanFit: 5,
      validPhone: 5,
      noPhone: -30,
      calledLast24h: -25,
      unansweredEach: -10,
      boughtElsewhere: -40,
      declinedTwice: -30,
    },
    p0: 80,
    p1: 55,
    p2: 30,
  },
  cadence: {
    maxAttempts30d: 6,
    unansweredBeforeWhatsApp: 3,
    pauseDaysAfterWhatsApp: 7,
    parkDays: 14,
    eveningStartHour: 19,
    eveningEndHour: 21,
    busyRetryHours: 3,
    interestedFollowUpHours: 24,
  },
  cadences: {
    welcome: { enabled: true },
    activation: { enabled: true },
    expiry: { enabled: true },
    recovery: { enabled: true },
    winback: { enabled: true },
    post_purchase: { enabled: true },
    renewal: { enabled: true },
    nurture: { enabled: true },
  },
  compliance: { callingStartHour: 9, callingEndHour: 21, requireConsent: false },
  trial: {
    lengthDays: 14,
    activationThreshold: 6,
    extensionMinDays: 3,
    extensionMaxDays: 7,
    maxExtensions: 1,
  },
  pricing: {
    panaceaFloorPaise: 199900,
    minPercentOfList: 75,
    socialProofMin: 4,
    showYearRecommendation: true,
    showTrialCountdown: true,
    surveyEnabled: true,
  },
  alerts: { enabled: true, quietStartHour: 22, quietEndHour: 8 },
  referral: { rewardMonths: 1 },
  board: {
    columns: [
      "not_picked",
      "callback_today",
      "callback_scheduled",
      "interested",
      "needs_time",
      "offer_sent",
      "paid",
      "lost",
    ],
  },
};

/** Deep-merge saved settings over the defaults so new keys always have a value. */
export function mergeConfig(saved: unknown): SalesConfig {
  const merge = (base: unknown, over: unknown): unknown => {
    if (Array.isArray(base)) return Array.isArray(over) ? over : base;
    if (base && typeof base === "object") {
      const out: Record<string, unknown> = { ...(base as Record<string, unknown>) };
      if (over && typeof over === "object" && !Array.isArray(over)) {
        for (const [k, v] of Object.entries(over as Record<string, unknown>))
          out[k] = k in out ? merge(out[k], v) : v;
      }
      return out;
    }
    return typeof over === typeof base && over !== null ? over : base;
  };
  return merge(DEFAULT_CONFIG, saved) as SalesConfig;
}

export const WEIGHT_LABELS: Record<keyof ScoringWeights, { family: string; label: string }> = {
  openedPayment7d: { family: "Intent", label: "Opened payment screen (last 7 days)" },
  choseOrCoupon: { family: "Intent", label: "Chose a plan or reached the coupon screen" },
  planViewDay: { family: "Intent", label: "Viewed plans (each distinct day)" },
  planViewDaysCap: { family: "Intent", label: "Plan-view days counted (max)" },
  askedPrice: { family: "Intent", label: "Asked a price or plan question on a call" },
  interestedOrIntent45: { family: "Intent", label: "Said interested, or intent 4–5 on last call" },
  attempts50: { family: "Engagement", label: "Attempted 50+ questions in trial" },
  attempts10: { family: "Engagement", label: "Attempted 10–49 questions" },
  active3d: { family: "Engagement", label: "Active in the last 3 days" },
  trialEnds48h: { family: "Urgency", label: "Trial ends in ≤ 48h" },
  trialEnds3to5d: { family: "Urgency", label: "Trial ends in 3–5 days" },
  examWithin6m: { family: "Urgency", label: "Exam date within 6 months" },
  finalYearOrIntern: { family: "Fit", label: "Final year or intern" },
  examTarget: { family: "Fit", label: "Has a stated exam target" },
  collegePaying3: { family: "Fit", label: "Same college as 3+ paying students" },
  yearPlanFit: { family: "Fit", label: "Year-to-plan fit exists" },
  validPhone: { family: "Reachability", label: "Valid phone number" },
  noPhone: { family: "Reachability", label: "No valid phone" },
  calledLast24h: { family: "Reachability", label: "Called in the past 24h (cooldown)" },
  unansweredEach: {
    family: "Reachability",
    label: "Each unanswered attempt in a row (from the 2nd)",
  },
  boughtElsewhere: { family: "Negative", label: "Lost reason: bought elsewhere" },
  declinedTwice: { family: "Negative", label: "Declined twice" },
};

export const DISPOSITIONS = [
  {
    key: "spoke_interested",
    label: "Spoke · Interested",
    connected: true,
    hint: "Send payment link; follow up in 24h",
  },
  {
    key: "spoke_needs_time",
    label: "Spoke · Needs time",
    connected: true,
    hint: "Callback at the agreed date",
  },
  {
    key: "spoke_not_interested",
    label: "Spoke · Not interested",
    connected: true,
    hint: "Record a lost reason; nurture after 90 days",
  },
  {
    key: "spoke_wrong_time",
    label: "Spoke · Wrong time",
    connected: true,
    hint: "Pick a callback time",
  },
  {
    key: "spoke_will_buy",
    label: "Spoke · Bought / will buy now",
    connected: true,
    hint: "Send payment link and watch the payment",
  },
  {
    key: "not_picked",
    label: "Not picked",
    connected: false,
    hint: "Next attempt follows the 3-2-1 cadence",
  },
  { key: "busy", label: "Busy / cut the call", connected: false, hint: "Callback within 3 hours" },
  {
    key: "switched_off",
    label: "Switched off / not reachable",
    connected: false,
    hint: "Retry next day",
  },
  {
    key: "wrong_number",
    label: "Wrong number",
    connected: false,
    hint: "Marks phone invalid → Needs phone",
  },
  {
    key: "number_invalid",
    label: "Number not valid",
    connected: false,
    hint: "Marks phone invalid → Needs phone",
  },
  {
    key: "parent_answered",
    label: "Parent / other answered",
    connected: true,
    hint: "Parent script; callback the student",
  },
  {
    key: "do_not_contact",
    label: "Do not contact",
    connected: false,
    hint: "Stops every future call and message",
  },
] as const;
export type Disposition = (typeof DISPOSITIONS)[number]["key"];
export const dispositionLabel = (k: string | null | undefined) =>
  DISPOSITIONS.find((d) => d.key === k)?.label ?? (k ? k.replace(/_/g, " ") : "—");

export const OBJECTION_TAGS = [
  "Price",
  "Competitor",
  "No time",
  "Not using it",
  "Parent decision",
  "Timing",
  "Trust",
  "Wants a demo",
  "Content gap",
  "Payment issue",
  "Other",
] as const;
export const LOST_REASONS = [
  "Price",
  "Competitor",
  "No time",
  "Not interested",
  "Bought elsewhere",
  "Parent declined",
  "Unreachable",
  "Other",
] as const;
export const CALLBACK_PURPOSES = ["Update", "Offer", "Payment help", "Parent call"] as const;
export const FEEDBACK_TAGS = [
  "Wants videos",
  "Wants notes",
  "Wants subject-only plan",
  "Wants monthly plan",
  "App issue",
  "Content gap",
  "Price too high",
  "Other",
] as const;
export const COMPETITORS = ["Marrow", "PrepLadder", "DAMS", "Cerebellum", "Other"] as const;

export const BUCKETS: { key: string; label: string; droppable: boolean }[] = [
  { key: "new", label: "New", droppable: true },
  { key: "not_picked", label: "Not picked", droppable: true },
  { key: "callback_today", label: "Callback today", droppable: true },
  { key: "callback_scheduled", label: "Callback scheduled", droppable: true },
  { key: "interested", label: "Interested", droppable: true },
  { key: "needs_time", label: "Needs time", droppable: true },
  { key: "offer_sent", label: "Offer sent", droppable: true },
  { key: "paid", label: "Paid", droppable: false },
  { key: "lost", label: "Lost", droppable: true },
];

export const QUEUES = [
  { key: "recovery", label: "Checkout recovery", script: "recovery" },
  { key: "expiring48", label: "Expiring ≤ 48h", script: "expiry" },
  { key: "callbacks", label: "Callbacks due", script: null },
  { key: "expiring3to5", label: "Expiring in 3–5 days", script: "expiry" },
  { key: "welcome", label: "Welcome calls", script: "welcome" },
  { key: "activation", label: "Activation rescue", script: "activation" },
  { key: "retry", label: "Retry due", script: null },
  { key: "updates", label: "Update calls", script: null },
  { key: "renewal", label: "Renewals", script: "renewal" },
  { key: "directory", label: "Directory: never started", script: "directory" },
  { key: "snoozed", label: "Snoozed", script: null },
  { key: "needs_phone", label: "Needs phone", script: null },
] as const;
export type QueueKey = (typeof QUEUES)[number]["key"];

export const PLAN_NAMES: Record<string, string> = {
  reagent: "Reagent",
  catalyst: "Catalyst",
  panacea: "Panacea",
  base: "Base",
};
export const planName = (id: string | null | undefined) =>
  id ? (PLAN_NAMES[id] ?? id.charAt(0).toUpperCase() + id.slice(1)) : "—";
