-- Test Series: timed mock tests (Tests tab)
CREATE TABLE IF NOT EXISTS public.tests (
  id text PRIMARY KEY,
  title text NOT NULL,
  series text NOT NULL,          -- e.g. "Test Series", "Test Series Mini", "Test Series subject"
  session text NOT NULL,         -- e.g. "2017 - 18"
  sort_order integer NOT NULL DEFAULT 0,
  num_questions integer NOT NULL,
  total_marks integer NOT NULL,
  duration_minutes integer NOT NULL,
  is_free boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.test_questions (
  id text PRIMARY KEY,
  stem text NOT NULL,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,   -- [{label,text,correct}]
  answer text,
  explanation text,
  question_images text[] NOT NULL DEFAULT '{}',
  explanation_images text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS public.test_items (
  test_id text NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  position integer NOT NULL,
  question_id text NOT NULL REFERENCES public.test_questions(id) ON DELETE CASCADE,
  PRIMARY KEY (test_id, position)
);
CREATE INDEX IF NOT EXISTS test_items_question_idx ON public.test_items(question_id);

CREATE TABLE IF NOT EXISTS public.test_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid(),
  test_id text NOT NULL REFERENCES public.tests(id) ON DELETE CASCADE,
  answers jsonb NOT NULL DEFAULT '{}'::jsonb,   -- {position: label}
  correct integer NOT NULL DEFAULT 0,
  wrong integer NOT NULL DEFAULT 0,
  skipped integer NOT NULL DEFAULT 0,
  score integer NOT NULL DEFAULT 0,
  time_taken_seconds integer,
  started_at timestamptz NOT NULL DEFAULT now(),
  submitted_at timestamptz
);
CREATE INDEX IF NOT EXISTS test_attempts_user_idx ON public.test_attempts(user_id, test_id);

-- Paid access: admin, or any active (non-revoked) subscription or trial.
CREATE OR REPLACE FUNCTION public.has_paid_access()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_role(auth.uid(), 'admin') OR EXISTS (
    SELECT 1 FROM public.subscriptions s
    WHERE s.user_id = auth.uid() AND NOT s.revoked AND s.starts_at <= now() AND s.ends_at > now()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_open_test(_test_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.tests t WHERE t.id = _test_id AND t.is_free) OR public.has_paid_access();
$$;

ALTER TABLE public.tests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.test_attempts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Tests list for signed-in users" ON public.tests FOR SELECT TO authenticated USING (true);
CREATE POLICY "Test items when test is open" ON public.test_items FOR SELECT TO authenticated
  USING (public.can_open_test(test_id));
CREATE POLICY "Test questions when a containing test is open" ON public.test_questions FOR SELECT TO authenticated
  USING (public.has_paid_access() OR EXISTS (
    SELECT 1 FROM public.test_items i JOIN public.tests t ON t.id = i.test_id
    WHERE i.question_id = test_questions.id AND t.is_free));
CREATE POLICY "Own test attempts read" ON public.test_attempts FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own test attempts add" ON public.test_attempts FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.can_open_test(test_id));
CREATE POLICY "Own test attempts update" ON public.test_attempts FOR UPDATE TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

GRANT SELECT ON public.tests, public.test_items, public.test_questions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.test_attempts TO authenticated;
REVOKE ALL ON public.tests, public.test_items, public.test_questions, public.test_attempts FROM anon;

-- Public bucket for test question/explanation images (file name = image hash from the source export).
INSERT INTO storage.buckets (id, name, public) VALUES ('test-images', 'test-images', true) ON CONFLICT (id) DO NOTHING;
