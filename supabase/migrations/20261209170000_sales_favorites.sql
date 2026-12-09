-- Personal favourites for the Sales desk: each team member keeps their own short list of students.
CREATE TABLE IF NOT EXISTS public.sales_favorites (
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_id, user_id)
);
ALTER TABLE public.sales_favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Sales reads own favourites" ON public.sales_favorites;
CREATE POLICY "Sales reads own favourites" ON public.sales_favorites FOR SELECT TO authenticated
  USING (owner_id = auth.uid() AND public.sales_role(auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "Sales adds own favourites" ON public.sales_favorites;
CREATE POLICY "Sales adds own favourites" ON public.sales_favorites FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid() AND public.sales_role(auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "Sales removes own favourites" ON public.sales_favorites;
CREATE POLICY "Sales removes own favourites" ON public.sales_favorites FOR DELETE TO authenticated
  USING (owner_id = auth.uid() AND public.sales_role(auth.uid()) IS NOT NULL);

REVOKE ALL ON public.sales_favorites FROM anon;
GRANT SELECT, INSERT, DELETE ON public.sales_favorites TO authenticated;
