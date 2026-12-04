import { supabase } from "@/integrations/supabase/client";

/**
 * User safety for the study-room chat: block + report.
 * Required by Google Play's User Generated Content policy.
 *
 * Blocks are stored server-side (public.user_blocks) and mirrored in
 * localStorage so a block takes effect instantly and survives offline use.
 */

export const USER_REPORT_REASONS = [
  "Spam or scam",
  "Harassment or bullying",
  "Hate speech",
  "Sexual or inappropriate content",
  "Violence or threats",
  "Something else",
] as const;

export type UserReportReason = (typeof USER_REPORT_REASONS)[number];

export type UserReportStatus = "pending" | "reviewed" | "actioned" | "dismissed";

export interface AdminUserReport {
  report_id: string;
  reporter_id: string;
  reporter_name: string | null;
  reporter_handle: string | null;
  reported_user_id: string;
  reported_name: string | null;
  reported_handle: string | null;
  context: string;
  group_id: string | null;
  message_text: string | null;
  reason: string;
  details: string | null;
  status: UserReportStatus;
  admin_notes: string | null;
  created_at: string;
  reports_against_user: number;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const db = supabase as any;

const cacheKey = (userId: string) => `elixir:blocked-users:${userId}`;

function readCache(userId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(cacheKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeCache(userId: string, ids: string[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify(Array.from(new Set(ids))));
  } catch {
    /* storage full or unavailable */
  }
}

export async function fetchBlockedUserIds(userId: string): Promise<string[]> {
  const cached = readCache(userId);
  const { data, error } = await db
    .from("user_blocks")
    .select("blocked_id")
    .eq("blocker_id", userId);
  if (error) return cached;
  const server = (data ?? []).map((r: { blocked_id: string }) => r.blocked_id);
  writeCache(userId, server);
  return server;
}

export async function blockUser(userId: string, targetId: string): Promise<void> {
  if (userId === targetId) throw new Error("You can't block yourself");
  writeCache(userId, [...readCache(userId), targetId]);
  const { error } = await db
    .from("user_blocks")
    .upsert(
      { blocker_id: userId, blocked_id: targetId },
      { onConflict: "blocker_id,blocked_id", ignoreDuplicates: true },
    );
  if (error) console.warn("Block saved on this device only:", error.message);
}

export async function unblockUser(userId: string, targetId: string): Promise<void> {
  writeCache(
    userId,
    readCache(userId).filter((id) => id !== targetId),
  );
  const { error } = await db
    .from("user_blocks")
    .delete()
    .eq("blocker_id", userId)
    .eq("blocked_id", targetId);
  if (error) console.warn("Unblock saved on this device only:", error.message);
}

export async function reportUser(params: {
  reporterId: string;
  reportedUserId: string;
  reason: string;
  details?: string;
  messageText?: string | null;
  groupId?: string | null;
  context?: string;
}): Promise<void> {
  if (params.reporterId === params.reportedUserId) throw new Error("You can't report yourself");
  const { error } = await db.from("user_reports").insert({
    reporter_id: params.reporterId,
    reported_user_id: params.reportedUserId,
    reason: params.reason.slice(0, 80),
    details: params.details?.trim().slice(0, 1000) || null,
    message_text: params.messageText?.slice(0, 500) || null,
    group_id: params.groupId ?? null,
    context: params.context ?? "study_group_chat",
  });
  if (error) throw new Error("Couldn't send your report. Please try again.");
}

export async function fetchAdminUserReports(
  status = "all",
  offset = 0,
): Promise<AdminUserReport[]> {
  const { data, error } = await db.rpc("admin_get_user_reports", {
    _status: status,
    _offset: offset,
    _limit: 50,
  });
  if (error) throw error;
  return (data ?? []) as AdminUserReport[];
}

export async function updateAdminUserReport(
  reportId: string,
  status: UserReportStatus,
  adminNotes?: string,
): Promise<boolean> {
  const { data, error } = await db.rpc("admin_update_user_report", {
    _report_id: reportId,
    _status: status,
    _admin_notes: adminNotes ?? null,
  });
  if (error) throw error;
  return !!data;
}
