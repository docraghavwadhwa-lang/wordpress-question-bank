-- Tests are in preview: only admins and the owner account can open them for now.
CREATE OR REPLACE FUNCTION public.tests_unlocked_for_me()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT auth.uid() IS NOT NULL AND (
    public.has_role(auth.uid(), 'admin') OR EXISTS (
      SELECT 1 FROM auth.users u
      WHERE u.id = auth.uid() AND lower(u.email) = 'docraghavwadhwa@gmail.com' AND u.email_confirmed_at IS NOT NULL
    )
  );
$$;
REVOKE EXECUTE ON FUNCTION public.tests_unlocked_for_me() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.tests_unlocked_for_me() TO authenticated;

-- While in preview, opening any test needs preview access (free/Pro rules come back later).
CREATE OR REPLACE FUNCTION public.can_open_test(_test_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.tests_unlocked_for_me() AND EXISTS (SELECT 1 FROM public.tests t WHERE t.id = _test_id);
$$;

DROP POLICY IF EXISTS "Test questions when a containing test is open" ON public.test_questions;
CREATE POLICY "Test questions when a containing test is open" ON public.test_questions FOR SELECT TO authenticated
  USING (public.tests_unlocked_for_me());
