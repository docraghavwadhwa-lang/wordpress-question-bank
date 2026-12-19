-- Richer to-dos (due date, priority, important, notes, list) and auto-suggestions from learning history.
ALTER TABLE public.study_todos
  ADD COLUMN IF NOT EXISTS due_date date,
  ADD COLUMN IF NOT EXISTS priority smallint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS important boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS notes text,
  ADD COLUMN IF NOT EXISTS list text,
  ADD COLUMN IF NOT EXISTS source text,
  ADD COLUMN IF NOT EXISTS link text;

-- Per-subject learning history for the signed-in user: when last practised, accuracy, open mistakes, bookmarks.
CREATE OR REPLACE FUNCTION public.qb_learning_history()
RETURNS TABLE(subject text, last_at timestamptz, attempts_7d integer, attempted integer, correct integer, mistakes integer, bookmarks integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  with mine as (
    select a.question_id, a.correct, a.created_at
    from attempts a where a.user_id = auth.uid() and not a.archived
  ), latest as (
    select distinct on (question_id) question_id, correct
    from mine order by question_id, created_at desc
  ), per as (
    select q.subject,
      max(m.created_at) as last_at,
      count(*) filter (where m.created_at > now() - interval '7 days')::int as attempts_7d
    from mine m join questions q on q.id = m.question_id
    group by q.subject
  ), lat as (
    select q.subject, count(*)::int as attempted, count(*) filter (where l.correct)::int as correct,
      count(*) filter (where not l.correct)::int as mistakes
    from latest l join questions q on q.id = l.question_id group by q.subject
  ), bm as (
    select q.subject, count(*)::int as bookmarks
    from bookmarks b join questions q on q.id = b.question_id
    where b.user_id = auth.uid() group by q.subject
  )
  select coalesce(per.subject, bm.subject), per.last_at, coalesce(per.attempts_7d,0), coalesce(lat.attempted,0),
    coalesce(lat.correct,0), coalesce(lat.mistakes,0), coalesce(bm.bookmarks,0)
  from per full join bm on bm.subject = per.subject
  left join lat on lat.subject = coalesce(per.subject, bm.subject);
$$;
GRANT EXECUTE ON FUNCTION public.qb_learning_history() TO authenticated;
