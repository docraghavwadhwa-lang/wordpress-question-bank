-- Learning timeline: what the signed-in student did on one day, hour by hour.
-- Returns only the caller's own activity (subject/chapter names and counts, never question text).
create or replace function public.qb_day_activity(p_start timestamptz, p_end timestamptz)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  with me as (select auth.uid() as uid)
  select jsonb_build_object(
    'questions', coalesce((
      select jsonb_agg(row_to_json(x) order by x.first_at)
      from (
        select min(a.created_at) as first_at, max(a.created_at) as last_at,
               q.subject,
               nullif(split_part(q.deck_path, ' > ', 2), '') as chapter,
               count(*)::int as questions,
               count(*) filter (where a.correct)::int as correct,
               coalesce(sum(a.seconds), 0)::int as seconds
        from attempts a join questions q on q.id = a.question_id, me
        where a.user_id = me.uid and a.created_at >= p_start and a.created_at < p_end
        group by date_trunc('hour', a.created_at), q.subject, nullif(split_part(q.deck_path, ' > ', 2), '')
      ) x), '[]'::jsonb),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object('started_at', s.started_at, 'ended_at', s.ended_at, 'subject', s.subject,
               'mode', s.mode, 'seconds', s.duration_seconds, 'status', s.status, 'deep', s.is_deep_focus) order by s.started_at)
      from study_sessions s, me
      where s.user_id = me.uid and s.started_at >= p_start and s.started_at < p_end), '[]'::jsonb),
    'tests', coalesce((
      select jsonb_agg(jsonb_build_object('at', coalesce(t.submitted_at, t.started_at), 'title', coalesce(ts.title, 'Test'),
               'score', t.score, 'correct', t.correct, 'wrong', t.wrong, 'seconds', t.time_taken_seconds) order by coalesce(t.submitted_at, t.started_at))
      from test_attempts t left join tests ts on ts.id = t.test_id, me
      where t.user_id = me.uid and coalesce(t.submitted_at, t.started_at) >= p_start and coalesce(t.submitted_at, t.started_at) < p_end), '[]'::jsonb),
    'blitz', coalesce((
      select jsonb_agg(jsonb_build_object('at', b.created_at, 'score', b.score, 'seconds', b.seconds) order by b.created_at)
      from blitz_results b, me
      where b.user_id = me.uid and b.created_at >= p_start and b.created_at < p_end), '[]'::jsonb)
  );
$$;

revoke all on function public.qb_day_activity(timestamptz, timestamptz) from public, anon;
grant execute on function public.qb_day_activity(timestamptz, timestamptz) to authenticated;
