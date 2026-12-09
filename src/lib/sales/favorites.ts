import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";

type FavTable = {
  select: (cols: string) => { eq: (c: string, v: string) => Promise<{ data: { user_id: string }[] | null; error: { message: string } | null }> };
  insert: (row: object) => Promise<{ error: { message: string; code?: string } | null }>;
  delete: () => { eq: (c: string, v: string) => { eq: (c: string, v: string) => Promise<{ error: { message: string } | null }> } };
};
const table = () => (supabase.from as unknown as (t: string) => FavTable)("sales_favorites");

const NOT_SET_UP = "Apply the Sales favourites database update first";
const friendly = (m: string) => (/sales_favorites|schema cache|does not exist/i.test(m) ? NOT_SET_UP : m);

/** The signed-in salesperson's own favourite students. */
export function useFavorites() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["sales", "favorites", user?.id ?? ""];
  const q = useQuery({
    queryKey: key,
    enabled: !!user,
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await table().select("user_id").eq("owner_id", user!.id);
      if (error) throw new Error(friendly(error.message));
      return new Set((data ?? []).map((r) => r.user_id));
    },
  });
  const toggle = useMutation({
    mutationFn: async (studentId: string) => {
      if (!user) throw new Error("Sign in again");
      const has = q.data?.has(studentId);
      if (has) {
        const { error } = await table().delete().eq("owner_id", user.id).eq("user_id", studentId);
        if (error) throw new Error(friendly(error.message));
      } else {
        const { error } = await table().insert({ owner_id: user.id, user_id: studentId });
        if (error && error.code !== "23505") throw new Error(friendly(error.message));
      }
      return { studentId, added: !has };
    },
    onMutate: (studentId) => {
      const prev = qc.getQueryData<Set<string>>(key);
      const next = new Set(prev ?? []);
      if (next.has(studentId)) next.delete(studentId); else next.add(studentId);
      qc.setQueryData(key, next);
      return { prev };
    },
    onError: (e, _id, c) => {
      qc.setQueryData(key, c?.prev);
      toast.error(e instanceof Error ? e.message : "Couldn't update favourites");
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: key }),
  });
  return {
    ids: q.data ?? new Set<string>(),
    isLoading: q.isLoading,
    error: q.error instanceof Error ? q.error.message : null,
    has: (id: string) => !!q.data?.has(id),
    toggle: (id: string) => toggle.mutate(id),
  };
}
