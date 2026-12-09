-- Daily app usage per student and platform (Android app vs website), for Admin → Traffic & Analytics.
-- Time counts only while the app is open and on screen. "Day" is the India calendar day.
CREATE TABLE IF NOT EXISTS public.app_usage_daily (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day date NOT NULL,
  platform text NOT NULL CHECK (platform IN ('android', 'web')),
  seconds integer NOT NULL DEFAULT 0 CHECK (seconds >= 0),
  first_seen timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, day, platform)
);
CREATE INDEX IF NOT EXISTS app_usage_daily_day_idx ON public.app_usage_daily (day);
ALTER TABLE public.app_usage_daily ENABLE ROW LEVEL SECURITY;
-- No table policies: students write only through track_app_usage, admins read through admin_app_usage.
REVOKE ALL ON public.app_usage_daily FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.track_app_usage(_platform text, _seconds integer)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  uid uuid := auth.uid();
  d date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
  add_s integer;
  prev timestamptz;
BEGIN
  IF uid IS NULL THEN RETURN; END IF;
  IF _platform NOT IN ('android', 'web') THEN RAISE EXCEPTION 'Invalid platform'; END IF;
  add_s := least(greatest(coalesce(_seconds, 0), 0), 120);
  IF add_s = 0 THEN RETURN; END IF;
  SELECT last_seen INTO prev FROM public.app_usage_daily WHERE user_id = uid AND day = d AND platform = _platform;
  IF prev IS NOT NULL THEN
    -- Never credit more time than has actually passed since the last report.
    add_s := least(add_s, greatest(ceil(extract(epoch FROM now() - prev))::integer + 5, 0));
  END IF;
  INSERT INTO public.app_usage_daily (user_id, day, platform, seconds)
  VALUES (uid, d, _platform, add_s)
  ON CONFLICT (user_id, day, platform)
  DO UPDATE SET seconds = public.app_usage_daily.seconds + EXCLUDED.seconds, last_seen = now();
END $$;

CREATE OR REPLACE FUNCTION public.admin_app_usage(_from date, _to date)
RETURNS TABLE (user_id uuid, email text, full_name text, phone text, platform text, seconds bigint, days integer, first_seen timestamptz, last_seen timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF _to < _from OR _to - _from > 92 THEN RAISE EXCEPTION 'Choose a range of up to 3 months'; END IF;
  RETURN QUERY
    SELECT a.user_id, u.email::text, p.full_name, p.phone, a.platform,
           sum(a.seconds)::bigint, count(DISTINCT a.day)::integer, min(a.first_seen), max(a.last_seen)
    FROM public.app_usage_daily a
    JOIN auth.users u ON u.id = a.user_id
    LEFT JOIN public.profiles p ON p.id = a.user_id
    WHERE a.day BETWEEN _from AND _to
    GROUP BY a.user_id, u.email, p.full_name, p.phone, a.platform
    ORDER BY sum(a.seconds) DESC;
END $$;

REVOKE ALL ON FUNCTION public.track_app_usage(text, integer) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.admin_app_usage(date, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.track_app_usage(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_app_usage(date, date) TO authenticated;
