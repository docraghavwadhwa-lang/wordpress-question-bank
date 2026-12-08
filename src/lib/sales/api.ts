// Thin wrappers over the sales_* database functions. Every write is authorised and audited in the database.
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type {
  Lead,
  LeadDetail,
  TeamMember,
  Offer,
  Experiment,
  ScriptRow,
  SalesPayment,
  ReportData,
  SalesRole,
} from "./types";
import { mergeConfig, type SalesConfig } from "./config";
import { buildLibrary } from "./scripts";
import type { PlanPrice } from "./templates";

type RpcClient = {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: unknown; error: { message: string } | null }>;
};
const db = supabase as unknown as RpcClient & typeof supabase;

export async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message.replace(/^.*?ERROR:\s*/, ""));
  return data as T;
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function select<T>(table: string, build?: (q: any) => any): Promise<T[]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let q = (supabase as any).from(table).select("*");
  if (build) q = build(q);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as T[];
}

export const salesKeys = {
  role: ["sales", "role"] as const,
  leads: ["sales", "leads"] as const,
  detail: (id: string) => ["sales", "detail", id] as const,
  team: ["sales", "team"] as const,
  config: ["sales", "config"] as const,
  scripts: ["sales", "scripts"] as const,
  offers: ["sales", "offers"] as const,
  experiments: ["sales", "experiments"] as const,
  payments: ["sales", "payments"] as const,
  report: (from: string, to: string) => ["sales", "report", from, to] as const,
  queues: ["sales", "queues"] as const,
  plans: ["sales", "plans"] as const,
  planStats: ["sales", "plan-stats"] as const,
  survey: ["sales", "survey"] as const,
  tasks: ["sales", "tasks"] as const,
  log: (from: string, to: string) => ["sales", "log", from, to] as const,
};

export const fetchSalesRole = () => rpc<SalesRole | null>("sales_role");
export const fetchLeads = () => rpc<Lead[]>("sales_leads_data");
export const fetchLeadDetail = (id: string) => rpc<LeadDetail>("sales_lead_detail", { _user: id });
export const fetchTeam = () => rpc<TeamMember[]>("sales_team_data");
export const fetchOffers = () => rpc<Offer[]>("sales_offers_data");
export const fetchPaymentsData = () => rpc<SalesPayment[]>("sales_payments_data");
export const fetchReport = (from: string, to: string) =>
  rpc<ReportData>("sales_report_data", { _from: from, _to: to });
export const fetchPlanStats = () =>
  rpc<{ plan_id: string; months: number; purchases: number; revenue_paise: number }[]>(
    "sales_plan_stats",
  );
export async function fetchConfig(): Promise<SalesConfig> {
  const rows = await select<{ key: string; value: unknown }>("sales_settings", (q) =>
    q.eq("key", "config"),
  );
  return mergeConfig(rows[0]?.value ?? {});
}
export const fetchScriptRows = () =>
  select<ScriptRow>("sales_scripts", (q) => q.order("version", { ascending: false }));
export const fetchExperiments = () =>
  select<Experiment>("sales_experiments", (q) => q.order("created_at", { ascending: false }));
export const fetchSavedQueues = () =>
  select<{ id: string; name: string; filters: Record<string, unknown>; created_by: string }>(
    "sales_saved_queues",
    (q) => q.order("created_at"),
  );
export const fetchSurvey = () =>
  select<{
    id: string;
    plan_id: string;
    too_cheap: number;
    bargain: number;
    expensive: number;
    too_expensive: number;
    study_year: string | null;
    parents_decide: boolean | null;
    created_at: string;
  }>("sales_price_survey");
export const fetchPriceChanges = () =>
  select<{
    id: string;
    plan_id: string;
    months: number;
    old_paise: number | null;
    new_paise: number | null;
    changed_at: string;
  }>("sales_price_changes", (q) => q.order("changed_at", { ascending: false }));
export const fetchPlans = () =>
  select<PlanPrice & { description: string | null; original_price_year: number | null }>(
    "subscription_plans",
    (q) => q.order("price_year"),
  );
export async function fetchCallLog(from: string, to: string) {
  return select<import("./types").Interaction>("sales_interactions", (q) =>
    q
      .gte("created_at", from)
      .lte("created_at", to)
      .order("created_at", { ascending: false })
      .limit(2000),
  );
}
export async function fetchOpenTasks() {
  return select<import("./types").Task>("sales_tasks", (q) =>
    q.eq("status", "open").order("due_at").limit(2000),
  );
}

export const updateLead = (user: string, patch: Record<string, unknown>) =>
  rpc<void>("sales_update_lead", { _user: user, _patch: patch });
export const assignLeads = (users: string[], owner: string | null) =>
  rpc<void>("sales_assign", { _users: users, _owner: owner });
export const moveBucket = (
  users: string[],
  bucket: string,
  lostReason?: string | null,
  note?: string | null,
) =>
  rpc<void>("sales_move_bucket", {
    _users: users,
    _bucket: bucket,
    _lost_reason: lostReason ?? null,
    _note: note ?? null,
  });
export const logInteraction = (payload: Record<string, unknown>) =>
  rpc<string>("sales_log_interaction", { _payload: payload });
