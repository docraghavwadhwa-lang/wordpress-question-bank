-- Let admins rename tests from the Tests screen.
GRANT UPDATE (title) ON public.tests TO authenticated;

DROP POLICY IF EXISTS "Admins update tests" ON public.tests;
CREATE POLICY "Admins update tests" ON public.tests
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
