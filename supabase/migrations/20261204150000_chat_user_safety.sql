-- Migration: User safety for study-room chat (Google Play UGC policy)
-- Lets users block other users and report users / chat messages,
-- and gives admins a review queue for those reports.

CREATE TABLE IF NOT EXISTS public.user_blocks (
  blocker_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CONSTRAINT user_blocks_not_self CHECK (blocker_id <> blocked_id)
);

CREATE INDEX IF NOT EXISTS idx_user_blocks_blocked ON public.user_blocks(blocked_id);

ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users view their own blocks" ON public.user_blocks;
CREATE POLICY "Users view their own blocks"
  ON public.user_blocks FOR SELECT TO authenticated
  USING (auth.uid() = blocker_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Users create their own blocks" ON public.user_blocks;
CREATE POLICY "Users create their own blocks"
  ON public.user_blocks FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = blocker_id);

DROP POLICY IF EXISTS "Users remove their own blocks" ON public.user_blocks;
CREATE POLICY "Users remove their own blocks"
  ON public.user_blocks FOR DELETE TO authenticated
  USING (auth.uid() = blocker_id);

CREATE TABLE IF NOT EXISTS public.user_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reported_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  context text NOT NULL DEFAULT 'study_group_chat',
  group_id uuid,
  message_text text,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'reviewed', 'actioned', 'dismissed')),
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_reports_not_self CHECK (reporter_id <> reported_user_id),
  CONSTRAINT user_reports_reason_len CHECK (char_length(reason) BETWEEN 1 AND 80),
  CONSTRAINT user_reports_details_len CHECK (details IS NULL OR char_length(details) <= 1000),
  CONSTRAINT user_reports_message_len CHECK (message_text IS NULL OR char_length(message_text) <= 500)
);

CREATE INDEX IF NOT EXISTS idx_user_reports_status ON public.user_reports(status);
CREATE INDEX IF NOT EXISTS idx_user_reports_created_at ON public.user_reports(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_reports_reported ON public.user_reports(reported_user_id);

ALTER TABLE public.user_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users submit their own user reports" ON public.user_reports;
CREATE POLICY "Users submit their own user reports"
  ON public.user_reports FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = reporter_id AND status = 'pending' AND admin_notes IS NULL);

DROP POLICY IF EXISTS "Users view own reports, admins view all" ON public.user_reports;
CREATE POLICY "Users view own reports, admins view all"
  ON public.user_reports FOR SELECT TO authenticated
  USING (auth.uid() = reporter_id OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins update user reports" ON public.user_reports;
CREATE POLICY "Admins update user reports"
  ON public.user_reports FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins delete user reports" ON public.user_reports;
CREATE POLICY "Admins delete user reports"
  ON public.user_reports FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Admin review queue with reporter / reported profile names
CREATE OR REPLACE FUNCTION public.admin_get_user_reports(
  _status text DEFAULT 'all',
  _offset integer DEFAULT 0,
  _limit integer DEFAULT 50
)
RETURNS TABLE (
  report_id uuid,
  reporter_id uuid,
  reporter_name text,
  reporter_handle text,
  reported_user_id uuid,
  reported_name text,
  reported_handle text,
  context text,
  group_id uuid,
  message_text text,
  reason text,
  details text,
  status text,
  admin_notes text,
  created_at timestamptz,
  reports_against_user bigint
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Administrator access required';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.reporter_id,
    rp.full_name,
    rp.handle,
    r.reported_user_id,
    tp.full_name,
    tp.handle,
    r.context,
    r.group_id,
    r.message_text,
    r.reason,
    r.details,
    r.status,
    r.admin_notes,
    r.created_at,
    (SELECT count(*) FROM public.user_reports x WHERE x.reported_user_id = r.reported_user_id)
  FROM public.user_reports r
  LEFT JOIN public.profiles rp ON rp.id = r.reporter_id
  LEFT JOIN public.profiles tp ON tp.id = r.reported_user_id
  WHERE (_status = 'all' OR r.status = _status)
  ORDER BY CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END, r.created_at DESC
  LIMIT least(greatest(_limit, 1), 200)
  OFFSET greatest(_offset, 0);
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_update_user_report(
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
  IF _status NOT IN ('pending', 'reviewed', 'actioned', 'dismissed') THEN
    RAISE EXCEPTION 'Invalid status';
  END IF;

  UPDATE public.user_reports
  SET status = _status,
      admin_notes = coalesce(_admin_notes, admin_notes),
      updated_at = now()
  WHERE id = _report_id;

  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_user_reports(text, integer, integer) FROM public, anon;
REVOKE ALL ON FUNCTION public.admin_update_user_report(uuid, text, text) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_user_reports(text, integer, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_user_report(uuid, text, text) TO authenticated;
