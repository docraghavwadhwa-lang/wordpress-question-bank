DROP POLICY IF EXISTS "Anyone can submit a question report" ON public.question_reports;
CREATE POLICY "Submit own question report" ON public.question_reports FOR INSERT TO anon, authenticated
WITH CHECK (
  ((auth.uid() IS NULL AND user_id IS NULL) OR user_id = auth.uid())
  AND status = 'pending' AND admin_notes IS NULL
);

DROP POLICY IF EXISTS "Allow authenticated read chunks" ON public.chunks;
DROP POLICY IF EXISTS "chunks readable by signed-in users" ON public.chunks;
CREATE POLICY "Admins read chunks" ON public.chunks FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));

DROP POLICY IF EXISTS "Allow authenticated read study_documents" ON public.study_documents;
CREATE POLICY "Admins read study_documents" ON public.study_documents FOR SELECT TO authenticated
USING (public.has_role(auth.uid(), 'admin'::app_role));