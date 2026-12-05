// Shapes returned by the sales_* database functions. Everything is derived from the existing
// students, trials, subscriptions, payments and purchase journey data.

export type SalesRole = "admin" | "caller" | "viewer";
export type Bucket = "new" | "not_picked" | "interested" | "needs_time" | "offer_sent" | "lost";
export type Tier = "P0" | "P1" | "P2" | "P3" | "Hold";

export interface LeadRow {
  user_id: string;
  owner_id: string | null;
  board_bucket: Bucket;
  bucket_changed_at: string | null;
  lost_reason: string | null;
  lost_note: string | null;
  intent: number | null;
  whatsapp: string | null;
  preferred_call_time: string | null;
  exam_target: string | null;
  exam_date: string | null;
  language: string | null;
  decision_maker: "self" | "parents" | "shared" | null;
  budget_note: string | null;
  source: string | null;
  tags: string[];
  is_internal: boolean;
  do_not_contact: boolean;
  dnc_at: string | null;
  phone_invalid: boolean;
  consent_call: boolean | null;
  consent_whatsapp: boolean | null;
  consent_source: string | null;
  consent_at: string | null;
  merged_into: string | null;
  snoozed_until: string | null;
  snooze_reason: string | null;
  parked_until: string | null;
  extensions_used: number;
  price_tolerance_paise: number | null;
  competitor: string | null;
  competitor_price_paise: number | null;
  referral_code: string | null;
  referred_by: string | null;
  referral_reward_granted_at: string | null;
  campaign: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface NextTask {
  id: string;
  kind: string;
  title: string;
  due_at: string;
  channel: "call" | "whatsapp" | "sms" | "email";
  purpose: string | null;
  template_key: string | null;
  source: string;
  owner_id: string | null;
}

export interface Lead {
  id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  college: string | null;
  college_state: string | null;
  study_year: string | null;
  target_exam: string | null;
  admission_year: number | null;
  city: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  lead: LeadRow | null;
  trial: { starts_at: string; ends_at: string; plan_id: string } | null;
  trial_request: {
    status: string;
    created_at: string;
    reviewed_at: string | null;
    reviewed_by: string | null;
  } | null;
  paid: {
    active: boolean;
    granted: boolean;
    active_plan: string | null;
    active_ends_at: string | null;
    ever_paid: boolean;
    first_paid_at: string | null;
    last_ends_at: string | null;
  };
  usage: {
    total: number;
    correct: number;
    last7: number;
    in_trial: number;
    in_trial_correct: number;
    first5: number;
    last_attempt_at: string | null;
    last_seen_at: string | null;
    days14: number;
    best_subject: string | null;
    weak_subject: string | null;
    weak_pct: number | null;
  };
  journey: {
    plan_days7: number;
    plan_views: number;
    plan_days: number;
    coupon_at: string | null;
    checkout_at: string | null;
    failed_at: string | null;
    last_at: string | null;
    latest_stage: string | null;
    last_plan: string | null;
    last_months: number | null;
    platform: string | null;
  };
  payments: {
    attempts: number;
    last_status: string | null;
    last_at: string | null;
    last_unpaid_at: string | null;
    verified_at: string | null;
    last_plan: string | null;
    last_coupon: string | null;
  };
  contact: {
    last_contact_at: string | null;
    last_contact_channel: string | null;
    last_call_at: string | null;
    last_call_outcome: string | null;
    calls30: number;
    calls: number;
    connected: number;
    declined: number;
    unanswered_streak: number;
    asked_price: boolean;
    last_intent: number | null;
    last_objections: string[];
    last_note: string | null;
  };
  tasks: { open: number; overdue: number; next: NextTask | null };
  college_paying: number;
}

export interface Interaction {
  id: string;
  user_id: string;
  actor_id: string | null;
  channel: string;
  disposition: string | null;
  intent: number | null;
  objections: string[];
  feedback_tags: string[];
  duration_seconds: number | null;
  script_key: string | null;
  script_version: number | null;
  queue: string | null;
  notes: string | null;
  next_action: string | null;
  next_action_at: string | null;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface Task {
  id: string;
  user_id: string;
  kind: string;
  title: string;
  purpose: string | null;
  channel: "call" | "whatsapp" | "sms" | "email";
  template_key: string | null;
  script_key: string | null;
  due_at: string;
  owner_id: string | null;
  status: "open" | "done" | "cancelled";
  priority: string | null;
  source: string;
  rule_key: string | null;
  campaign: string | null;
  notes: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface LeadDetail {
  interactions: Interaction[];
  tasks: Task[];
  journey: {
    id: string;
    stage: string;
    plan_id: string | null;
    months: number | null;
    platform: string | null;
    created_at: string;
  }[];
  payments: Record<string, unknown>[];
  subscriptions: Record<string, unknown>[];
  trial_requests: Record<string, unknown>[];
  daily: { day: string; n: number }[];
  duplicates_of: string[];
  utm: Record<string, string> | null;
}

export interface TeamMember {
  user_id: string;
  email: string;
  name: string;
  role: SalesRole;
  daily_call_target: number;
  working_hours: { start?: number; end?: number; days?: number[] };
  active: boolean;
  implicit_admin: boolean;
}

export interface Offer {
  id: string;
  name: string;
  kind: "founding" | "trial_expiry" | "sprint" | "group" | "referral" | "custom";
  code: string;
  plan_ids: string[];
  months: number[];
  discount_type: "percent" | "amount" | "target_price" | "extra_months";
  discount_value: number;
  audience: "everyone" | "trial" | "trial_window" | "college" | "year" | "student";
  audience_value: string | null;
  starts_at: string | null;
  ends_at: string | null;
  seat_limit: number | null;
  one_per_student: boolean;
  combinable: boolean;
  group_min: number | null;
  enabled: boolean;
  approved_reason: string | null;
  notes: string | null;
  created_at: string;
  purchases?: number;
  attempts?: number;
  revenue_paise?: number;
  discount_paise?: number;
  reached?: number;
}

export interface Experiment {
  id: string;
  title: string;
  hypothesis: string | null;
  metric: string;
  impact: number;
  confidence: number;
  ease: number;
  status: "backlog" | "running" | "done" | "dropped";
  started_on: string | null;
  ended_on: string | null;
  result: string | null;
}

export interface ScriptRow {
  id: string;
  key: string;
  kind: "script" | "template" | "objection";
  title: string;
  situation: string | null;
  channel: string | null;
  status: "draft" | "live" | "archived";
  version: number;
  body: Record<string, unknown>;
  created_at: string;
}

export interface SalesPayment {
  id: string;
  user_id: string;
  plan_id: string;
  months: number;
  total_paise: number;
  discount_amount_paise: number | null;
  discount_percent: number | null;
  coupon_code: string | null;
  status: string;
  verified_paid_at: string | null;
  created_at: string;
  updated_at: string;
  full_name: string | null;
  phone: string | null;
  email: string;
  study_year: string | null;
  college: string | null;
  list_paise: number | null;
  min_plan_paise: number | null;
  linked_subscriptions: number;
  zero_value_twins: number;
  flag: { state: string; reason: string | null; at: string } | null;
  is_internal: boolean;
  attempt_number: number;
  later_paid: boolean;
  recovery_task: boolean;
  [key: string]: unknown;
}

export interface ReportData {
  internal: string[];
  journey: {
    u: string;
    s: string;
    p: string | null;
    m: number | null;
    f: string | null;
    t: string;
  }[];
  visits: { u: string; d: string }[];
  active_days: { u: string; d: string }[];
  payments: {
    id: string;
    u: string;
    p: string;
    m: number;
    total: number;
    disc: number | null;
    pct: number | null;
    coupon: string | null;
    status: string;
    verified: string | null;
    t: string;
  }[];
  trials: { u: string; start: string; end: string; first5: number; year: string | null }[];
  interactions: {
    u: string;
    a: string | null;
    c: string;
    d: string | null;
    i: number | null;
    o: string[];
    k: string | null;
    v: number | null;
    q: string | null;
    t: string;
    m: Record<string, unknown>;
  }[];
  tasks: {
    u: string;
    k: string;
    s: string;
    due: string;
    c: string;
    done: string | null;
    src: string;
  }[];
  profiles: {
    u: string;
    y: string | null;
    c: string | null;
    t: string;
    n: string | null;
    ph: string | null;
    src: string | null;
    lost: string | null;
    comp: string | null;
    cp: number | null;
    tol: number | null;
  }[];
  price_changes: {
    plan_id: string;
    months: number;
    old_paise: number | null;
    new_paise: number | null;
    changed_at: string;
  }[];
}
