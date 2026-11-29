-- Migration: Question reports and admin review workflows
CREATE TABLE IF NOT EXISTS public.question_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question_id bigint NOT NULL REFERENCES public.questions(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  user_email text,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'pending',
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_question_reports_question_id ON public.question_reports(question_id);
CREATE INDEX IF NOT EXISTS idx_question_reports_status ON public.question_reports(status);
CREATE INDEX IF NOT EXISTS idx_question_reports_created_at ON public.question_reports(created_at DESC);

ALTER TABLE public.question_reports ENABLE ROW LEVEL SECURITY;

-- Allow authenticated and anon users to submit reports for questions
CREATE POLICY "Anyone can submit a question report"
  ON public.question_reports
  FOR INSERT
  WITH CHECK (true);

-- Allow users to view their own reports or admins to view all
CREATE POLICY "Users can view their own question reports"
  ON public.question_reports
  FOR SELECT
  USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- Allow admins full management
CREATE POLICY "Admins can update question reports"
  ON public.question_reports
  FOR UPDATE
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can delete question reports"
  ON public.question_reports
  FOR DELETE
  USING (public.has_role(auth.uid(), 'admin'));

-- RPC for admin to get question reports with question details
CREATE OR REPLACE FUNCTION public.admin_get_question_reports(
  _status text DEFAULT 'all',
  _search text DEFAULT '',
  _offset integer DEFAULT 0,
  _limit integer DEFAULT 50
)
RETURNS TABLE (
  report_id uuid,
  question_id bigint,
  user_id uuid,
  user_email text,
  reason text,
  details text,
  status text,
  admin_notes text,
  created_at timestamptz,
  updated_at timestamptz,
  deck_path text,
  subject text,
  stem text,
  options jsonb,
  answer text,
  explanation text
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  RETURN QUERY
  SELECT
    r.id AS report_id,
    r.question_id,
    r.user_id,
    r.user_email,
    r.reason,
    r.details,
    r.status,
    r.admin_notes,
    r.created_at,
    r.updated_at,
    q.deck_path,
    q.subject,
    q.stem,
    q.options,
    q.answer,
    q.explanation
  FROM public.question_reports r
  LEFT JOIN public.questions q ON q.id = r.question_id
  WHERE (_status = 'all' OR r.status = _status)
    AND (
      _search = ''
      OR r.question_id::text ILIKE '%' || _search || '%'
      OR coalesce(r.user_email, '') ILIKE '%' || _search || '%'
      OR r.reason ILIKE '%' || _search || '%'
      OR coalesce(r.details, '') ILIKE '%' || _search || '%'
      OR coalesce(q.stem, '') ILIKE '%' || _search || '%'
    )
  ORDER BY
    CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END,
    r.created_at DESC
  LIMIT _limit
  OFFSET greatest(_offset, 0);
END;
$$;

-- RPC for admin to update question report status & notes
CREATE OR REPLACE FUNCTION public.admin_update_question_report(
  _report_id uuid,
  _status text,
  _admin_notes text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  UPDATE public.question_reports
  SET
    status = _status,
    admin_notes = coalesce(_admin_notes, admin_notes),
    updated_at = now()
  WHERE id = _report_id;

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_get_question_reports(text, text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_question_report(uuid, text, text) TO authenticated;
