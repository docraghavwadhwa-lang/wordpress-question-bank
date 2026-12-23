-- Focus now earns 1 Drop for every full 15 minutes of a sealed session (was 1 per minute).
-- Sealed vials (+10) and correct quiz answers (+1) are unchanged.
create or replace function public.drops_summary()
returns table (earned integer, spent integer, focus_drops integer, vial_drops integer, answer_drops integer, owned text[], is_pro boolean)
language sql stable security definer set search_path = public as $$
  with f as (
    select coalesce(sum(greatest(0, coalesce(duration_seconds, 0)) / 900), 0)::int as quarters, count(*)::int as vials
    from study_sessions where user_id = auth.uid() and status = 'completed'
  ), a as (
    select count(*)::int as n from attempts where user_id = auth.uid() and correct = true
  ), p as (
    select coalesce(sum(cost), 0)::int as spent, coalesce(array_agg(item), '{}') as owned from drop_purchases where user_id = auth.uid()
  )
  select (f.quarters + f.vials * 10 + a.n)::int, p.spent, f.quarters, f.vials * 10, a.n, p.owned,
    exists (select 1 from subscriptions s where s.user_id = auth.uid() and not coalesce(s.revoked, false)
            and not coalesce(s.is_trial, false) and s.starts_at <= now() and (s.ends_at is null or s.ends_at > now()))
  from f, a, p;
$$;
revoke all on function public.drops_summary() from public, anon;
grant execute on function public.drops_summary() to authenticated;
