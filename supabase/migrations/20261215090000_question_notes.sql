-- Personal highlights and sticky notes on Q-bank solutions (owner-only, additive).
CREATE TABLE IF NOT EXISTS public.question_notes (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question_id bigint NOT NULL,
  highlights jsonb NOT NULL DEFAULT '[]'::jsonb,
  notes jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, question_id),
  CONSTRAINT question_notes_highlights_array CHECK (jsonb_typeof(highlights) = 'array' AND jsonb_array_length(highlights) <= 200),
  CONSTRAINT question_notes_notes_array CHECK (jsonb_typeof(notes) = 'array' AND jsonb_array_length(notes) <= 30 AND octet_length(notes::text) <= 40000)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.question_notes TO authenticated;
GRANT ALL ON public.question_notes TO service_role;
ALTER TABLE public.question_notes ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own question notes read" ON public.question_notes;
DROP POLICY IF EXISTS "Own question notes add" ON public.question_notes;
DROP POLICY IF EXISTS "Own question notes edit" ON public.question_notes;
DROP POLICY IF EXISTS "Own question notes remove" ON public.question_notes;
DROP POLICY IF EXISTS "Active account device" ON public.question_notes;
CREATE POLICY "Own question notes read" ON public.question_notes FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Own question notes add" ON public.question_notes FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own question notes edit" ON public.question_notes FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Own question notes remove" ON public.question_notes FOR DELETE TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "Active account device" ON public.question_notes AS RESTRICTIVE FOR ALL TO authenticated USING (public.device_session_active()) WITH CHECK (public.device_session_active());
