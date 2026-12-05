-- Elixir Sales portal: call desk, lead scoring inputs, tasks, scripts, offers, research and automation.
-- Everything reads the existing profiles, trials, subscriptions, payments and purchase_journey data;
-- there is no second student table. sales_leads only holds sales-specific facts about a student.

-- ---------------------------------------------------------------- team & roles
CREATE TABLE IF NOT EXISTS public.sales_team (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin','caller','viewer')),
  display_name text,
  daily_call_target integer NOT NULL DEFAULT 40 CHECK (daily_call_target BETWEEN 0 AND 1000),
  working_hours jsonb NOT NULL DEFAULT '{}'::jsonb,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE OR REPLACE FUNCTION public.sales_role(_uid uuid DEFAULT auth.uid())
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  -- For the signed-in user this keeps the active-device rule that has_role applies to admins.
  SELECT CASE WHEN _uid IS NULL THEN NULL
    WHEN _uid = auth.uid() AND NOT public.device_session_active() THEN NULL
    WHEN EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=_uid AND ur.role='admin') THEN 'admin'
    ELSE (SELECT t.role FROM public.sales_team t WHERE t.user_id=_uid AND t.active) END
$fn$;

CREATE OR REPLACE FUNCTION public.sales_require(_roles text[] DEFAULT ARRAY['admin','caller','viewer'])
RETURNS text LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r text := public.sales_role(auth.uid());
BEGIN
  IF r IS NULL OR NOT r = ANY(_roles) THEN RAISE EXCEPTION 'Sales access required'; END IF;
  RETURN r;
END $fn$;

-- ---------------------------------------------------------------- leads (sales facts per student)
CREATE TABLE IF NOT EXISTS public.sales_leads (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  board_bucket text NOT NULL DEFAULT 'new' CHECK (board_bucket IN ('new','not_picked','interested','needs_time','offer_sent','lost')),
  bucket_changed_at timestamptz,
  lost_reason text,
  lost_note text,
  intent smallint CHECK (intent BETWEEN 1 AND 5),
  whatsapp text,
  preferred_call_time text,
  exam_target text,
  exam_date date,
  language text,
  decision_maker text CHECK (decision_maker IN ('self','parents','shared')),
  budget_note text,
  source text,
  utm jsonb,
  tags text[] NOT NULL DEFAULT '{}',
  is_internal boolean NOT NULL DEFAULT false,
  do_not_contact boolean NOT NULL DEFAULT false,
  dnc_at timestamptz,
  phone_invalid boolean NOT NULL DEFAULT false,
  consent_call boolean,
  consent_whatsapp boolean,
  consent_source text,
  consent_at timestamptz,
  merged_into uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  snoozed_until timestamptz,
  snooze_reason text,
  parked_until timestamptz,
  extensions_used integer NOT NULL DEFAULT 0,
  price_tolerance_paise integer,
  competitor text,
  competitor_price_paise integer,
  referral_code text UNIQUE,
  referred_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  referral_reward_granted_at timestamptz,
  campaign text,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);
CREATE INDEX IF NOT EXISTS sales_leads_owner_idx ON public.sales_leads(owner_id);
CREATE INDEX IF NOT EXISTS sales_leads_referred_idx ON public.sales_leads(referred_by);

-- ---------------------------------------------------------------- interactions (calls, messages, notes, system events)
CREATE TABLE IF NOT EXISTS public.sales_interactions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('call','whatsapp','sms','email','note','system','extension','offer','payment_link','stage')),
  disposition text,
  intent smallint CHECK (intent BETWEEN 1 AND 5),
  objections text[] NOT NULL DEFAULT '{}',
  feedback_tags text[] NOT NULL DEFAULT '{}',
  duration_seconds integer,
  script_key text,
  script_version integer,
  queue text,
  notes text,
  next_action text,
  next_action_at timestamptz,
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sales_interactions_user_idx ON public.sales_interactions(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS sales_interactions_created_idx ON public.sales_interactions(created_at DESC);

-- ---------------------------------------------------------------- tasks (callbacks, rule-created follow-ups)
CREATE TABLE IF NOT EXISTS public.sales_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('call','callback','update','whatsapp','sms','email','welcome','activation','expiry','recovery','winback','renewal','post_purchase','nurture','campus','follow_up')),
  title text NOT NULL,
  purpose text,
  channel text NOT NULL DEFAULT 'call' CHECK (channel IN ('call','whatsapp','sms','email')),
  template_key text,
  script_key text,
  due_at timestamptz NOT NULL,
  owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','done','cancelled')),
  priority text,
  source text NOT NULL DEFAULT 'human',
  rule_key text,
  campaign text,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  completed_by uuid
);
CREATE UNIQUE INDEX IF NOT EXISTS sales_tasks_rule_uidx ON public.sales_tasks(user_id, rule_key) WHERE rule_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS sales_tasks_open_idx ON public.sales_tasks(status, due_at);
CREATE INDEX IF NOT EXISTS sales_tasks_user_idx ON public.sales_tasks(user_id);

-- ---------------------------------------------------------------- scripts, templates and objections (versioned)
CREATE TABLE IF NOT EXISTS public.sales_scripts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('script','template','objection')),
  title text NOT NULL,
  situation text,
  channel text,
  status text NOT NULL DEFAULT 'live' CHECK (status IN ('draft','live','archived')),
  version integer NOT NULL,
  body jsonb NOT NULL,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (key, version)
);

-- ---------------------------------------------------------------- settings, offers, research, experiments
CREATE TABLE IF NOT EXISTS public.sales_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'custom' CHECK (kind IN ('founding','trial_expiry','sprint','group','referral','custom')),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9_-]{3,32}$'),
  plan_ids text[] NOT NULL DEFAULT '{}',
  months integer[] NOT NULL DEFAULT '{}',
  discount_type text NOT NULL CHECK (discount_type IN ('percent','amount','target_price','extra_months')),
  discount_value integer NOT NULL CHECK (discount_value >= 0),
  audience text NOT NULL DEFAULT 'everyone' CHECK (audience IN ('everyone','trial','trial_window','college','year','student')),
  audience_value text,
  starts_at timestamptz,
  ends_at timestamptz,
  seat_limit integer CHECK (seat_limit IS NULL OR seat_limit > 0),
  one_per_student boolean NOT NULL DEFAULT true,
  combinable boolean NOT NULL DEFAULT false,
  group_min integer,
  enabled boolean NOT NULL DEFAULT false,
  approved_reason text,
  approved_by uuid,
  notes text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_price_survey (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  plan_id text NOT NULL,
  too_cheap integer NOT NULL CHECK (too_cheap BETWEEN 0 AND 100000),
  bargain integer NOT NULL CHECK (bargain BETWEEN 0 AND 100000),
  expensive integer NOT NULL CHECK (expensive BETWEEN 0 AND 100000),
  too_expensive integer NOT NULL CHECK (too_expensive BETWEEN 0 AND 100000),
  study_year text,
  parents_decide boolean,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_price_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id text NOT NULL,
  months integer NOT NULL,
  old_paise integer,
  new_paise integer,
  changed_by uuid,
  changed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  hypothesis text,
  metric text NOT NULL,
  impact smallint NOT NULL DEFAULT 5 CHECK (impact BETWEEN 1 AND 10),
  confidence smallint NOT NULL DEFAULT 5 CHECK (confidence BETWEEN 1 AND 10),
  ease smallint NOT NULL DEFAULT 5 CHECK (ease BETWEEN 1 AND 10),
  status text NOT NULL DEFAULT 'backlog' CHECK (status IN ('backlog','running','done','dropped')),
  started_on date,
  ended_on date,
  result text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_payment_flags (
  payment_id uuid PRIMARY KEY REFERENCES public.payment_requests(id) ON DELETE CASCADE,
  state text NOT NULL CHECK (state IN ('reconciled','refunded','chargeback','test','ignored')),
  reason text,
  flagged_by uuid,
  flagged_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_saved_queues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  filters jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.sales_alert_log (
  key text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- RLS: reads for the sales team, writes through RPCs
DO $do$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['sales_team','sales_leads','sales_interactions','sales_tasks','sales_scripts','sales_settings','sales_offers','sales_price_survey','sales_price_changes','sales_experiments','sales_payment_flags','sales_saved_queues','sales_alert_log'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  END LOOP;
END $do$;

DROP POLICY IF EXISTS "Sales team reads" ON public.sales_team;
CREATE POLICY "Sales team reads" ON public.sales_team FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "Sales reads scripts" ON public.sales_scripts;
CREATE POLICY "Sales reads scripts" ON public.sales_scripts FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "Sales reads settings" ON public.sales_settings;
CREATE POLICY "Sales reads settings" ON public.sales_settings FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "Sales reads offers" ON public.sales_offers;
CREATE POLICY "Sales reads offers" ON public.sales_offers FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "Sales reads experiments" ON public.sales_experiments;
CREATE POLICY "Sales reads experiments" ON public.sales_experiments FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "Sales reads price changes" ON public.sales_price_changes;
CREATE POLICY "Sales reads price changes" ON public.sales_price_changes FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IN ('admin','viewer'));
DROP POLICY IF EXISTS "Sales reads survey" ON public.sales_price_survey;
CREATE POLICY "Sales reads survey" ON public.sales_price_survey FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IN ('admin','viewer'));
DROP POLICY IF EXISTS "Sales reads saved queues" ON public.sales_saved_queues;
CREATE POLICY "Sales reads saved queues" ON public.sales_saved_queues FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IS NOT NULL);
DROP POLICY IF EXISTS "Sales reads payment flags" ON public.sales_payment_flags;
CREATE POLICY "Sales reads payment flags" ON public.sales_payment_flags FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) = 'admin');
DROP POLICY IF EXISTS "Sales reads leads" ON public.sales_leads;
CREATE POLICY "Sales reads leads" ON public.sales_leads FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IN ('admin','viewer') OR (public.sales_role(auth.uid())='caller' AND owner_id=auth.uid()));
DROP POLICY IF EXISTS "Sales reads tasks" ON public.sales_tasks;
CREATE POLICY "Sales reads tasks" ON public.sales_tasks FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IN ('admin','viewer') OR (public.sales_role(auth.uid())='caller' AND (owner_id=auth.uid() OR EXISTS (SELECT 1 FROM public.sales_leads l WHERE l.user_id=sales_tasks.user_id AND l.owner_id=auth.uid()))));
DROP POLICY IF EXISTS "Sales reads interactions" ON public.sales_interactions;
CREATE POLICY "Sales reads interactions" ON public.sales_interactions FOR SELECT TO authenticated USING (public.sales_role(auth.uid()) IN ('admin','viewer') OR (public.sales_role(auth.uid())='caller' AND (actor_id=auth.uid() OR EXISTS (SELECT 1 FROM public.sales_leads l WHERE l.user_id=sales_interactions.user_id AND l.owner_id=auth.uid()))));

-- ---------------------------------------------------------------- helpers
CREATE OR REPLACE FUNCTION public.sales_config()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
  SELECT coalesce((SELECT value FROM public.sales_settings WHERE key='config'),'{}'::jsonb)
$fn$;

