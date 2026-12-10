import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Admin "mark as read" markers, saved on the admin's own account so they follow them across devices. */
export type SeenKey = "journeys";
const field = (key: SeenKey) => `admin_seen_${key}`;

export function useAdminSeen(key: SeenKey) {
  const qc = useQueryClient();
  const seen = useQuery({
    queryKey: ["admin", "seen", key],
    queryFn: async () => {
      const { data } = await supabase.auth.getUser();
      const value = data.user?.user_metadata?.[field(key)];
      return typeof value === "string" ? value : null;
    },
    staleTime: Infinity,
  });
  const markRead = useMutation({
    mutationFn: async () => {
      const at = new Date().toISOString();
      const { error } = await supabase.auth.updateUser({ data: { [field(key)]: at } });
      if (error) throw error;
      return at;
    },
    onSuccess: (at) => {
      qc.setQueryData(["admin", "seen", key], at);
      void qc.invalidateQueries({ queryKey: ["admin", "badge_journeys"] });
    },
  });
  return { seenAt: seen.data ?? null, ready: seen.isFetched, markRead };
}

/** Start of the unread window: the later of "24 hours ago" and the last time the admin marked it read. */
export function unreadSince(seenAt: string | null, now = Date.now()): string {
  const dayAgo = now - 86_400_000;
  const seen = seenAt ? Date.parse(seenAt) : NaN;
  return new Date(Number.isFinite(seen) && seen > dayAgo ? seen : dayAgo).toISOString();
}
