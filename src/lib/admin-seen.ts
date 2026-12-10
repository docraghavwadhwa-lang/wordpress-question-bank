import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Admin "mark as read" markers, saved on the admin's own account so they follow them across devices. */
export const SEEN_KEYS = [
  "journeys", "trials", "payments", "access", "students", "user_reports", "reports", "audit",
  "content", "plans", "features", "coupons", "notifications",
  "sales_today", "sales_desk", "sales_leads", "sales_board", "sales_trials", "sales_recovery",
  "sales_scripts", "sales_reports", "sales_offers", "sales_settings",
] as const;
export type SeenKey = (typeof SEEN_KEYS)[number];
export type SeenMap = Partial<Record<SeenKey, string>>;
const field = (key: SeenKey) => `admin_seen_${key}`;
export const isSeenKey = (key: string): key is SeenKey => (SEEN_KEYS as readonly string[]).includes(key);

const DAY = 86_400_000;
/** How far back an unread update can be: purchase steps go stale after a day, everything else after a week. */
export const UNREAD_WINDOW: Record<SeenKey, number> = Object.fromEntries(
  SEEN_KEYS.map((k) => [k, k === "journeys" || k === "sales_recovery" ? DAY : 7 * DAY]),
) as Record<SeenKey, number>;

const PURCHASE_STEPS = ["payment_page", "payment_opened", "verification_pending", "payment_failed"];
/**
 * Where each page's updates come from.
 * table: a new (or changed, via `column`) row there is an update.
 * entities: settings pages, read from the change history (admin_audit) for those tables.
 * actor: the column naming who made it; your own changes don't count as new for you.
 */
type Source = { table: string; column?: string; stages?: string[]; entities?: string[]; actor?: string };
export const SOURCES: Record<SeenKey, Source> = {
  journeys: { table: "purchase_journey", stages: PURCHASE_STEPS },
  trials: { table: "trial_requests" },
  payments: { table: "payment_requests" },
  access: { table: "subscriptions" },
  students: { table: "profiles" },
  user_reports: { table: "user_reports" },
  reports: { table: "question_reports" },
  audit: { table: "admin_audit", actor: "actor_id" },
  content: { table: "admin_audit", entities: ["questions", "decks"], actor: "actor_id" },
  plans: { table: "admin_audit", entities: ["subscription_plans", "plan_subjects"], actor: "actor_id" },
  features: { table: "admin_audit", entities: ["feature_settings"], actor: "actor_id" },
  coupons: { table: "admin_audit", entities: ["discount_coupons"], actor: "actor_id" },
  notifications: { table: "admin_audit", entities: ["notifications"], actor: "actor_id" },
  sales_today: { table: "sales_tasks", actor: "created_by" },
  sales_desk: { table: "sales_interactions", actor: "actor_id" },
  sales_leads: { table: "profiles" },
  sales_board: { table: "sales_leads", column: "updated_at" },
  sales_trials: { table: "trial_requests" },
  sales_recovery: { table: "purchase_journey", stages: PURCHASE_STEPS },
  sales_scripts: { table: "sales_scripts", actor: "created_by" },
  sales_reports: { table: "sales_interactions" },
  sales_offers: { table: "admin_audit", entities: ["sales_offers"], actor: "actor_id" },
  sales_settings: { table: "sales_settings", column: "updated_at" },
};

export function readSeenMap(metadata: Record<string, unknown> | undefined | null): SeenMap {
  const map: SeenMap = {};
  for (const key of SEEN_KEYS) {
    const value = metadata?.[field(key)];
    if (typeof value === "string") map[key] = value;
  }
  return map;
}

export function useAdminSeen(enabled = true) {
  const qc = useQueryClient();
  const seen = useQuery({
    queryKey: ["admin", "seen"],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      return readSeenMap(data.user?.user_metadata);
    },
    staleTime: Infinity,
    enabled,
  });
  const markRead = useMutation({
    mutationFn: async (key: SeenKey) => {
      const at = new Date().toISOString();
      const { error } = await supabase.auth.updateUser({ data: { [field(key)]: at } });
      if (error) throw error;
      return { key, at };
    },
    onSuccess: ({ key, at }) => {
      qc.setQueryData<SeenMap>(["admin", "seen"], (old) => ({ ...(old ?? {}), [key]: at }));
      void qc.invalidateQueries({ queryKey: ["admin", "badge_unread"] });
    },
  });
  return { seen: seen.data ?? {}, ready: seen.isFetched, markRead };
}

/** New updates on every admin page since the admin last marked that page read. Refreshes every 30 seconds. */
export function useUnreadCounts(seen: SeenMap, enabled: boolean, keys: readonly SeenKey[] = SEEN_KEYS) {
  return useQuery({
    queryKey: ["admin", "badge_unread", seen, keys],
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      const me = auth.user?.id;
      const entries = await Promise.all(
        keys.map(async (key) => {
          const src = SOURCES[key];
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          let q = (supabase as any)
            .from(src.table)
            .select("*", { count: "exact", head: true })
            .gt(src.column ?? "created_at", unreadSince(seen[key] ?? null, Date.now(), UNREAD_WINDOW[key]));
          if (src.stages) q = q.in("stage", src.stages);
          if (src.entities) q = q.in("entity", src.entities);
          if (src.actor && me) q = q.or(`${src.actor}.is.null,${src.actor}.neq.${me}`);
          const { count, error } = await q;
          return [key, error ? 0 : (count ?? 0)] as const;
        }),
      );
      return Object.fromEntries(entries) as Partial<Record<SeenKey, number>>;
    },
    refetchInterval: 30000,
    enabled: enabled && keys.length > 0,
  });
}

/** Start of the unread window: the later of "window ago" (24 hours by default) and the last time the admin marked it read. */
export function unreadSince(seenAt: string | null, now = Date.now(), windowMs = DAY): string {
  const floor = now - windowMs;
  const seen = seenAt ? Date.parse(seenAt) : NaN;
  return new Date(Number.isFinite(seen) && seen > floor ? seen : floor).toISOString();
}