-- Next moment inside calling hours (Asia/Kolkata). Defaults 09:00–21:00.
CREATE OR REPLACE FUNCTION public.sales_next_slot(_at timestamptz)
RETURNS timestamptz LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE cfg jsonb := public.sales_config();
  s int := coalesce((cfg #>> '{compliance,callingStartHour}')::int, 9);
  e int := coalesce((cfg #>> '{compliance,callingEndHour}')::int, 21);
  local timestamp := _at AT TIME ZONE 'Asia/Kolkata';
BEGIN
  IF extract(hour FROM local) < s THEN RETURN (date_trunc('day',local) + make_interval(hours=>s)) AT TIME ZONE 'Asia/Kolkata'; END IF;
  IF extract(hour FROM local) >= e THEN RETURN (date_trunc('day',local) + interval '1 day' + make_interval(hours=>s)) AT TIME ZONE 'Asia/Kolkata'; END IF;
  RETURN _at;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_can_touch(_user uuid)
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r text := public.sales_role(auth.uid());
BEGIN
  IF r = 'admin' THEN RETURN true; END IF;
  IF r = 'caller' THEN RETURN EXISTS (SELECT 1 FROM public.sales_leads WHERE user_id=_user AND owner_id=auth.uid()); END IF;
  RETURN false;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_ensure_lead(_user uuid)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path TO 'public' AS $fn$
  INSERT INTO public.sales_leads(user_id) VALUES(_user) ON CONFLICT (user_id) DO NOTHING;
$fn$;

-- ---------------------------------------------------------------- lead facts (one row per student, everything the portal scores on)
CREATE OR REPLACE FUNCTION public.sales_leads_data()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r text := public.sales_require(); me uuid := auth.uid(); result jsonb;
BEGIN
  WITH base AS (
    SELECT p.*, u.email::text AS email, u.last_sign_in_at
    FROM public.profiles p JOIN auth.users u ON u.id=p.id
    LEFT JOIN public.sales_leads l ON l.user_id=p.id
    WHERE r <> 'caller' OR l.owner_id = me
  ),
  trial AS (
    SELECT DISTINCT ON (s.user_id) s.user_id, s.starts_at, s.ends_at, s.plan_id, s.created_at
    FROM public.subscriptions s WHERE s.is_trial AND NOT s.revoked ORDER BY s.user_id, s.ends_at DESC
  ),
  paid AS (
    SELECT s.user_id,
      bool_or(now() BETWEEN s.starts_at AND s.ends_at) AS active,
      max(s.ends_at) FILTER (WHERE now() BETWEEN s.starts_at AND s.ends_at) AS active_ends_at,
      (array_agg(s.plan_id ORDER BY s.ends_at DESC) FILTER (WHERE now() BETWEEN s.starts_at AND s.ends_at))[1] AS active_plan,
      bool_or(s.payment_request_id IS NOT NULL OR coalesce(s.amount_paid_paise,0) > 0) AS ever_paid,
      min(s.created_at) FILTER (WHERE s.payment_request_id IS NOT NULL OR coalesce(s.amount_paid_paise,0) > 0) AS first_paid_at,
      max(s.ends_at) AS last_ends_at
    FROM public.subscriptions s WHERE NOT s.is_trial AND NOT s.revoked GROUP BY s.user_id
  ),
  att AS (
    SELECT a.user_id, count(*) AS total, count(*) FILTER (WHERE a.correct) AS correct,
      count(*) FILTER (WHERE a.created_at > now()-interval '7 days') AS last7,
      count(*) FILTER (WHERE a.created_at >= t.starts_at) AS in_trial,
      count(*) FILTER (WHERE a.created_at >= t.starts_at AND a.correct) AS in_trial_correct,
      count(*) FILTER (WHERE a.created_at >= t.starts_at AND a.created_at < t.starts_at + interval '5 days') AS first5,
      max(a.created_at) AS last_at,
      count(DISTINCT (a.created_at AT TIME ZONE 'Asia/Kolkata')::date) FILTER (WHERE a.created_at > now()-interval '14 days') AS days14
    FROM public.attempts a LEFT JOIN trial t ON t.user_id=a.user_id
    WHERE NOT a.archived GROUP BY a.user_id
  ),
  subj AS (
    SELECT x.user_id,
      (array_agg(x.subject ORDER BY x.acc DESC))[1] AS best,
      (array_agg(x.subject ORDER BY x.acc ASC))[1] AS weak,
      (array_agg(round(x.acc*100) ORDER BY x.acc ASC))[1] AS weak_pct
    FROM (SELECT a.user_id, q.subject, avg(CASE WHEN a.correct THEN 1.0 ELSE 0 END) AS acc, count(*) n
          FROM public.attempts a JOIN public.questions q ON q.id=a.question_id
          WHERE NOT a.archived GROUP BY a.user_id, q.subject HAVING count(*) >= 5) x
    GROUP BY x.user_id
  ),
  seen AS (SELECT user_id, max(last_seen_at) AS last_seen, count(*) FILTER (WHERE day > current_date-14) AS days14 FROM public.trial_activity GROUP BY user_id),
  jr AS (
    SELECT j.user_id,
      count(DISTINCT (j.created_at AT TIME ZONE 'Asia/Kolkata')::date) FILTER (WHERE j.stage='plans_viewed' AND j.created_at > now()-interval '7 days') AS plan_days7,
      count(*) FILTER (WHERE j.stage='plans_viewed') AS plan_views,
      count(DISTINCT (j.created_at AT TIME ZONE 'Asia/Kolkata')::date) FILTER (WHERE j.stage='plans_viewed') AS plan_days,
      max(j.created_at) FILTER (WHERE j.stage='coupon_page') AS coupon_at,
      max(j.created_at) FILTER (WHERE j.stage IN ('payment_page','payment_opened')) AS checkout_at,
      max(j.created_at) FILTER (WHERE j.stage IN ('payment_failed','payment_cancelled')) AS failed_at,
      max(j.created_at) AS last_at,
      (array_agg(j.stage ORDER BY j.created_at DESC))[1] AS latest_stage,
      (array_agg(j.plan_id ORDER BY j.created_at DESC) FILTER (WHERE j.plan_id IS NOT NULL))[1] AS last_plan,
      (array_agg(j.months ORDER BY j.created_at DESC) FILTER (WHERE j.plan_id IS NOT NULL))[1] AS last_months,
      (array_agg(j.platform ORDER BY j.created_at DESC))[1] AS platform,
      min(j.created_at) FILTER (WHERE j.stage='plans_viewed') AS first_plan_view_at
    FROM public.purchase_journey j GROUP BY j.user_id
  ),
  pay AS (
    SELECT pr.user_id, count(*) AS attempts,
      (array_agg(pr.status ORDER BY pr.created_at DESC))[1] AS last_status,
      max(pr.created_at) AS last_at,
      max(pr.created_at) FILTER (WHERE pr.status='rejected' OR (pr.status='pending' AND pr.verified_paid_at IS NULL)) AS last_unpaid_at,
      max(pr.verified_paid_at) AS verified_at,
      (array_agg(pr.plan_id ORDER BY pr.created_at DESC))[1] AS last_plan,
      (array_agg(pr.coupon_code ORDER BY pr.created_at DESC))[1] AS last_coupon
    FROM public.payment_requests pr GROUP BY pr.user_id
  ),
  ix AS (
    SELECT i.user_id,
      max(i.created_at) FILTER (WHERE i.channel IN ('call','whatsapp','sms','email')) AS last_contact_at,
      (array_agg(i.disposition ORDER BY i.created_at DESC) FILTER (WHERE i.channel='call'))[1] AS last_call_outcome,
      (array_agg(i.channel ORDER BY i.created_at DESC) FILTER (WHERE i.channel IN ('call','whatsapp','sms','email')))[1] AS last_contact_channel,
      max(i.created_at) FILTER (WHERE i.channel='call') AS last_call_at,
      count(*) FILTER (WHERE i.channel='call' AND i.created_at > now()-interval '30 days') AS calls30,
      count(*) FILTER (WHERE i.channel='call') AS calls,
      count(*) FILTER (WHERE i.channel='call' AND i.disposition='spoke_not_interested') AS declined,
      count(*) FILTER (WHERE i.channel='call' AND i.disposition LIKE 'spoke%') AS connected,
      bool_or('Price' = ANY(i.objections) OR coalesce((i.meta->>'asked_price')::boolean,false)) AS asked_price,
      (array_agg(i.intent ORDER BY i.created_at DESC) FILTER (WHERE i.intent IS NOT NULL))[1] AS last_intent,
      (array_agg(array_to_string(i.objections,'|') ORDER BY i.created_at DESC) FILTER (WHERE cardinality(i.objections)>0))[1] AS last_objections,
      (array_agg(i.notes ORDER BY i.created_at DESC) FILTER (WHERE i.notes IS NOT NULL AND i.notes<>''))[1] AS last_note,
      max(i.created_at) FILTER (WHERE i.channel='call' AND i.disposition IN ('spoke_interested','spoke_needs_time','spoke_not_interested','spoke_wrong_time','spoke_will_buy','parent_answered','busy')) AS last_answered_at,
      count(*) FILTER (WHERE i.channel='extension') AS extensions
    FROM public.sales_interactions i GROUP BY i.user_id
  ),
  streak AS (
    SELECT c.user_id, count(*) AS unanswered
    FROM public.sales_interactions c LEFT JOIN ix ON ix.user_id=c.user_id
    WHERE c.channel='call' AND c.disposition IN ('not_picked','switched_off')
      AND c.created_at > coalesce(ix.last_answered_at,'-infinity'::timestamptz)
    GROUP BY c.user_id
  ),
  tk AS (
    SELECT t.user_id,
      count(*) AS open_tasks,
      count(*) FILTER (WHERE t.due_at < now()) AS overdue,
      (array_agg(jsonb_build_object('id',t.id,'kind',t.kind,'title',t.title,'due_at',t.due_at,'channel',t.channel,'purpose',t.purpose,'template_key',t.template_key,'source',t.source,'owner_id',t.owner_id) ORDER BY t.due_at))[1] AS next_task
    FROM public.sales_tasks t WHERE t.status='open' GROUP BY t.user_id
  ),
  tr AS (SELECT DISTINCT ON (user_id) user_id, status, created_at, updated_at, reviewed_by FROM public.trial_requests ORDER BY user_id, created_at DESC),
  college_pay AS (
    SELECT lower(btrim(p.college)) AS c, count(DISTINCT p.id) AS n
    FROM public.profiles p JOIN paid ON paid.user_id=p.id AND paid.active AND paid.ever_paid
    LEFT JOIN public.sales_leads l ON l.user_id=p.id
    WHERE p.college IS NOT NULL AND btrim(p.college)<>'' AND NOT coalesce(l.is_internal,false)
    GROUP BY 1
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'id', b.id, 'email', b.email, 'full_name', b.full_name,
    'phone', CASE WHEN r='viewer' THEN regexp_replace(coalesce(b.phone,''),'\d(?=\d{2})','•','g') ELSE b.phone END,
    'college', b.college, 'college_state', b.college_state, 'study_year', b.study_year, 'target_exam', b.target_exam,
    'admission_year', b.admission_year, 'city', b.city, 'created_at', b.created_at, 'last_sign_in_at', b.last_sign_in_at,
    'lead', CASE WHEN l.user_id IS NULL THEN NULL ELSE to_jsonb(l) - 'utm' END,
    'trial', CASE WHEN trial.user_id IS NULL THEN NULL ELSE jsonb_build_object('starts_at',trial.starts_at,'ends_at',trial.ends_at,'plan_id',trial.plan_id) END,
    'trial_request', CASE WHEN tr.user_id IS NULL THEN NULL ELSE jsonb_build_object('status',tr.status,'created_at',tr.created_at,'reviewed_at',tr.updated_at,'reviewed_by',tr.reviewed_by) END,
    'paid', jsonb_build_object('active',coalesce(paid.active,false) AND coalesce(paid.ever_paid,false),'granted',coalesce(paid.active,false) AND NOT coalesce(paid.ever_paid,false),'active_plan',paid.active_plan,'active_ends_at',paid.active_ends_at,'ever_paid',coalesce(paid.ever_paid,false),'first_paid_at',paid.first_paid_at,'last_ends_at',paid.last_ends_at),
    'usage', jsonb_build_object('total',coalesce(att.total,0),'correct',coalesce(att.correct,0),'last7',coalesce(att.last7,0),'in_trial',coalesce(att.in_trial,0),'in_trial_correct',coalesce(att.in_trial_correct,0),'first5',coalesce(att.first5,0),'last_attempt_at',att.last_at,'last_seen_at',greatest(att.last_at,seen.last_seen),'days14',greatest(coalesce(att.days14,0),coalesce(seen.days14,0)),'best_subject',subj.best,'weak_subject',subj.weak,'weak_pct',subj.weak_pct),
    'journey', jsonb_build_object('plan_days7',coalesce(jr.plan_days7,0),'plan_views',coalesce(jr.plan_views,0),'plan_days',coalesce(jr.plan_days,0),'coupon_at',jr.coupon_at,'checkout_at',jr.checkout_at,'failed_at',jr.failed_at,'last_at',jr.last_at,'latest_stage',jr.latest_stage,'last_plan',jr.last_plan,'last_months',jr.last_months,'platform',jr.platform),
    'payments', jsonb_build_object('attempts',coalesce(pay.attempts,0),'last_status',pay.last_status,'last_at',pay.last_at,'last_unpaid_at',pay.last_unpaid_at,'verified_at',pay.verified_at,'last_plan',pay.last_plan,'last_coupon',pay.last_coupon),
    'contact', jsonb_build_object('last_contact_at',ix.last_contact_at,'last_contact_channel',ix.last_contact_channel,'last_call_at',ix.last_call_at,'last_call_outcome',ix.last_call_outcome,'calls30',coalesce(ix.calls30,0),'calls',coalesce(ix.calls,0),'connected',coalesce(ix.connected,0),'declined',coalesce(ix.declined,0),'unanswered_streak',coalesce(streak.unanswered,0),'asked_price',coalesce(ix.asked_price,false),'last_intent',ix.last_intent,'last_objections',to_jsonb(string_to_array(coalesce(ix.last_objections,''),'|')),'last_note',ix.last_note),
    'tasks', jsonb_build_object('open',coalesce(tk.open_tasks,0),'overdue',coalesce(tk.overdue,0),'next',tk.next_task),
    'college_paying', coalesce(cp.n,0)
  )), '[]'::jsonb) INTO result
  FROM base b
  LEFT JOIN public.sales_leads l ON l.user_id=b.id
  LEFT JOIN trial ON trial.user_id=b.id
  LEFT JOIN paid ON paid.user_id=b.id
  LEFT JOIN att ON att.user_id=b.id
  LEFT JOIN subj ON subj.user_id=b.id
  LEFT JOIN seen ON seen.user_id=b.id
  LEFT JOIN jr ON jr.user_id=b.id
  LEFT JOIN pay ON pay.user_id=b.id
  LEFT JOIN ix ON ix.user_id=b.id
  LEFT JOIN streak ON streak.user_id=b.id
  LEFT JOIN tk ON tk.user_id=b.id
  LEFT JOIN tr ON tr.user_id=b.id
  LEFT JOIN college_pay cp ON cp.c=lower(btrim(b.college));
  RETURN result;
END $fn$;

-- Everything about one student for the Student 360 view.
CREATE OR REPLACE FUNCTION public.sales_lead_detail(_user uuid)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r text := public.sales_require();
BEGIN
  IF r='caller' AND NOT public.sales_can_touch(_user) THEN RAISE EXCEPTION 'This lead is not assigned to you'; END IF;
  RETURN jsonb_build_object(
    'interactions', coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY i.created_at DESC) FROM (SELECT * FROM public.sales_interactions WHERE user_id=_user ORDER BY created_at DESC LIMIT 300) i),'[]'::jsonb),
    'tasks', coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.due_at DESC) FROM (SELECT * FROM public.sales_tasks WHERE user_id=_user ORDER BY due_at DESC LIMIT 200) t),'[]'::jsonb),
    'journey', coalesce((SELECT jsonb_agg(to_jsonb(j) ORDER BY j.created_at DESC) FROM (SELECT * FROM public.purchase_journey WHERE user_id=_user ORDER BY created_at DESC LIMIT 100) j),'[]'::jsonb),
    'payments', CASE WHEN r='admin' THEN coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.created_at DESC) FROM public.payment_requests p WHERE p.user_id=_user),'[]'::jsonb) ELSE coalesce((SELECT jsonb_agg(jsonb_build_object('id',p.id,'plan_id',p.plan_id,'months',p.months,'status',p.status,'created_at',p.created_at,'verified_paid_at',p.verified_paid_at,'coupon_code',p.coupon_code) ORDER BY p.created_at DESC) FROM public.payment_requests p WHERE p.user_id=_user),'[]'::jsonb) END,
    'subscriptions', coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.created_at DESC) FROM public.subscriptions s WHERE s.user_id=_user),'[]'::jsonb),
    'trial_requests', coalesce((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.created_at DESC) FROM public.trial_requests t WHERE t.user_id=_user),'[]'::jsonb),
    'daily', coalesce((SELECT jsonb_agg(jsonb_build_object('day',d,'n',n) ORDER BY d) FROM (SELECT (created_at AT TIME ZONE 'Asia/Kolkata')::date d, count(*) n FROM public.attempts WHERE user_id=_user AND NOT archived AND created_at > now()-interval '30 days' GROUP BY 1) x),'[]'::jsonb),
    'duplicates_of', coalesce((SELECT jsonb_agg(user_id) FROM public.sales_leads WHERE merged_into=_user),'[]'::jsonb),
    'utm', (SELECT utm FROM public.sales_leads WHERE user_id=_user)
  );