export const saveTask = (payload: Record<string, unknown>) =>
  rpc<string>("sales_save_task", { _payload: payload });
export const extendTrial = (user: string, days: number, reason: string, target: number) =>
  rpc<string>("sales_extend_trial", {
    _user: user,
    _days: days,
    _reason: reason,
    _daily_target: target,
  });
export const saveScript = (r: {
  key: string;
  kind: string;
  title: string;
  situation: string;
  channel: string;
  status: string;
  body: unknown;
}) =>
  rpc<number>("sales_save_script", {
    _key: r.key,
    _kind: r.kind,
    _title: r.title,
    _situation: r.situation,
    _channel: r.channel,
    _status: r.status,
    _body: r.body,
  });
export const saveConfig = (cfg: SalesConfig) =>
  rpc<void>("sales_save_settings", { _key: "config", _value: cfg });
export const saveTeamMember = (m: {
  email: string;
  role: string;
  name: string;
  target: number;
  hours: unknown;
  active: boolean;
}) =>
  rpc<string>("sales_save_team_member", {
    _email: m.email,
    _role: m.role,
    _name: m.name,
    _target: m.target,
    _hours: m.hours,
    _active: m.active,
  });
export const saveOffer = (o: Record<string, unknown>) =>
  rpc<string>("sales_save_offer", { _payload: o });
export const saveExperiment = (e: Record<string, unknown>) =>
  rpc<string>("sales_save_experiment", { _payload: e });
export const saveQueue = (name: string, filters: Record<string, unknown>, del?: string) =>
  rpc<string>("sales_save_queue", { _name: name, _filters: filters, _delete: del ?? null });
export const flagPayment = (id: string, state: string, reason: string) =>
  rpc<void>("sales_flag_payment", { _payment: id, _state: state, _reason: reason });
export const applyPriceCard = (card: Record<string, Record<string, number | null>>) =>
  rpc<void>("sales_apply_price_card", { _card: card });
export const archivePlan = (plan: string) => rpc<void>("sales_archive_plan", { _plan: plan });
export const campusPush = (college: string, users: string[], due: string) =>
  rpc<number>("sales_campus_push", { _college: college, _users: users, _due: due });
export const grantReferral = (friend: string) =>
  rpc<string>("sales_grant_referral", { _friend: friend });
export const runRulesNow = () =>
  rpc<{ tasks_created: number; tasks_closed: number }>("sales_run_rules");

export function useSalesBase() {
  const leads = useQuery({
    queryKey: salesKeys.leads,
    queryFn: fetchLeads,
    refetchInterval: 60_000,
  });
  const config = useQuery({ queryKey: salesKeys.config, queryFn: fetchConfig, staleTime: 60_000 });
  const team = useQuery({ queryKey: salesKeys.team, queryFn: fetchTeam, staleTime: 60_000 });
  const plans = useQuery({ queryKey: salesKeys.plans, queryFn: fetchPlans, staleTime: 300_000 });
  const scripts = useQuery({
    queryKey: salesKeys.scripts,
    queryFn: fetchScriptRows,
    staleTime: 60_000,
  });
  return { leads, config, team, plans, scripts, library: buildLibrary(scripts.data ?? []) };
}

// Student-facing helpers (pricing page, referral, attribution).
export interface PricingContext {
  show_year?: boolean;
  show_countdown?: boolean;
  survey?: boolean;
  study_year: string | null;
  college: string | null;
  college_paying: number | null;
  trial_ends_at: string | null;
  questions_done: number;
  offers: Pick<
    Offer,
    | "code"
    | "name"
    | "kind"
    | "plan_ids"
    | "months"
    | "discount_type"
    | "discount_value"
    | "ends_at"
  >[];
}
export const fetchPricingContext = () => rpc<PricingContext>("sales_pricing_context");
export const setMyYear = (year: string) => rpc<void>("sales_set_my_year", { _year: year });
export const fetchMyReferral = () =>
  rpc<{ eligible: boolean; code?: string; joined?: number; paid?: number; reward_months?: number }>(
    "sales_my_referral",
  );
export const submitPriceSurvey = (a: {
  plan: string;
  tooCheap: number;
  bargain: number;
  expensive: number;
  tooExpensive: number;
  year: string;
  parents: boolean;
  link: boolean;
}) =>
  rpc<void>("submit_price_survey", {
    _plan: a.plan,
    _too_cheap: a.tooCheap,
    _bargain: a.bargain,
    _expensive: a.expensive,
    _too_expensive: a.tooExpensive,
    _year: a.year,
    _parents: a.parents,
    _link: a.link,
  });
export const claimAttribution = (
  source: string | null,
  utm: Record<string, string> | null,
  ref: string | null,
) => rpc<boolean>("sales_claim_attribution", { _source: source, _utm: utm, _ref: ref });

export const deleteOffer = (id: string) =>
  rpc<void>("sales_delete_offer", { _id: id }).catch((e: unknown) => {
    const m = e instanceof Error ? e.message : "";
    if (/could not find the function|sales_delete_offer/i.test(m))
      throw new Error("Deleting needs the latest database update. Pause the coupon for now.");
    throw e;
  });
