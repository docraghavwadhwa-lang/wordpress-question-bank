-- Previous Year Papers: anyone with an active Pro plan (any plan, any subjects), an active trial, or an admin
-- can open every paper. Non-subscribers keep the free sample papers.
CREATE OR REPLACE FUNCTION public.has_active_plan()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(), 'admin') OR EXISTS (
      SELECT 1 FROM public.subscriptions s
      WHERE s.user_id = auth.uid() AND NOT s.revoked AND s.starts_at <= now() AND s.ends_at > now()
    )
  );
$$;
REVOKE EXECUTE ON FUNCTION public.has_active_plan() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_active_plan() TO authenticated;

DROP POLICY IF EXISTS "Previous year papers for any Pro plan" ON public.questions;
CREATE POLICY "Previous year papers for any Pro plan" ON public.questions FOR SELECT TO authenticated
  USING (deck_path LIKE 'Previous Year Papers > %' AND (SELECT public.has_active_plan()));