END $fn$;

-- ---------------------------------------------------------------- writes
CREATE OR REPLACE FUNCTION public.sales_update_lead(_user uuid, _patch jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r text := public.sales_require(ARRAY['admin','caller']); k text; allowed text[] := ARRAY[
  'whatsapp','preferred_call_time','exam_target','exam_date','language','decision_maker','budget_note','source','tags','consent_call','consent_whatsapp','consent_source',
  'snoozed_until','snooze_reason','parked_until','price_tolerance_paise','competitor','competitor_price_paise','notes','intent','phone_invalid','do_not_contact','campaign','lost_reason','lost_note'];
  admin_only text[] := ARRAY['owner_id','is_internal','merged_into','referred_by'];
BEGIN
  IF NOT public.sales_can_touch(_user) THEN RAISE EXCEPTION 'This lead is not assigned to you'; END IF;
  PERFORM public.sales_ensure_lead(_user);
  FOR k IN SELECT jsonb_object_keys(_patch) LOOP
    IF k = ANY(admin_only) AND r <> 'admin' THEN RAISE EXCEPTION 'Only admins can change %', k; END IF;
    IF NOT (k = ANY(allowed) OR k = ANY(admin_only)) THEN RAISE EXCEPTION 'Unknown lead field %', k; END IF;
  END LOOP;
  UPDATE public.sales_leads l SET
    whatsapp = CASE WHEN _patch ? 'whatsapp' THEN nullif(_patch->>'whatsapp','') ELSE l.whatsapp END,
    preferred_call_time = CASE WHEN _patch ? 'preferred_call_time' THEN nullif(_patch->>'preferred_call_time','') ELSE l.preferred_call_time END,
    exam_target = CASE WHEN _patch ? 'exam_target' THEN nullif(_patch->>'exam_target','') ELSE l.exam_target END,
    exam_date = CASE WHEN _patch ? 'exam_date' THEN nullif(_patch->>'exam_date','')::date ELSE l.exam_date END,
    language = CASE WHEN _patch ? 'language' THEN nullif(_patch->>'language','') ELSE l.language END,
    decision_maker = CASE WHEN _patch ? 'decision_maker' THEN nullif(_patch->>'decision_maker','') ELSE l.decision_maker END,
    budget_note = CASE WHEN _patch ? 'budget_note' THEN nullif(_patch->>'budget_note','') ELSE l.budget_note END,
    source = CASE WHEN _patch ? 'source' THEN nullif(_patch->>'source','') ELSE l.source END,
    tags = CASE WHEN _patch ? 'tags' THEN ARRAY(SELECT jsonb_array_elements_text(_patch->'tags')) ELSE l.tags END,
    consent_call = CASE WHEN _patch ? 'consent_call' THEN (_patch->>'consent_call')::boolean ELSE l.consent_call END,
    consent_whatsapp = CASE WHEN _patch ? 'consent_whatsapp' THEN (_patch->>'consent_whatsapp')::boolean ELSE l.consent_whatsapp END,
    consent_source = CASE WHEN _patch ? 'consent_source' THEN nullif(_patch->>'consent_source','') ELSE l.consent_source END,
    consent_at = CASE WHEN _patch ? 'consent_call' OR _patch ? 'consent_whatsapp' THEN now() ELSE l.consent_at END,
    snoozed_until = CASE WHEN _patch ? 'snoozed_until' THEN nullif(_patch->>'snoozed_until','')::timestamptz ELSE l.snoozed_until END,
    snooze_reason = CASE WHEN _patch ? 'snooze_reason' THEN nullif(_patch->>'snooze_reason','') ELSE l.snooze_reason END,
    parked_until = CASE WHEN _patch ? 'parked_until' THEN nullif(_patch->>'parked_until','')::timestamptz ELSE l.parked_until END,
    price_tolerance_paise = CASE WHEN _patch ? 'price_tolerance_paise' THEN nullif(_patch->>'price_tolerance_paise','')::int ELSE l.price_tolerance_paise END,
    competitor = CASE WHEN _patch ? 'competitor' THEN nullif(_patch->>'competitor','') ELSE l.competitor END,
    competitor_price_paise = CASE WHEN _patch ? 'competitor_price_paise' THEN nullif(_patch->>'competitor_price_paise','')::int ELSE l.competitor_price_paise END,
    notes = CASE WHEN _patch ? 'notes' THEN _patch->>'notes' ELSE l.notes END,
    intent = CASE WHEN _patch ? 'intent' THEN nullif(_patch->>'intent','')::smallint ELSE l.intent END,
    phone_invalid = CASE WHEN _patch ? 'phone_invalid' THEN (_patch->>'phone_invalid')::boolean ELSE l.phone_invalid END,
    do_not_contact = CASE WHEN _patch ? 'do_not_contact' THEN (_patch->>'do_not_contact')::boolean ELSE l.do_not_contact END,
    dnc_at = CASE WHEN _patch ? 'do_not_contact' THEN CASE WHEN (_patch->>'do_not_contact')::boolean THEN now() ELSE NULL END ELSE l.dnc_at END,
    campaign = CASE WHEN _patch ? 'campaign' THEN nullif(_patch->>'campaign','') ELSE l.campaign END,
    lost_reason = CASE WHEN _patch ? 'lost_reason' THEN nullif(_patch->>'lost_reason','') ELSE l.lost_reason END,
    lost_note = CASE WHEN _patch ? 'lost_note' THEN nullif(_patch->>'lost_note','') ELSE l.lost_note END,
    owner_id = CASE WHEN _patch ? 'owner_id' THEN nullif(_patch->>'owner_id','')::uuid ELSE l.owner_id END,
    is_internal = CASE WHEN _patch ? 'is_internal' THEN (_patch->>'is_internal')::boolean ELSE l.is_internal END,
    merged_into = CASE WHEN _patch ? 'merged_into' THEN nullif(_patch->>'merged_into','')::uuid ELSE l.merged_into END,
    referred_by = CASE WHEN _patch ? 'referred_by' THEN nullif(_patch->>'referred_by','')::uuid ELSE l.referred_by END,
    updated_at = now(), updated_by = auth.uid()
  WHERE l.user_id=_user;
  IF coalesce((_patch->>'do_not_contact')::boolean,false) OR coalesce((_patch->>'is_internal')::boolean,false) OR (_patch ? 'merged_into' AND nullif(_patch->>'merged_into','') IS NOT NULL) THEN
    UPDATE public.sales_tasks SET status='cancelled', completed_at=now(), completed_by=auth.uid(), notes=coalesce(notes||' · ','')||'Stopped: lead excluded'
    WHERE user_id=_user AND status='open';
  END IF;
  INSERT INTO public.sales_interactions(user_id,actor_id,channel,notes,meta) VALUES(_user,auth.uid(),'system','Lead updated',jsonb_build_object('changed',_patch));
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'update','sales_leads',_user::text,to_jsonb(ARRAY(SELECT jsonb_object_keys(_patch))));
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_assign(_users uuid[], _owner uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE u uuid;
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  IF _owner IS NOT NULL AND public.sales_role(_owner) IS NULL THEN RAISE EXCEPTION 'Owner must be on the sales team'; END IF;
  FOREACH u IN ARRAY _users LOOP
    PERFORM public.sales_ensure_lead(u);
    UPDATE public.sales_leads SET owner_id=_owner, updated_at=now(), updated_by=auth.uid() WHERE user_id=u;
    UPDATE public.sales_tasks SET owner_id=_owner WHERE user_id=u AND status='open';
    INSERT INTO public.sales_interactions(user_id,actor_id,channel,notes,meta) VALUES(u,auth.uid(),'system','Owner changed',jsonb_build_object('owner_id',_owner));
  END LOOP;
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'assign','sales_leads',array_to_string(_users,','),'["owner_id"]');
END $fn$;

-- Move cards on the board. Paid cannot be set by hand; Lost needs a reason.
CREATE OR REPLACE FUNCTION public.sales_move_bucket(_users uuid[], _bucket text, _lost_reason text DEFAULT NULL, _note text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE u uuid; old text;
BEGIN
  PERFORM public.sales_require(ARRAY['admin','caller']);
  IF _bucket NOT IN ('new','not_picked','interested','needs_time','offer_sent','lost') THEN RAISE EXCEPTION 'Paid is set automatically when a verified payment exists'; END IF;
  IF _bucket='lost' AND coalesce(btrim(_lost_reason),'')='' THEN RAISE EXCEPTION 'Choose a lost reason'; END IF;
  FOREACH u IN ARRAY _users LOOP
    IF NOT public.sales_can_touch(u) THEN RAISE EXCEPTION 'A lead is not assigned to you'; END IF;
    PERFORM public.sales_ensure_lead(u);
    SELECT board_bucket INTO old FROM public.sales_leads WHERE user_id=u;
    UPDATE public.sales_leads SET board_bucket=_bucket, bucket_changed_at=now(),
      lost_reason = CASE WHEN _bucket='lost' THEN _lost_reason ELSE lost_reason END,
      lost_note = CASE WHEN _bucket='lost' THEN _note ELSE lost_note END,
      updated_at=now(), updated_by=auth.uid() WHERE user_id=u;
    INSERT INTO public.sales_interactions(user_id,actor_id,channel,notes,meta)
    VALUES(u,auth.uid(),'stage',coalesce(_note,''),jsonb_build_object('from',old,'to',_bucket,'lost_reason',_lost_reason));
  END LOOP;
END $fn$;

-- Log a call / message / note. The client works out the cadence (next attempt, parking) and passes it in.
CREATE OR REPLACE FUNCTION public.sales_log_interaction(_payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE u uuid := (_payload->>'user_id')::uuid; id uuid; t jsonb; lp jsonb := coalesce(_payload->'lead_patch','{}'::jsonb);
  owner uuid;
BEGIN
  PERFORM public.sales_require(ARRAY['admin','caller']);
  IF NOT public.sales_can_touch(u) THEN RAISE EXCEPTION 'This lead is not assigned to you'; END IF;
  PERFORM public.sales_ensure_lead(u);
  IF coalesce(_payload->>'channel','') NOT IN ('call','whatsapp','sms','email','note','offer','payment_link') THEN RAISE EXCEPTION 'Choose a channel'; END IF;
  IF (SELECT do_not_contact FROM public.sales_leads WHERE user_id=u) AND _payload->>'channel' IN ('call','whatsapp','sms','email') AND coalesce(_payload->>'disposition','')<>'do_not_contact' THEN
    RAISE EXCEPTION 'This student asked not to be contacted';
  END IF;
  INSERT INTO public.sales_interactions(user_id,actor_id,channel,disposition,intent,objections,feedback_tags,duration_seconds,script_key,script_version,queue,notes,next_action,next_action_at,meta)
  VALUES(u,auth.uid(),_payload->>'channel',nullif(_payload->>'disposition',''),nullif(_payload->>'intent','')::smallint,
    coalesce(ARRAY(SELECT jsonb_array_elements_text(_payload->'objections')),'{}'),
    coalesce(ARRAY(SELECT jsonb_array_elements_text(_payload->'feedback_tags')),'{}'),
    nullif(_payload->>'duration_seconds','')::int, nullif(_payload->>'script_key',''), nullif(_payload->>'script_version','')::int,
    nullif(_payload->>'queue',''), nullif(_payload->>'notes',''), nullif(_payload->>'next_action',''), nullif(_payload->>'next_action_at','')::timestamptz,
    coalesce(_payload->'meta','{}'::jsonb))
  RETURNING sales_interactions.id INTO id;

  IF nullif(_payload->>'task_id','') IS NOT NULL THEN
    UPDATE public.sales_tasks SET status='done', completed_at=now(), completed_by=auth.uid() WHERE sales_tasks.id=(_payload->>'task_id')::uuid AND user_id=u AND status='open';
  END IF;
  -- A connected call closes any other open call tasks of the same attempt chain.
  IF coalesce(_payload->>'disposition','') LIKE 'spoke%' OR coalesce(_payload->>'disposition','') IN ('do_not_contact','wrong_number','number_invalid') THEN
    UPDATE public.sales_tasks SET status='done', completed_at=now(), completed_by=auth.uid(), notes=coalesce(notes||' · ','')||'Closed by call outcome'
    WHERE user_id=u AND status='open' AND kind IN ('call','callback','update','welcome','activation','expiry','recovery','winback','renewal','campus','follow_up') AND due_at <= now() + interval '12 hours';
  END IF;
  IF _payload->>'disposition' IN ('do_not_contact') THEN
    UPDATE public.sales_tasks SET status='cancelled', completed_at=now(), completed_by=auth.uid() WHERE user_id=u AND status='open';
  END IF;

  SELECT owner_id INTO owner FROM public.sales_leads WHERE user_id=u;
  FOR t IN SELECT * FROM jsonb_array_elements(coalesce(_payload->'tasks','[]'::jsonb)) LOOP
    INSERT INTO public.sales_tasks(user_id,kind,title,purpose,channel,template_key,script_key,due_at,owner_id,priority,source,created_by,notes)
    VALUES(u, coalesce(t->>'kind','follow_up'), coalesce(t->>'title','Follow up'), nullif(t->>'purpose',''), coalesce(t->>'channel','call'),
      nullif(t->>'template_key',''), nullif(t->>'script_key',''), (t->>'due_at')::timestamptz, coalesce(owner, auth.uid()), nullif(t->>'priority',''),
      coalesce(t->>'source','human'), auth.uid(), nullif(t->>'notes',''));
  END LOOP;

  UPDATE public.sales_leads l SET
    intent = coalesce(nullif(_payload->>'intent','')::smallint, l.intent),
    board_bucket = CASE WHEN lp ? 'board_bucket' THEN lp->>'board_bucket' ELSE l.board_bucket END,
    bucket_changed_at = CASE WHEN lp ? 'board_bucket' AND lp->>'board_bucket' IS DISTINCT FROM l.board_bucket THEN now() ELSE l.bucket_changed_at END,
    lost_reason = CASE WHEN lp ? 'lost_reason' THEN lp->>'lost_reason' ELSE l.lost_reason END,
    snoozed_until = CASE WHEN lp ? 'snoozed_until' THEN nullif(lp->>'snoozed_until','')::timestamptz ELSE l.snoozed_until END,
    snooze_reason = CASE WHEN lp ? 'snooze_reason' THEN nullif(lp->>'snooze_reason','') ELSE l.snooze_reason END,
    parked_until = CASE WHEN lp ? 'parked_until' THEN nullif(lp->>'parked_until','')::timestamptz ELSE l.parked_until END,
    phone_invalid = CASE WHEN lp ? 'phone_invalid' THEN (lp->>'phone_invalid')::boolean ELSE l.phone_invalid END,
    do_not_contact = CASE WHEN lp ? 'do_not_contact' THEN (lp->>'do_not_contact')::boolean ELSE l.do_not_contact END,
    dnc_at = CASE WHEN coalesce((lp->>'do_not_contact')::boolean,false) THEN now() ELSE l.dnc_at END,
    price_tolerance_paise = CASE WHEN lp ? 'price_tolerance_paise' THEN nullif(lp->>'price_tolerance_paise','')::int ELSE l.price_tolerance_paise END,
    competitor = CASE WHEN lp ? 'competitor' THEN nullif(lp->>'competitor','') ELSE l.competitor END,
    competitor_price_paise = CASE WHEN lp ? 'competitor_price_paise' THEN nullif(lp->>'competitor_price_paise','')::int ELSE l.competitor_price_paise END,
    decision_maker = CASE WHEN lp ? 'decision_maker' THEN nullif(lp->>'decision_maker','') ELSE l.decision_maker END,
    exam_date = CASE WHEN lp ? 'exam_date' THEN nullif(lp->>'exam_date','')::date ELSE l.exam_date END,
    updated_at = now(), updated_by = auth.uid()
  WHERE l.user_id=u;
  RETURN id;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_save_task(_payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE u uuid := (_payload->>'user_id')::uuid; tid uuid := nullif(_payload->>'id','')::uuid; owner uuid;
BEGIN
  PERFORM public.sales_require(ARRAY['admin','caller']);
  IF tid IS NOT NULL THEN
    SELECT user_id INTO u FROM public.sales_tasks WHERE id=tid;
    IF NOT public.sales_can_touch(u) THEN RAISE EXCEPTION 'This lead is not assigned to you'; END IF;
    UPDATE public.sales_tasks t SET
      due_at = coalesce(nullif(_payload->>'due_at','')::timestamptz, t.due_at),
      status = coalesce(nullif(_payload->>'status',''), t.status),
      title = coalesce(nullif(_payload->>'title',''), t.title),
      purpose = CASE WHEN _payload ? 'purpose' THEN nullif(_payload->>'purpose','') ELSE t.purpose END,
      channel = coalesce(nullif(_payload->>'channel',''), t.channel),
      notes = CASE WHEN _payload ? 'notes' THEN nullif(_payload->>'notes','') ELSE t.notes END,
      owner_id = CASE WHEN _payload ? 'owner_id' AND public.sales_role(auth.uid())='admin' THEN nullif(_payload->>'owner_id','')::uuid ELSE t.owner_id END,
      completed_at = CASE WHEN nullif(_payload->>'status','') IN ('done','cancelled') THEN now() ELSE t.completed_at END,
      completed_by = CASE WHEN nullif(_payload->>'status','') IN ('done','cancelled') THEN auth.uid() ELSE t.completed_by END
    WHERE t.id=tid;
    RETURN tid;
  END IF;
  IF NOT public.sales_can_touch(u) THEN RAISE EXCEPTION 'This lead is not assigned to you'; END IF;
  IF (SELECT do_not_contact FROM public.sales_leads WHERE user_id=u) THEN RAISE EXCEPTION 'This student asked not to be contacted'; END IF;
  IF nullif(_payload->>'due_at','') IS NULL THEN RAISE EXCEPTION 'Choose a date and time'; END IF;
  PERFORM public.sales_ensure_lead(u);
  SELECT owner_id INTO owner FROM public.sales_leads WHERE user_id=u;
  INSERT INTO public.sales_tasks(user_id,kind,title,purpose,channel,template_key,script_key,due_at,owner_id,priority,source,campaign,created_by,notes)
  VALUES(u, coalesce(nullif(_payload->>'kind',''),'callback'), coalesce(nullif(_payload->>'title',''),'Call back'), nullif(_payload->>'purpose',''),
    coalesce(nullif(_payload->>'channel',''),'call'), nullif(_payload->>'template_key',''), nullif(_payload->>'script_key',''),
    (_payload->>'due_at')::timestamptz, coalesce(nullif(_payload->>'owner_id','')::uuid, owner, auth.uid()), nullif(_payload->>'priority',''), 'human',
    nullif(_payload->>'campaign',''), auth.uid(), nullif(_payload->>'notes',''))
  RETURNING id INTO tid;
  RETURN tid;
END $fn$;

-- One earned extension per student, 3–7 days by default, with a reason and a daily target.
CREATE OR REPLACE FUNCTION public.sales_extend_trial(_user uuid, _days integer, _reason text, _daily_target integer)
RETURNS timestamptz LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE cfg jsonb := public.sales_config(); mn int := coalesce((cfg #>> '{trial,extensionMinDays}')::int,3); mx int := coalesce((cfg #>> '{trial,extensionMaxDays}')::int,7);
  lim int := coalesce((cfg #>> '{trial,maxExtensions}')::int,1); s public.subscriptions; used int; new_end timestamptz;
BEGIN
  PERFORM public.sales_require(ARRAY['admin','caller']);
  IF NOT public.sales_can_touch(_user) THEN RAISE EXCEPTION 'This lead is not assigned to you'; END IF;
  IF _days < mn OR _days > mx THEN RAISE EXCEPTION 'Extensions are % to % days', mn, mx; END IF;
  IF coalesce(btrim(_reason),'')='' THEN RAISE EXCEPTION 'Record why the student needs more time'; END IF;
  IF coalesce(_daily_target,0) < 1 THEN RAISE EXCEPTION 'Agree a daily question target with the student'; END IF;
  PERFORM public.sales_ensure_lead(_user);
  SELECT extensions_used INTO used FROM public.sales_leads WHERE user_id=_user FOR UPDATE;
  IF used >= lim THEN RAISE EXCEPTION 'This student already used their trial extension'; END IF;
  SELECT * INTO s FROM public.subscriptions WHERE user_id=_user AND is_trial AND NOT revoked ORDER BY ends_at DESC LIMIT 1 FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No trial to extend'; END IF;
  IF s.ends_at < now() - interval '7 days' THEN RAISE EXCEPTION 'This trial ended more than a week ago'; END IF;
  new_end := greatest(s.ends_at, now()) + make_interval(days=>_days);
  UPDATE public.subscriptions SET ends_at=new_end, allocation_note=coalesce(allocation_note,'')||format(' · Extended %s days: %s', _days, _reason) WHERE id=s.id;
  UPDATE public.sales_leads SET extensions_used=extensions_used+1, updated_at=now(), updated_by=auth.uid() WHERE user_id=_user;
  INSERT INTO public.sales_interactions(user_id,actor_id,channel,notes,meta)
  VALUES(_user,auth.uid(),'extension',_reason,jsonb_build_object('days',_days,'daily_target',_daily_target,'old_end',s.ends_at,'new_end',new_end));
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'extend','subscriptions',s.id::text,'["ends_at"]');
  RETURN new_end;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_save_script(_key text, _kind text, _title text, _situation text, _channel text, _status text, _body jsonb)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE v int;
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  IF _key !~ '^[a-z0-9_-]{2,60}$' THEN RAISE EXCEPTION 'Invalid script key'; END IF;
  SELECT coalesce(max(version),0)+1 INTO v FROM public.sales_scripts WHERE key=_key;
  INSERT INTO public.sales_scripts(key,kind,title,situation,channel,status,version,body,created_by) VALUES(_key,_kind,_title,_situation,_channel,_status,v,_body,auth.uid());
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'save','sales_scripts',_key||' v'||v,'["body"]');
  RETURN v;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_save_settings(_key text, _value jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  INSERT INTO public.sales_settings(key,value,updated_by,updated_at) VALUES(_key,_value,auth.uid(),now())
  ON CONFLICT (key) DO UPDATE SET value=excluded.value, updated_by=excluded.updated_by, updated_at=now();
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'save','sales_settings',_key,'["value"]');
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_save_team_member(_email text, _role text, _name text, _target integer, _hours jsonb, _active boolean)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE u uuid;
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  IF _role NOT IN ('admin','caller','viewer') THEN RAISE EXCEPTION 'Choose a role'; END IF;
  SELECT id INTO u FROM auth.users WHERE lower(email)=lower(btrim(_email));
  IF u IS NULL THEN RAISE EXCEPTION 'No Elixir account uses that email. Ask them to sign in once first.'; END IF;
  INSERT INTO public.sales_team(user_id,role,display_name,daily_call_target,working_hours,active)
  VALUES(u,_role,nullif(btrim(_name),''),coalesce(_target,40),coalesce(_hours,'{}'::jsonb),coalesce(_active,true))
  ON CONFLICT (user_id) DO UPDATE SET role=excluded.role, display_name=excluded.display_name, daily_call_target=excluded.daily_call_target,
    working_hours=excluded.working_hours, active=excluded.active, updated_at=now();
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'save','sales_team',u::text,'["role"]');
  RETURN u;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_team_data()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.sales_require();
  RETURN coalesce((SELECT jsonb_agg(x) FROM (
    SELECT u.id AS user_id, u.email::text AS email, coalesce(t.display_name, p.full_name, split_part(u.email::text,'@',1)) AS name,
      coalesce(t.role, 'admin') AS role, coalesce(t.daily_call_target,40) AS daily_call_target, coalesce(t.working_hours,'{}'::jsonb) AS working_hours,
      coalesce(t.active,true) AS active, t.user_id IS NULL AS implicit_admin
    FROM auth.users u LEFT JOIN public.sales_team t ON t.user_id=u.id LEFT JOIN public.profiles p ON p.id=u.id
    WHERE t.user_id IS NOT NULL OR EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id=u.id AND ur.role='admin')
  ) x),'[]'::jsonb);
END $fn$;

-- Offers: the guardrail runs here so no client can skip it.
CREATE OR REPLACE FUNCTION public.sales_save_offer(_payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE oid uuid := nullif(_payload->>'id','')::uuid; cfg jsonb := public.sales_config();
  floor_panacea int := coalesce((cfg #>> '{pricing,panaceaFloorPaise}')::int, 199900);
  floor_pct int := coalesce((cfg #>> '{pricing,minPercentOfList}')::int, 75);
  dtype text := _payload->>'discount_type'; dval int := coalesce((_payload->>'discount_value')::int,0);
  plans text[] := coalesce(ARRAY(SELECT jsonb_array_elements_text(_payload->'plan_ids')),'{}');
  mons int[] := coalesce(ARRAY(SELECT (jsonb_array_elements_text(_payload->'months'))::int),'{}');
  p record; m int; list int; final int; breach text := NULL; reason text := nullif(btrim(_payload->>'approved_reason'),'');
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  IF dtype IN ('percent','amount','target_price') THEN
    FOR p IN SELECT * FROM public.subscription_plans WHERE enabled AND (cardinality(plans)=0 OR id = ANY(plans)) LOOP
      FOREACH m IN ARRAY (CASE WHEN cardinality(mons)=0 THEN ARRAY[12,24,36] ELSE mons END) LOOP
        list := CASE m WHEN 12 THEN p.price_year WHEN 24 THEN p.price_two_year ELSE p.price_three_year END;
        CONTINUE WHEN list IS NULL OR list <= 0;
        final := CASE dtype WHEN 'percent' THEN round(list*(100-dval)/100.0)::int WHEN 'amount' THEN list-dval ELSE least(dval,list) END;
        IF final < round(list*floor_pct/100.0) OR (p.id='panacea' AND m=12 AND final < floor_panacea) THEN
          breach := format('%s %s months would cost ₹%s', p.name, m, to_char(final/100.0,'FM999,999'));
        END IF;
      END LOOP;
    END LOOP;
  END IF;
  IF breach IS NOT NULL AND reason IS NULL THEN RAISE EXCEPTION 'Guardrail: % — below the allowed floor. Add a written reason to approve it.', breach; END IF;
  IF oid IS NULL THEN
    INSERT INTO public.sales_offers(name,kind,code,plan_ids,months,discount_type,discount_value,audience,audience_value,starts_at,ends_at,seat_limit,one_per_student,combinable,group_min,enabled,approved_reason,approved_by,notes,created_by)
    VALUES(_payload->>'name', coalesce(_payload->>'kind','custom'), upper(btrim(_payload->>'code')), plans, mons, dtype, dval, coalesce(_payload->>'audience','everyone'), nullif(_payload->>'audience_value',''),
      nullif(_payload->>'starts_at','')::timestamptz, nullif(_payload->>'ends_at','')::timestamptz, nullif(_payload->>'seat_limit','')::int,
      coalesce((_payload->>'one_per_student')::boolean,true), coalesce((_payload->>'combinable')::boolean,false), nullif(_payload->>'group_min','')::int,
      coalesce((_payload->>'enabled')::boolean,false), CASE WHEN breach IS NOT NULL THEN reason END, CASE WHEN breach IS NOT NULL THEN auth.uid() END, nullif(_payload->>'notes',''), auth.uid())
    RETURNING id INTO oid;
  ELSE
    UPDATE public.sales_offers SET name=_payload->>'name', kind=coalesce(_payload->>'kind',kind), code=upper(btrim(_payload->>'code')), plan_ids=plans, months=mons,
      discount_type=dtype, discount_value=dval, audience=coalesce(_payload->>'audience','everyone'), audience_value=nullif(_payload->>'audience_value',''),
      starts_at=nullif(_payload->>'starts_at','')::timestamptz, ends_at=nullif(_payload->>'ends_at','')::timestamptz, seat_limit=nullif(_payload->>'seat_limit','')::int,
      one_per_student=coalesce((_payload->>'one_per_student')::boolean,true), combinable=coalesce((_payload->>'combinable')::boolean,false), group_min=nullif(_payload->>'group_min','')::int,
      enabled=coalesce((_payload->>'enabled')::boolean,false), approved_reason=CASE WHEN breach IS NOT NULL THEN reason END, approved_by=CASE WHEN breach IS NOT NULL THEN auth.uid() END,
      notes=nullif(_payload->>'notes',''), updated_at=now()
    WHERE id=oid;
  END IF;
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'save','sales_offers',oid::text,to_jsonb(ARRAY(SELECT jsonb_object_keys(_payload))));
  RETURN oid;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_offers_data()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.sales_require(ARRAY['admin','viewer']);
  RETURN coalesce((SELECT jsonb_agg(to_jsonb(o) || jsonb_build_object(
    'purchases', (SELECT count(*) FROM public.payment_requests pr WHERE pr.coupon_code=o.code AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved')),
    'attempts', (SELECT count(*) FROM public.payment_requests pr WHERE pr.coupon_code=o.code),
    'revenue_paise', (SELECT coalesce(sum(pr.total_paise),0) FROM public.payment_requests pr WHERE pr.coupon_code=o.code AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved')),
    'discount_paise', (SELECT coalesce(sum(pr.discount_amount_paise),0) FROM public.payment_requests pr WHERE pr.coupon_code=o.code AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved')),
    'reached', (SELECT count(DISTINCT j.user_id) FROM public.purchase_journey j WHERE j.stage='coupon_page' AND j.created_at >= coalesce(o.starts_at,o.created_at) AND j.created_at <= coalesce(o.ends_at,now()))
  ) ORDER BY o.created_at) FROM public.sales_offers o), '[]'::jsonb);
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_save_experiment(_payload jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE eid uuid := nullif(_payload->>'id','')::uuid;
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  IF coalesce((_payload->>'delete')::boolean,false) THEN DELETE FROM public.sales_experiments WHERE id=eid; RETURN eid; END IF;
  IF eid IS NULL THEN
    INSERT INTO public.sales_experiments(title,hypothesis,metric,impact,confidence,ease,status,started_on,ended_on,result,created_by)
    VALUES(_payload->>'title',nullif(_payload->>'hypothesis',''),_payload->>'metric',coalesce((_payload->>'impact')::smallint,5),coalesce((_payload->>'confidence')::smallint,5),coalesce((_payload->>'ease')::smallint,5),
      coalesce(_payload->>'status','backlog'),nullif(_payload->>'started_on','')::date,nullif(_payload->>'ended_on','')::date,nullif(_payload->>'result',''),auth.uid()) RETURNING id INTO eid;
  ELSE
    UPDATE public.sales_experiments SET title=_payload->>'title', hypothesis=nullif(_payload->>'hypothesis',''), metric=_payload->>'metric',
      impact=coalesce((_payload->>'impact')::smallint,impact), confidence=coalesce((_payload->>'confidence')::smallint,confidence), ease=coalesce((_payload->>'ease')::smallint,ease),
      status=coalesce(_payload->>'status',status), started_on=nullif(_payload->>'started_on','')::date, ended_on=nullif(_payload->>'ended_on','')::date, result=nullif(_payload->>'result',''), updated_at=now()
    WHERE id=eid;
  END IF;
  RETURN eid;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_save_queue(_name text, _filters jsonb, _delete uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE qid uuid;
BEGIN
  PERFORM public.sales_require(ARRAY['admin','caller']);
  IF _delete IS NOT NULL THEN DELETE FROM public.sales_saved_queues WHERE id=_delete AND (created_by=auth.uid() OR public.sales_role(auth.uid())='admin'); RETURN _delete; END IF;
  INSERT INTO public.sales_saved_queues(name,filters,created_by) VALUES(left(btrim(_name),60),_filters,auth.uid()) RETURNING id INTO qid;
  RETURN qid;
END $fn$;

-- ---------------------------------------------------------------- payments: names, mismatches and recovery
CREATE OR REPLACE FUNCTION public.sales_payments_data()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  RETURN coalesce((SELECT jsonb_agg(x ORDER BY x.created_at DESC) FROM (
    SELECT pr.*, p.full_name, p.phone, p.study_year, p.college, u.email::text AS email,
      CASE pr.months WHEN 12 THEN sp.price_year WHEN 24 THEN sp.price_two_year WHEN 36 THEN sp.price_three_year END AS list_paise,
      (SELECT min(least(sp2.price_year, coalesce(sp2.price_two_year,sp2.price_year))) FROM public.subscription_plans sp2 WHERE sp2.enabled AND sp2.price_year > 0) AS min_plan_paise,
      (SELECT count(*) FROM public.subscriptions s WHERE s.payment_request_id=pr.id) AS linked_subscriptions,
      (SELECT count(*) FROM public.subscriptions s WHERE s.user_id=pr.user_id AND s.plan_id=pr.plan_id AND NOT s.is_trial AND NOT s.revoked AND s.payment_request_id IS NULL AND coalesce(s.amount_paid_paise,0)=0 AND abs(extract(epoch FROM s.created_at - coalesce(pr.verified_paid_at, pr.updated_at))) < 172800) AS zero_value_twins,
      (SELECT jsonb_build_object('state',f.state,'reason',f.reason,'at',f.flagged_at) FROM public.sales_payment_flags f WHERE f.payment_id=pr.id) AS flag,
      coalesce(l.is_internal,false) AS is_internal,
      (SELECT count(*) FROM public.payment_requests x WHERE x.user_id=pr.user_id AND x.created_at <= pr.created_at) AS attempt_number,
      EXISTS (SELECT 1 FROM public.payment_requests y WHERE y.user_id=pr.user_id AND y.created_at > pr.created_at AND (y.verified_paid_at IS NOT NULL OR y.status='approved')) AS later_paid,
      EXISTS (SELECT 1 FROM public.sales_tasks t WHERE t.user_id=pr.user_id AND t.kind='recovery' AND t.created_at >= pr.created_at - interval '1 hour') AS recovery_task
    FROM public.payment_requests pr
    JOIN public.profiles p ON p.id=pr.user_id JOIN auth.users u ON u.id=pr.user_id
    LEFT JOIN public.subscription_plans sp ON sp.id=pr.plan_id
    LEFT JOIN public.sales_leads l ON l.user_id=pr.user_id
  ) x),'[]'::jsonb);
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_flag_payment(_payment uuid, _state text, _reason text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  IF _state IS NULL OR _state='' THEN DELETE FROM public.sales_payment_flags WHERE payment_id=_payment; RETURN; END IF;
  IF _state IN ('refunded','chargeback') AND coalesce(btrim(_reason),'')='' THEN RAISE EXCEPTION 'Record a reason for refunds and chargebacks'; END IF;
  INSERT INTO public.sales_payment_flags(payment_id,state,reason,flagged_by) VALUES(_payment,_state,nullif(_reason,''),auth.uid())
  ON CONFLICT (payment_id) DO UPDATE SET state=excluded.state, reason=excluded.reason, flagged_by=excluded.flagged_by, flagged_at=now();
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'flag','payment_requests',_payment::text,jsonb_build_array(_state));
END $fn$;

-- ---------------------------------------------------------------- reports
CREATE OR REPLACE FUNCTION public.sales_report_data(_from timestamptz, _to timestamptz)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE internal uuid[];
BEGIN
  PERFORM public.sales_require(ARRAY['admin','viewer']);
  SELECT coalesce(array_agg(user_id),'{}') INTO internal FROM public.sales_leads WHERE is_internal OR merged_into IS NOT NULL;
  RETURN jsonb_build_object(
    'internal', to_jsonb(internal),
    'journey', coalesce((SELECT jsonb_agg(jsonb_build_object('u',user_id,'s',stage,'p',plan_id,'m',months,'f',platform,'t',created_at)) FROM public.purchase_journey WHERE created_at BETWEEN _from AND _to),'[]'::jsonb),
    'visits', coalesce((SELECT jsonb_agg(jsonb_build_object('u',user_id,'d',day)) FROM public.trial_activity WHERE day BETWEEN _from::date AND _to::date),'[]'::jsonb),
    'active_days', coalesce((SELECT jsonb_agg(jsonb_build_object('u',user_id,'d',d)) FROM (SELECT DISTINCT user_id,(created_at AT TIME ZONE 'Asia/Kolkata')::date d FROM public.attempts WHERE created_at BETWEEN _from AND _to) x),'[]'::jsonb),
    'payments', coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'u',user_id,'p',plan_id,'m',months,'total',total_paise,'disc',discount_amount_paise,'pct',discount_percent,'coupon',coupon_code,'status',status,'verified',verified_paid_at,'t',created_at)) FROM public.payment_requests WHERE created_at BETWEEN _from - interval '60 days' AND _to),'[]'::jsonb),
    'trials', coalesce((SELECT jsonb_agg(jsonb_build_object('u',s.user_id,'start',s.starts_at,'end',s.ends_at,'first5',(SELECT count(*) FROM public.attempts a WHERE a.user_id=s.user_id AND a.created_at BETWEEN s.starts_at AND s.starts_at+interval '5 days'),'year',p.study_year)) FROM public.subscriptions s JOIN public.profiles p ON p.id=s.user_id WHERE s.is_trial AND NOT s.revoked AND s.starts_at BETWEEN _from - interval '60 days' AND _to),'[]'::jsonb),
    'interactions', coalesce((SELECT jsonb_agg(jsonb_build_object('u',user_id,'a',actor_id,'c',channel,'d',disposition,'i',intent,'o',objections,'k',script_key,'v',script_version,'q',queue,'t',created_at,'m',meta)) FROM public.sales_interactions WHERE created_at BETWEEN _from AND _to AND channel IN ('call','whatsapp','sms','email','extension','offer','payment_link','stage')),'[]'::jsonb),
    'tasks', coalesce((SELECT jsonb_agg(jsonb_build_object('u',user_id,'k',kind,'s',status,'due',due_at,'c',created_at,'done',completed_at,'src',source)) FROM public.sales_tasks WHERE created_at BETWEEN _from AND _to OR due_at BETWEEN _from AND _to),'[]'::jsonb),
    'profiles', coalesce((SELECT jsonb_agg(jsonb_build_object('u',p.id,'y',p.study_year,'c',p.college,'t',p.created_at,'n',p.full_name,'ph',CASE WHEN public.sales_role(auth.uid())='viewer' THEN NULL ELSE p.phone END,'src',l.source,'lost',l.lost_reason,'comp',l.competitor,'cp',l.competitor_price_paise,'tol',l.price_tolerance_paise)) FROM public.profiles p LEFT JOIN public.sales_leads l ON l.user_id=p.id),'[]'::jsonb),
    'price_changes', coalesce((SELECT jsonb_agg(to_jsonb(c) ORDER BY c.changed_at) FROM public.sales_price_changes c),'[]'::jsonb)
  );
END $fn$;

-- ---------------------------------------------------------------- pricing card, archive, price change log
CREATE OR REPLACE FUNCTION public.sales_log_price_change()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NEW.price_year IS DISTINCT FROM OLD.price_year THEN INSERT INTO public.sales_price_changes(plan_id,months,old_paise,new_paise,changed_by) VALUES(NEW.id,12,OLD.price_year,NEW.price_year,auth.uid()); END IF;
  IF NEW.price_two_year IS DISTINCT FROM OLD.price_two_year THEN INSERT INTO public.sales_price_changes(plan_id,months,old_paise,new_paise,changed_by) VALUES(NEW.id,24,OLD.price_two_year,NEW.price_two_year,auth.uid()); END IF;
  IF NEW.price_three_year IS DISTINCT FROM OLD.price_three_year THEN INSERT INTO public.sales_price_changes(plan_id,months,old_paise,new_paise,changed_by) VALUES(NEW.id,36,OLD.price_three_year,NEW.price_three_year,auth.uid()); END IF;
  RETURN NEW;
END $fn$;
DROP TRIGGER IF EXISTS sales_price_change_log ON public.subscription_plans;
CREATE TRIGGER sales_price_change_log AFTER UPDATE ON public.subscription_plans FOR EACH ROW EXECUTE FUNCTION public.sales_log_price_change();

CREATE OR REPLACE FUNCTION public.sales_apply_price_card(_card jsonb)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE k text; v jsonb;
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  FOR k, v IN SELECT * FROM jsonb_each(_card) LOOP
    UPDATE public.subscription_plans SET
      price_year = coalesce((v->>'12')::int, price_year),
      price_two_year = coalesce((v->>'24')::int, price_two_year),
      price_three_year = CASE WHEN v ? '36' THEN (v->>'36')::int ELSE price_three_year END,
      updated_at = now()
    WHERE id=k;
  END LOOP;
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'price_card','subscription_plans','card',_card);
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_archive_plan(_plan text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  UPDATE public.subscription_plans SET enabled=false, price_three_year=CASE WHEN coalesce(price_three_year,0)=0 THEN NULL ELSE price_three_year END, updated_at=now() WHERE id=_plan;
  INSERT INTO public.feature_settings(key,label,enabled,updated_by) VALUES('plan_archived_'||_plan,'Archived plan '||_plan,true,auth.uid())
  ON CONFLICT (key) DO UPDATE SET enabled=true, updated_by=auth.uid(), updated_at=now();
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'archive','subscription_plans',_plan,'["enabled"]');
END $fn$;

-- Plan & offer studio numbers: purchases per plan and duration.
CREATE OR REPLACE FUNCTION public.sales_plan_stats()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  PERFORM public.sales_require(ARRAY['admin','viewer']);
  RETURN coalesce((SELECT jsonb_agg(jsonb_build_object('plan_id',plan_id,'months',months,'purchases',n,'revenue_paise',rev)) FROM (
    SELECT pr.plan_id, pr.months, count(*) n, sum(pr.total_paise) rev FROM public.payment_requests pr
    LEFT JOIN public.sales_leads l ON l.user_id=pr.user_id LEFT JOIN public.sales_payment_flags f ON f.payment_id=pr.id
    WHERE (pr.verified_paid_at IS NOT NULL OR pr.status='approved') AND NOT coalesce(l.is_internal,false) AND coalesce(f.state,'') NOT IN ('test','refunded','chargeback')
    GROUP BY 1,2) x),'[]'::jsonb);
END $fn$;

-- ---------------------------------------------------------------- campus & referral
CREATE OR REPLACE FUNCTION public.sales_campus_push(_college text, _users uuid[], _due timestamptz)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE u uuid; n int := 0; camp text := 'campus:'||left(_college,60);
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  FOREACH u IN ARRAY _users LOOP
    PERFORM public.sales_ensure_lead(u);
    CONTINUE WHEN (SELECT do_not_contact OR is_internal FROM public.sales_leads WHERE user_id=u);
    INSERT INTO public.sales_tasks(user_id,kind,title,purpose,channel,due_at,owner_id,priority,source,rule_key,campaign,created_by)
    SELECT u,'campus','Campus push: '||_college,'Campus offer','call',public.sales_next_slot(_due),l.owner_id,'P2','campaign',camp||':'||to_char(now(),'YYYYMMDD'),camp,auth.uid()
    FROM public.sales_leads l WHERE l.user_id=u
    ON CONFLICT DO NOTHING;
    UPDATE public.sales_leads SET campaign=camp WHERE user_id=u;
    n := n + 1;
  END LOOP;
  RETURN n;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_grant_referral(_friend uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE ref uuid; m int := coalesce((public.sales_config() #>> '{referral,rewardMonths}')::int,1); s uuid; done text := '';
BEGIN
  PERFORM public.sales_require(ARRAY['admin']);
  SELECT referred_by INTO ref FROM public.sales_leads WHERE user_id=_friend AND referral_reward_granted_at IS NULL FOR UPDATE;
  IF ref IS NULL THEN RAISE EXCEPTION 'No unrewarded referral for this student'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.payment_requests WHERE user_id=_friend AND (verified_paid_at IS NOT NULL OR status='approved')) THEN RAISE EXCEPTION 'The friend has not paid yet'; END IF;
  FOR s IN SELECT DISTINCT ON (user_id) id FROM public.subscriptions WHERE user_id IN (_friend, ref) AND NOT is_trial AND NOT revoked AND ends_at > now() ORDER BY user_id, ends_at DESC LOOP
    UPDATE public.subscriptions SET ends_at=ends_at+make_interval(months=>m), allocation_note=coalesce(allocation_note,'')||format(' · Referral reward +%s month', m) WHERE id=s;
    done := done || '1';
  END LOOP;
  UPDATE public.sales_leads SET referral_reward_granted_at=now() WHERE user_id=_friend;
  INSERT INTO public.sales_interactions(user_id,actor_id,channel,notes,meta) VALUES(_friend,auth.uid(),'offer','Referral reward granted',jsonb_build_object('referrer',ref,'months',m,'subscriptions_extended',length(done)));
  INSERT INTO public.admin_audit(actor_id,action,entity,record_key,changed_fields) VALUES(auth.uid(),'referral_reward','subscriptions',_friend::text,'["ends_at"]');
  RETURN format('Extended %s subscription(s) by %s month', length(done), m);
END $fn$;

-- ---------------------------------------------------------------- student-facing helpers
CREATE OR REPLACE FUNCTION public.sales_claim_attribution(_source text, _utm jsonb, _ref text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE me uuid := auth.uid(); referrer uuid;
BEGIN
  -- false = not recorded yet (no profile until onboarding finishes); the app tries again later.
  IF me IS NULL THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=me) THEN RETURN false; END IF;
  PERFORM public.sales_ensure_lead(me);
  IF nullif(btrim(_ref),'') IS NOT NULL THEN
    SELECT user_id INTO referrer FROM public.sales_leads WHERE referral_code=upper(btrim(_ref));
  END IF;
  UPDATE public.sales_leads SET
    source = coalesce(source, CASE WHEN referrer IS NOT NULL THEN 'referral' ELSE nullif(left(btrim(_source),40),'') END),
    utm = coalesce(utm, CASE WHEN _utm IS NULL OR _utm='{}'::jsonb THEN NULL ELSE _utm END),
    referred_by = coalesce(referred_by, CASE WHEN referrer IS DISTINCT FROM me THEN referrer END)
  WHERE user_id=me;
  RETURN true;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_my_referral()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE me uuid := auth.uid(); code text; paying boolean;
BEGIN
  IF me IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  SELECT EXISTS (SELECT 1 FROM public.payment_requests WHERE user_id=me AND (verified_paid_at IS NOT NULL OR status='approved')) INTO paying;
  IF NOT paying THEN RETURN jsonb_build_object('eligible',false); END IF;
  PERFORM public.sales_ensure_lead(me);
  SELECT referral_code INTO code FROM public.sales_leads WHERE user_id=me;
  IF code IS NULL THEN
    LOOP
      code := upper(substr(regexp_replace(coalesce((SELECT full_name FROM public.profiles WHERE id=me),'ELX'),'[^A-Za-z]','','g')||'XXX',1,4)) || lpad((floor(random()*10000))::int::text,4,'0');
      EXIT WHEN NOT EXISTS (SELECT 1 FROM public.sales_leads WHERE referral_code=code);
    END LOOP;
    UPDATE public.sales_leads SET referral_code=code WHERE user_id=me;
  END IF;
  RETURN jsonb_build_object('eligible',true,'code',code,
    'joined',(SELECT count(*) FROM public.sales_leads WHERE referred_by=me),
    'paid',(SELECT count(*) FROM public.sales_leads l WHERE l.referred_by=me AND EXISTS (SELECT 1 FROM public.payment_requests pr WHERE pr.user_id=l.user_id AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved'))),
    'reward_months', coalesce((public.sales_config() #>> '{referral,rewardMonths}')::int,1));
END $fn$;

CREATE OR REPLACE FUNCTION public.submit_price_survey(_plan text, _too_cheap integer, _bargain integer, _expensive integer, _too_expensive integer, _year text, _parents boolean, _link boolean)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF NOT (_too_cheap <= _bargain AND _bargain <= _expensive AND _expensive <= _too_expensive) THEN RAISE EXCEPTION 'Each price should be the same or higher than the one before'; END IF;
  IF EXISTS (SELECT 1 FROM public.sales_price_survey WHERE user_id=auth.uid() AND plan_id=_plan AND created_at > now()-interval '30 days') THEN RAISE EXCEPTION 'Thanks — you already answered this survey'; END IF;
  INSERT INTO public.sales_price_survey(user_id,plan_id,too_cheap,bargain,expensive,too_expensive,study_year,parents_decide)
  VALUES(CASE WHEN _link THEN auth.uid() END, _plan, _too_cheap, _bargain, _expensive, _too_expensive, nullif(_year,''), _parents);
END $fn$;

-- What the pricing page needs for one student: trial countdown, offers open to them, campus proof.
CREATE OR REPLACE FUNCTION public.sales_pricing_context()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE me uuid := auth.uid(); p public.profiles; t public.subscriptions; n int := 0; threshold int := coalesce((public.sales_config() #>> '{pricing,socialProofMin}')::int,4);
BEGIN
  IF me IS NULL THEN RETURN '{}'::jsonb; END IF;
  SELECT * INTO p FROM public.profiles WHERE id=me;
  SELECT * INTO t FROM public.subscriptions WHERE user_id=me AND is_trial AND NOT revoked ORDER BY ends_at DESC LIMIT 1;
  IF p.college IS NOT NULL AND btrim(p.college)<>'' THEN
    SELECT count(DISTINCT s.user_id) INTO n FROM public.subscriptions s JOIN public.profiles q ON q.id=s.user_id LEFT JOIN public.sales_leads l ON l.user_id=s.user_id
    WHERE lower(btrim(q.college))=lower(btrim(p.college)) AND NOT s.is_trial AND NOT s.revoked AND now() BETWEEN s.starts_at AND s.ends_at
      AND (s.payment_request_id IS NOT NULL OR coalesce(s.amount_paid_paise,0)>0) AND NOT coalesce(l.is_internal,false);
  END IF;
  RETURN jsonb_build_object(
    'show_year', coalesce((public.sales_config() #>> '{pricing,showYearRecommendation}')::boolean, true),
    'show_countdown', coalesce((public.sales_config() #>> '{pricing,showTrialCountdown}')::boolean, true),
    'survey', coalesce((public.sales_config() #>> '{pricing,surveyEnabled}')::boolean, true)
      AND NOT EXISTS (SELECT 1 FROM public.sales_price_survey ps WHERE ps.user_id=me),
    'study_year', p.study_year,
    'college', p.college,
    'college_paying', CASE WHEN n >= threshold THEN n ELSE NULL END,
    'trial_ends_at', CASE WHEN t.id IS NOT NULL AND t.ends_at > now() - interval '2 days' THEN t.ends_at END,
    'questions_done', (SELECT count(*) FROM public.attempts WHERE user_id=me AND NOT archived),
    'offers', coalesce((SELECT jsonb_agg(jsonb_build_object('code',o.code,'name',o.name,'kind',o.kind,'plan_ids',o.plan_ids,'months',o.months,'discount_type',o.discount_type,'discount_value',o.discount_value,
        'ends_at', CASE WHEN o.audience='trial_window' AND t.id IS NOT NULL THEN least(coalesce(o.ends_at,'infinity'::timestamptz), t.ends_at + interval '48 hours') ELSE o.ends_at END))
      FROM public.sales_offers o
      WHERE o.enabled AND o.kind NOT IN ('sprint','referral') AND (o.starts_at IS NULL OR o.starts_at <= now()) AND (o.ends_at IS NULL OR o.ends_at > now())
        AND (o.audience='everyone'
          OR (o.audience='trial' AND t.id IS NOT NULL)
          OR (o.audience='trial_window' AND t.id IS NOT NULL AND t.ends_at BETWEEN now()-interval '48 hours' AND now()+interval '48 hours')
          OR (o.audience='college' AND lower(btrim(p.college))=lower(btrim(o.audience_value)))
          OR (o.audience='year' AND EXISTS (SELECT 1 FROM unnest(string_to_array(o.audience_value,',')) y WHERE p.study_year ILIKE '%'||btrim(y)||'%'))
          OR (o.audience='student' AND o.audience_value=me::text))
        AND (o.seat_limit IS NULL OR (SELECT count(*) FROM public.payment_requests pr WHERE pr.coupon_code=o.code AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved')) < o.seat_limit)
        AND NOT (o.one_per_student AND EXISTS (SELECT 1 FROM public.payment_requests pr WHERE pr.user_id=me AND pr.coupon_code=o.code AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved')))
    ),'[]'::jsonb)
  );
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_set_my_year(_year text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in first'; END IF;
  IF _year NOT IN ('MBBS - First year','MBBS - Second year','MBBS - Third year','MBBS - Fourth year','Housemanship / Internship','Post MBBS') THEN RAISE EXCEPTION 'Choose your year'; END IF;
  UPDATE public.profiles SET study_year=_year, updated_at=now() WHERE id=auth.uid();
END $fn$;

-- ---------------------------------------------------------------- checkout: offers are applied by quote_plan
CREATE OR REPLACE FUNCTION public.quote_plan(_plan text, _months integer, _coupon text DEFAULT ''::text)
 RETURNS TABLE(total_paise integer, discount_percent integer, discount_amount_paise integer)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  p public.subscription_plans;
  c public.discount_coupons;
  o public.sales_offers;
  prof public.profiles;
  amount integer;
  applied_percent integer := 0;
  applied_discount integer := 0;
  _code text := upper(btrim(coalesce(_coupon,'')));
BEGIN
  IF auth.uid() IS NULL OR NOT public.device_session_active() THEN
    RAISE EXCEPTION 'Sign in on an active device to select a plan';
  END IF;
  IF NOT public.feature_enabled('checkout') AND NOT public.has_role(auth.uid(),'admin') THEN
    RAISE EXCEPTION 'Plan purchases are currently disabled';
  END IF;
  SELECT * INTO p FROM public.subscription_plans WHERE id=_plan AND enabled;
  IF NOT FOUND OR _months NOT IN (12,24,36) OR (_months=36 AND p.price_three_year IS NULL) THEN
    RAISE EXCEPTION 'Choose a valid plan and duration';
  END IF;
  amount := CASE _months WHEN 12 THEN p.price_year WHEN 24 THEN p.price_two_year ELSE p.price_three_year END;

  IF _code<>'' AND _code NOT IN ('AIR-PG','NIRMAYACARE') THEN
    SELECT * INTO o FROM public.sales_offers WHERE sales_offers.code=_code AND kind NOT IN ('sprint','referral');
    IF FOUND THEN
      SELECT * INTO prof FROM public.profiles WHERE id=auth.uid();
      IF NOT o.enabled OR (o.starts_at IS NOT NULL AND now() < o.starts_at) OR (o.ends_at IS NOT NULL AND now() > o.ends_at) THEN
        RAISE EXCEPTION 'This offer is not active right now';
      END IF;
      IF cardinality(o.plan_ids) > 0 AND NOT _plan = ANY(o.plan_ids) THEN RAISE EXCEPTION 'This offer does not apply to this plan'; END IF;
      IF cardinality(o.months) > 0 AND NOT _months = ANY(o.months) THEN RAISE EXCEPTION 'This offer does not apply to this duration'; END IF;
      IF o.seat_limit IS NOT NULL AND (SELECT count(*) FROM public.payment_requests pr WHERE pr.coupon_code=o.code AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved')) >= o.seat_limit THEN
        RAISE EXCEPTION 'This offer has been fully claimed';
      END IF;
      IF o.one_per_student AND EXISTS (SELECT 1 FROM public.payment_requests pr WHERE pr.user_id=auth.uid() AND pr.coupon_code=o.code AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved')) THEN
        RAISE EXCEPTION 'You have already used this offer';
      END IF;
      IF NOT coalesce(o.audience='everyone'
        OR (o.audience='trial' AND EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id=auth.uid() AND s.is_trial AND NOT s.revoked))
        OR (o.audience='trial_window' AND EXISTS (SELECT 1 FROM public.subscriptions s WHERE s.user_id=auth.uid() AND s.is_trial AND NOT s.revoked AND s.ends_at BETWEEN now()-interval '48 hours' AND now()+interval '48 hours'))
        OR (o.audience='college' AND lower(btrim(prof.college))=lower(btrim(o.audience_value)))
        OR (o.audience='year' AND EXISTS (SELECT 1 FROM unnest(string_to_array(o.audience_value,',')) y WHERE prof.study_year ILIKE '%'||btrim(y)||'%'))
        OR (o.audience='student' AND o.audience_value=auth.uid()::text), false) THEN
        RAISE EXCEPTION 'This offer is not available on your account';
      END IF;
      IF o.discount_type='percent' THEN
        applied_percent := least(o.discount_value,100);
        applied_discount := amount-round(amount*(100-applied_percent)/100.0)::integer;
      ELSIF o.discount_type='amount' THEN
        applied_discount := least(o.discount_value, greatest(amount-100,0));
      ELSIF o.discount_type='target_price' THEN
        applied_discount := greatest(amount - greatest(o.discount_value,100), 0);
      END IF;
      RETURN QUERY SELECT (amount-applied_discount)::integer, applied_percent, applied_discount;
      RETURN;
    END IF;
    SELECT * INTO c FROM public.discount_coupons
    WHERE discount_coupons.code=_code AND enabled;
    IF NOT FOUND THEN RAISE EXCEPTION 'The coupon you have applied is invalid'; END IF;
    IF c.discount_type='fixed' THEN
      -- Keep the checkout total at least ₹1, as required by the payment provider.
      applied_discount := least(c.discount_amount_paise, greatest(amount-100,0));
    ELSE
      applied_percent := c.percent;
      applied_discount := amount-round(amount*(100-c.percent)/100.0)::integer;
    END IF;
  END IF;
  RETURN QUERY SELECT (amount-applied_discount)::integer, applied_percent, applied_discount;
END $function$;

-- ---------------------------------------------------------------- automation: cadences create tasks, alerts reach the team
CREATE OR REPLACE FUNCTION public.sales_rule_task(_user uuid, _kind text, _title text, _channel text, _template text, _script text, _due timestamptz, _priority text, _key text, _purpose text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE n int;
BEGIN
  PERFORM public.sales_ensure_lead(_user);
  INSERT INTO public.sales_tasks(user_id,kind,title,purpose,channel,template_key,script_key,due_at,owner_id,priority,source,rule_key)
  SELECT _user,_kind,_title,_purpose,_channel,_template,_script,
    CASE WHEN _channel='call' THEN public.sales_next_slot(_due) ELSE public.sales_next_slot(greatest(_due, now())) END,
    l.owner_id,_priority,'rule',_key
  FROM public.sales_leads l
  WHERE l.user_id=_user AND NOT l.do_not_contact AND NOT l.is_internal AND l.merged_into IS NULL AND (l.parked_until IS NULL OR l.parked_until < now() OR _kind IN ('recovery','renewal'))
  ON CONFLICT DO NOTHING;
  GET DIAGNOSTICS n = ROW_COUNT;
  RETURN n;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_alert(_key text, _title text, _message text, _link text, _recipient uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE r uuid; cfg jsonb := public.sales_config(); h int := extract(hour FROM now() AT TIME ZONE 'Asia/Kolkata');
  qs int := coalesce((cfg #>> '{alerts,quietStartHour}')::int, 22); qe int := coalesce((cfg #>> '{alerts,quietEndHour}')::int, 8);
BEGIN
  IF coalesce((cfg #>> '{alerts,enabled}')::boolean, true) = false THEN RETURN; END IF;
  IF (qs > qe AND (h >= qs OR h < qe)) OR (qs < qe AND h >= qs AND h < qe) THEN RETURN; END IF;
  INSERT INTO public.sales_alert_log(key) VALUES(_key) ON CONFLICT DO NOTHING;
  IF NOT FOUND THEN RETURN; END IF;
  FOR r IN
    SELECT x.uid FROM (
      SELECT ur.user_id AS uid FROM public.user_roles ur WHERE ur.role='admin'
      UNION SELECT t.user_id FROM public.sales_team t WHERE t.active AND t.role IN ('admin','caller')
    ) x WHERE _recipient IS NULL OR x.uid=_recipient
  LOOP
    INSERT INTO public.notifications(created_by,recipient_id,title,message,type,link) VALUES(NULL,r,_title,_message,'alert',_link);
  END LOOP;
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_run_rules()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE cfg jsonb := public.sales_config(); cad jsonb := coalesce(cfg->'cadences','{}'::jsonb); n int := 0; rec record; closed int := 0;
  today date := (now() AT TIME ZONE 'Asia/Kolkata')::date;
BEGIN
  IF auth.uid() IS NOT NULL AND coalesce(public.sales_role(auth.uid()),'') <> 'admin' THEN RAISE EXCEPTION 'Sales admin access required'; END IF;
  INSERT INTO public.sales_leads(user_id) SELECT p.id FROM public.profiles p ON CONFLICT DO NOTHING;

  -- Paid students leave every pre-purchase cadence.
  UPDATE public.sales_tasks t SET status='done', completed_at=now(), notes=coalesce(t.notes||' · ','')||'Closed: student paid'
  WHERE t.status='open' AND t.kind IN ('welcome','activation','expiry','recovery','winback','call','callback','update','campus','follow_up','whatsapp')
    AND coalesce(t.template_key,'') NOT IN ('thank_you','referral_ask','renewal_thanks','renewal_value','renewal_offer')
    AND t.kind <> 'renewal'
    AND EXISTS (SELECT 1 FROM public.payment_requests pr WHERE pr.user_id=t.user_id AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved') AND coalesce(pr.verified_paid_at,pr.updated_at) > t.created_at - interval '1 day');
  GET DIAGNOSTICS closed = ROW_COUNT;

  -- Snoozes that ended come back as a task with their reason.
  FOR rec IN SELECT user_id, snooze_reason, snoozed_until FROM public.sales_leads WHERE snoozed_until IS NOT NULL AND snoozed_until <= now() LOOP
    n := n + public.sales_rule_task(rec.user_id,'callback',coalesce('Snooze ended: '||rec.snooze_reason,'Snooze ended'),'call',NULL,NULL,rec.snoozed_until,'P1','snooze:'||to_char(rec.snoozed_until,'YYYYMMDDHH24MI'),'Snoozed follow-up');
    UPDATE public.sales_leads SET snoozed_until=NULL WHERE user_id=rec.user_id;
  END LOOP;

  FOR rec IN
    SELECT s.id, s.user_id, s.starts_at, s.ends_at,
      (SELECT count(*) FROM public.attempts a WHERE a.user_id=s.user_id AND a.created_at>=s.starts_at AND NOT a.archived) AS used
    FROM public.subscriptions s
    WHERE s.is_trial AND NOT s.revoked AND s.ends_at > now() - interval '10 days'
      AND NOT EXISTS (SELECT 1 FROM public.payment_requests pr WHERE pr.user_id=s.user_id AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved'))
      AND NOT EXISTS (SELECT 1 FROM public.subscriptions x WHERE x.user_id=s.user_id AND NOT x.is_trial AND NOT x.revoked AND now() BETWEEN x.starts_at AND x.ends_at)
  LOOP
    IF coalesce(cad #>> '{welcome,enabled}','true')::boolean AND rec.starts_at > now() - interval '3 days' AND rec.ends_at > now() THEN
      n := n + public.sales_rule_task(rec.user_id,'welcome','Welcome call (trial approved)','call',NULL,'welcome',rec.starts_at,'P1','welcome:'||rec.id,'Welcome');
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','Send Welcome message','whatsapp','welcome',NULL,rec.starts_at,'P1','welcome_wa:'||rec.id,'Welcome');
    END IF;
    IF coalesce(cad #>> '{welcome,enabled}','true')::boolean AND now() >= rec.starts_at + interval '2 days' AND now() < rec.starts_at + interval '4 days' AND rec.used < 10 THEN
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','Day-3 nudge','whatsapp','day3_nudge',NULL,now(),'P2','day3:'||rec.id,'Habit');
    END IF;
    IF coalesce(cad #>> '{activation,enabled}','true')::boolean AND now() >= rec.starts_at + interval '5 days' AND rec.ends_at > now() AND rec.used < coalesce((cfg #>> '{trial,activationThreshold}')::int,6) THEN
      n := n + public.sales_rule_task(rec.user_id,'activation','Activation rescue call','call',NULL,'activation',now(),'P1','activation:'||rec.id,'Activation rescue');
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','"10 questions" nudge','whatsapp','day3_nudge',NULL,rec.starts_at + interval '6 days','P2','activation_wa:'||rec.id,'Activation');
      n := n + public.sales_rule_task(rec.user_id,'activation','Activation check-in','call',NULL,'activation',rec.starts_at + interval '8 days','P2','activation_d8:'||rec.id,'Activation check-in');
    END IF;
    IF coalesce(cad #>> '{welcome,enabled}','true')::boolean AND now() >= rec.starts_at + interval '7 days' AND now() < rec.starts_at + interval '9 days' AND rec.ends_at > now() THEN
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','Halfway progress message','whatsapp','halfway',NULL,now(),'P2','halfway:'||rec.id,'Show value');
    END IF;
    IF coalesce(cad #>> '{welcome,enabled}','true')::boolean AND now() >= rec.starts_at + interval '9 days' AND rec.ends_at > now() + interval '2 days' AND rec.used >= 30 THEN
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','Plan-fit message','whatsapp','plan_fit',NULL,now(),'P2','planfit:'||rec.id,'Build intent');
    END IF;
    IF coalesce(cad #>> '{expiry,enabled}','true')::boolean AND rec.ends_at > now() AND rec.ends_at <= now() + interval '48 hours' THEN
      n := n + public.sales_rule_task(rec.user_id,'expiry','Trial expiry call (48h left)','call',NULL,'expiry',now(),'P0','expiry48:'||rec.id||':'||to_char(rec.ends_at,'YYYYMMDD'),'Convert');
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','48-hour expiry message','whatsapp','expiry_48h',NULL,now(),'P0','expiry48_wa:'||rec.id||':'||to_char(rec.ends_at,'YYYYMMDD'),'Convert');
    END IF;
    IF coalesce(cad #>> '{expiry,enabled}','true')::boolean AND rec.ends_at > now() AND rec.ends_at <= now() + interval '24 hours' THEN
      n := n + public.sales_rule_task(rec.user_id,'expiry','Trial expiry call (24h left, 2nd attempt)','call',NULL,'expiry',now(),'P0','expiry24:'||rec.id||':'||to_char(rec.ends_at,'YYYYMMDD'),'Convert or extend');
    END IF;
    IF coalesce(cad #>> '{expiry,enabled}','true')::boolean AND (rec.ends_at AT TIME ZONE 'Asia/Kolkata')::date = today AND rec.ends_at > now() THEN
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','Last-day message','whatsapp','last_day',NULL,now(),'P0','lastday:'||rec.id||':'||to_char(rec.ends_at,'YYYYMMDD'),'Last chance');
    END IF;
    IF coalesce(cad #>> '{winback,enabled}','true')::boolean AND rec.ends_at <= now() - interval '3 days' AND rec.ends_at > now() - interval '10 days' THEN
      n := n + public.sales_rule_task(rec.user_id,'winback','Win-back call (trial ended 3 days ago)','call',NULL,'expiry',now(),'P1','winback3:'||rec.id,'Learn / convert');
    END IF;
    IF coalesce(cad #>> '{winback,enabled}','true')::boolean AND rec.ends_at <= now() - interval '7 days' AND rec.ends_at > now() - interval '10 days' THEN
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','Win-back message','whatsapp','win_back',NULL,now(),'P2','winback7:'||rec.id,'Win back');
    END IF;
  END LOOP;

  -- Checkout opened / payment failed: speed to lead, recovery cadence.
  IF coalesce(cad #>> '{recovery,enabled}','true')::boolean THEN
    FOR rec IN
      SELECT j.user_id, max(j.created_at) AS at, bool_or(j.stage IN ('payment_failed','payment_cancelled')) AS failed,
        (array_agg(j.plan_id ORDER BY j.created_at DESC))[1] AS plan_id
      FROM public.purchase_journey j
      WHERE j.stage IN ('payment_page','payment_opened','payment_failed','payment_cancelled') AND j.created_at > now() - interval '72 hours'
      GROUP BY j.user_id
      UNION ALL
      SELECT pr.user_id, max(pr.updated_at), true, (array_agg(pr.plan_id ORDER BY pr.updated_at DESC))[1]
      FROM public.payment_requests pr WHERE pr.status='rejected' AND pr.updated_at > now() - interval '72 hours' GROUP BY pr.user_id
    LOOP
      CONTINUE WHEN EXISTS (SELECT 1 FROM public.payment_requests pr WHERE pr.user_id=rec.user_id AND (pr.verified_paid_at IS NOT NULL OR pr.status='approved') AND coalesce(pr.verified_paid_at,pr.updated_at) >= rec.at - interval '5 minutes');
      CONTINUE WHEN EXISTS (SELECT 1 FROM public.subscriptions x WHERE x.user_id=rec.user_id AND NOT x.is_trial AND NOT x.revoked AND now() BETWEEN x.starts_at AND x.ends_at AND (x.payment_request_id IS NOT NULL OR coalesce(x.amount_paid_paise,0)>0));
      n := n + public.sales_rule_task(rec.user_id,'recovery',CASE WHEN rec.failed THEN 'Checkout recovery: payment failed' ELSE 'Opened checkout — call within 60 min' END,'call',NULL,'recovery',rec.at + interval '60 minutes','P0','recovery:'||to_char(rec.at AT TIME ZONE 'Asia/Kolkata','YYYYMMDD'),'Payment help');
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','Send payment help link','whatsapp','payment_help',NULL,rec.at + interval '10 minutes','P0','recovery_wa:'||to_char(rec.at AT TIME ZONE 'Asia/Kolkata','YYYYMMDD'),'Payment help');
      n := n + public.sales_rule_task(rec.user_id,'recovery','Recovery call (next morning)','call',NULL,'recovery',(date_trunc('day', rec.at AT TIME ZONE 'Asia/Kolkata') + interval '1 day 10 hours') AT TIME ZONE 'Asia/Kolkata','P1','recovery_d1:'||to_char(rec.at AT TIME ZONE 'Asia/Kolkata','YYYYMMDD'),'Payment help');
      n := n + public.sales_rule_task(rec.user_id,'whatsapp','Payment help (72h)','whatsapp','payment_help',NULL,rec.at + interval '72 hours','P2','recovery_72:'||to_char(rec.at AT TIME ZONE 'Asia/Kolkata','YYYYMMDD'),'Payment help');
      PERFORM public.sales_alert('alert:recovery:'||rec.user_id||':'||to_char(rec.at,'YYYYMMDDHH24'),
        CASE WHEN rec.failed THEN 'Payment failed' ELSE 'Checkout opened' END,
        coalesce((SELECT full_name FROM public.profiles WHERE id=rec.user_id),'A student')||CASE WHEN rec.failed THEN ' could not complete payment' ELSE ' opened checkout' END||coalesce(' for '||initcap(rec.plan_id),'')||'. Call within 60 minutes.',
        '/admin?tab=sales_recovery');
    END LOOP;
  END IF;

  -- Post-purchase: thank you, day-3 check-in, day-30 review and referral ask.
  IF coalesce(cad #>> '{post_purchase,enabled}','true')::boolean THEN
    FOR rec IN SELECT pr.id, pr.user_id, coalesce(pr.verified_paid_at, pr.updated_at) AS at FROM public.payment_requests pr
      WHERE (pr.verified_paid_at IS NOT NULL OR pr.status='approved') AND coalesce(pr.verified_paid_at, pr.updated_at) > now() - interval '3 days' LOOP
      n := n + public.sales_rule_task(rec.user_id,'post_purchase','Thank-you + onboarding message','whatsapp','thank_you',NULL,rec.at,'P2','thanks:'||rec.id,'Post-purchase');
      n := n + public.sales_rule_task(rec.user_id,'post_purchase','Day-3 check-in','call',NULL,NULL,rec.at + interval '3 days','P2','thanks_d3:'||rec.id,'Post-purchase');
      n := n + public.sales_rule_task(rec.user_id,'post_purchase','Day-30 review and referral ask','whatsapp','referral_ask',NULL,rec.at + interval '30 days','P3','thanks_d30:'||rec.id,'Post-purchase');
    END LOOP;
  END IF;

  -- Renewals 60/45/30/7 days before the end; lapsed paid users at +7 and +30.
  IF coalesce(cad #>> '{renewal,enabled}','true')::boolean THEN
    FOR rec IN SELECT DISTINCT ON (s.user_id) s.id, s.user_id, s.ends_at FROM public.subscriptions s
      WHERE NOT s.is_trial AND NOT s.revoked AND (s.payment_request_id IS NOT NULL OR coalesce(s.amount_paid_paise,0)>0)
        AND s.ends_at BETWEEN now() - interval '31 days' AND now() + interval '60 days'
      ORDER BY s.user_id, s.ends_at DESC LOOP
      CONTINUE WHEN EXISTS (SELECT 1 FROM public.subscriptions x WHERE x.user_id=rec.user_id AND NOT x.is_trial AND NOT x.revoked AND x.ends_at > rec.ends_at + interval '1 day');
      IF rec.ends_at <= now() + interval '60 days' AND rec.ends_at > now() + interval '45 days' THEN
        n := n + public.sales_rule_task(rec.user_id,'renewal','Renewal: thank-you (60 days)','whatsapp','renewal_thanks',NULL,now(),'P3','renew60:'||rec.id,'Renewal');
      ELSIF rec.ends_at <= now() + interval '45 days' AND rec.ends_at > now() + interval '30 days' THEN
        n := n + public.sales_rule_task(rec.user_id,'renewal','Renewal: value summary (45 days)','whatsapp','renewal_value',NULL,now(),'P2','renew45:'||rec.id,'Renewal');
      ELSIF rec.ends_at <= now() + interval '30 days' AND rec.ends_at > now() + interval '7 days' THEN
        n := n + public.sales_rule_task(rec.user_id,'renewal','Renewal offer call (30 days)','call',NULL,'renewal',now(),'P1','renew30:'||rec.id,'Renewal');
      ELSIF rec.ends_at <= now() + interval '7 days' AND rec.ends_at > now() THEN
        n := n + public.sales_rule_task(rec.user_id,'renewal','Renewal last call (7 days)','call',NULL,'renewal',now(),'P0','renew7:'||rec.id,'Renewal');
      ELSIF rec.ends_at <= now() - interval '7 days' AND rec.ends_at > now() - interval '30 days' THEN
        n := n + public.sales_rule_task(rec.user_id,'winback','Lapsed subscriber win-back (+7)','call',NULL,'renewal',now(),'P1','lapsed7:'||rec.id,'Win back');
      ELSIF rec.ends_at <= now() - interval '30 days' THEN
        n := n + public.sales_rule_task(rec.user_id,'winback','Lapsed subscriber win-back (+30)','whatsapp','win_back',NULL,now(),'P2','lapsed30:'||rec.id,'Win back');
      END IF;
    END LOOP;
  END IF;

  -- Nurture: lost or "not now" leads get one useful message a month.
  IF coalesce(cad #>> '{nurture,enabled}','true')::boolean THEN
    FOR rec IN SELECT user_id FROM public.sales_leads WHERE board_bucket='lost' AND coalesce(bucket_changed_at, updated_at) < now() - interval '30 days' AND NOT do_not_contact LOOP
      n := n + public.sales_rule_task(rec.user_id,'nurture','Monthly nurture message','whatsapp','nurture',NULL,now(),'P3','nurture:'||to_char(now(),'YYYYMM'),'Nurture');
    END LOOP;
  END IF;

  -- Alerts: new trial requests, callbacks due in 15 minutes, P0 tasks past their SLA.
  FOR rec IN SELECT tr.id, p.full_name FROM public.trial_requests tr JOIN public.profiles p ON p.id=tr.user_id WHERE tr.status='pending' AND tr.created_at > now() - interval '1 day' LOOP
    PERFORM public.sales_alert('alert:trial:'||rec.id,'Trial request received',coalesce(rec.full_name,'A student')||' asked for a free trial.','/admin?tab=trials');
  END LOOP;
  FOR rec IN SELECT t.id, t.owner_id, t.title, t.due_at, p.full_name FROM public.sales_tasks t JOIN public.profiles p ON p.id=t.user_id
    WHERE t.status='open' AND t.channel='call' AND t.kind IN ('callback','update') AND t.due_at BETWEEN now() AND now() + interval '15 minutes' LOOP
    PERFORM public.sales_alert('alert:due:'||rec.id,'Callback in 15 minutes',coalesce(rec.full_name,'Student')||': '||rec.title,'/admin?tab=sales_today',rec.owner_id);
  END LOOP;
  FOR rec IN SELECT t.id, t.owner_id, t.title, p.full_name FROM public.sales_tasks t JOIN public.profiles p ON p.id=t.user_id
    WHERE t.status='open' AND t.priority='P0' AND t.channel='call' AND t.due_at < now() - interval '15 minutes' AND t.due_at > now() - interval '2 days' LOOP
    PERFORM public.sales_alert('alert:sla:'||rec.id,'P0 lead untouched',coalesce(rec.full_name,'Student')||' is past the call deadline: '||rec.title,'/admin?tab=sales_today',rec.owner_id);
  END LOOP;

  RETURN jsonb_build_object('tasks_created',n,'tasks_closed',closed,'ran_at',now());
END $fn$;

CREATE OR REPLACE FUNCTION public.sales_daily_digest(_kind text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE d0 timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'; d1 timestamptz := d0 + interval '1 day';
  due int; exp int; p0 int; calls int; conn int; cb int; links int; conv int; rev bigint; untouched int; msg text;
BEGIN
  IF auth.uid() IS NOT NULL AND coalesce(public.sales_role(auth.uid()),'') <> 'admin' THEN RAISE EXCEPTION 'Sales admin access required'; END IF;
  IF _kind='morning' THEN
    SELECT count(*) INTO due FROM public.sales_tasks WHERE status='open' AND due_at < d1;
    SELECT count(*) INTO exp FROM public.subscriptions WHERE is_trial AND NOT revoked AND ends_at BETWEEN now() AND now() + interval '48 hours';
    SELECT count(*) INTO p0 FROM public.sales_tasks WHERE status='open' AND priority='P0';
    msg := format('Today: %s calls and messages due, %s trials expire in 48h, %s P0 tasks.', due, exp, p0);
    IF extract(isodow FROM now() AT TIME ZONE 'Asia/Kolkata') = 1 THEN
      msg := msg || format(' Last week: %s people viewed plans, %s opened checkout, %s paid.',
        (SELECT count(DISTINCT user_id) FROM public.purchase_journey WHERE stage='plans_viewed' AND created_at > now()-interval '7 days'),
        (SELECT count(DISTINCT user_id) FROM public.purchase_journey WHERE stage IN ('payment_page','payment_opened') AND created_at > now()-interval '7 days'),
        (SELECT count(DISTINCT user_id) FROM public.payment_requests WHERE (verified_paid_at IS NOT NULL OR status='approved') AND coalesce(verified_paid_at,updated_at) > now()-interval '7 days'));
    END IF;
    PERFORM public.sales_alert('digest:am:'||to_char(d0,'YYYYMMDD'),'Sales plan for today',msg,'/admin?tab=sales_today');
  ELSE
    SELECT count(*), count(*) FILTER (WHERE disposition LIKE 'spoke%') INTO calls, conn FROM public.sales_interactions WHERE channel='call' AND created_at >= d0;
    SELECT count(*) INTO cb FROM public.sales_tasks WHERE source='human' AND created_at >= d0;
    SELECT count(*) INTO links FROM public.sales_interactions WHERE channel='payment_link' AND created_at >= d0;
    SELECT count(DISTINCT user_id), coalesce(sum(total_paise),0) INTO conv, rev FROM public.payment_requests WHERE (verified_paid_at IS NOT NULL OR status='approved') AND coalesce(verified_paid_at,updated_at) >= d0;
    SELECT count(*) INTO untouched FROM public.sales_tasks WHERE status='open' AND priority='P0' AND due_at < now();
    msg := format('Calls %s (connected %s) · callbacks booked %s · payment links %s · paid %s (₹%s) · P0 still open %s', calls, conn, cb, links, conv, to_char(rev/100.0,'FM9,99,99,999'), untouched);
    PERFORM public.sales_alert('digest:pm:'||to_char(d0,'YYYYMMDD'),'Daily sales report',msg,'/admin?tab=sales_reports');
  END IF;
END $fn$;

REVOKE ALL ON FUNCTION public.sales_run_rules() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sales_daily_digest(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.sales_alert(text,text,text,text,uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.sales_rule_task(uuid,text,text,text,text,text,timestamptz,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sales_run_rules() TO authenticated;
GRANT EXECUTE ON FUNCTION public.sales_daily_digest(text) TO authenticated;

-- ---------------------------------------------------------------- schedules (Asia/Kolkata: rules every 10 minutes, 08:00 and 21:00 digests)
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname='pg_cron') THEN
    PERFORM cron.unschedule(jobid) FROM cron.job WHERE jobname IN ('sales-rules','sales-digest-am','sales-digest-pm');
    PERFORM cron.schedule('sales-rules','*/10 * * * *','SELECT public.sales_run_rules()');
    PERFORM cron.schedule('sales-digest-am','30 2 * * *','SELECT public.sales_daily_digest(''morning'')');
    PERFORM cron.schedule('sales-digest-pm','30 15 * * *','SELECT public.sales_daily_digest(''evening'')');
  END IF;
END $do$;

-- ---------------------------------------------------------------- seeds: one lead row per student, playbook offers (all switched off)
INSERT INTO public.sales_leads(user_id) SELECT id FROM public.profiles ON CONFLICT DO NOTHING;

INSERT INTO public.sales_offers(name,kind,code,plan_ids,months,discount_type,discount_value,audience,seat_limit,one_per_student,enabled,notes)
VALUES
 ('Founding member','founding','FOUNDING50','{panacea}','{12}','target_price',249900,'everyone',50,true,false,'First 50 paying students. Renewal locked at ₹2,499 for 2 years (honour manually at renewal).'),
 ('Trial-expiry offer','trial_expiry','TRIAL300','{}','{12}','amount',30000,'trial_window',NULL,true,false,'₹300 off any 1-year plan from trial day 12 to 48 hours after expiry.'),
 ('Exam Sprint pass','sprint','SPRINT','{panacea}','{}','target_price',179900,'everyone',NULL,true,false,'Panacea until the exam date (max 6 months). Assisted sale: take payment, then allocate the months in Subscriptions.'),
 ('Group / campus','group','GROUP2499','{panacea}','{12}','target_price',249900,'college',NULL,true,false,'Set the college. Show progress toward 4 classmates paying within the window.'),
 ('Referral','referral','REFERRAL','{}','{}','extra_months',1,'everyone',NULL,true,false,'+1 month for both when a referred friend pays. Granted from Campus & referral.')
ON CONFLICT (code) DO NOTHING;
UPDATE public.sales_offers SET group_min=4 WHERE code='GROUP2499' AND group_min IS NULL;
