-- Drops: Elixir's reward currency (replaces XP).
-- Earned = 1 Drop per sealed focus minute + 10 per sealed vial + 1 per correct Q-bank answer.
-- Spent = premium vial purchases. Badges and levels unlock from the lifetime earned total.

create table if not exists public.drop_purchases (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  item text not null,
  cost integer not null check (cost >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, item)
);
alter table public.drop_purchases enable row level security;
drop policy if exists "Own drop purchases read" on public.drop_purchases;
create policy "Own drop purchases read" on public.drop_purchases for select to authenticated using (user_id = auth.uid());

alter table public.profiles add column if not exists equipped_vial text;

create or replace function public.drops_summary()
returns table (earned integer, spent integer, focus_drops integer, vial_drops integer, answer_drops integer, owned text[], is_pro boolean)
language sql stable security definer set search_path = public as $$
  with f as (
    select coalesce(sum(greatest(0, coalesce(duration_seconds, 0)) / 60), 0)::int as mins, count(*)::int as vials
    from study_sessions where user_id = auth.uid() and status = 'completed'
  ), a as (
    select count(*)::int as n from attempts where user_id = auth.uid() and correct = true
  ), p as (
    select coalesce(sum(cost), 0)::int as spent, coalesce(array_agg(item), '{}') as owned from drop_purchases where user_id = auth.uid()
  )
  select (f.mins + f.vials * 10 + a.n)::int, p.spent, f.mins, f.vials * 10, a.n, p.owned,
    exists (select 1 from subscriptions s where s.user_id = auth.uid() and not coalesce(s.revoked, false)
            and not coalesce(s.is_trial, false) and s.starts_at <= now() and (s.ends_at is null or s.ends_at > now()))
  from f, a, p;
$$;
revoke all on function public.drops_summary() from public, anon;
grant execute on function public.drops_summary() to authenticated;

-- Premium vial prices live here so the client cannot change them.
create or replace function public.buy_vial(p_item text)
returns integer language plpgsql security definer set search_path = public as $$
declare
  v_cost int;
  v_earned int;
  v_spent int;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  v_cost := case p_item
    when 'aurora' then 300 when 'rose' then 450 when 'emerald' then 600 when 'crimson' then 800
    when 'nebula' then 1200 when 'obsidian' then 1600 when 'prism' then 2200 when 'phoenix' then 3000
    else null end;
  if v_cost is null then raise exception 'Unknown vial'; end if;
  if exists (select 1 from drop_purchases where user_id = auth.uid() and item = p_item) then
    raise exception 'You already own this vial';
  end if;
  select earned, spent into v_earned, v_spent from public.drops_summary();
  if v_earned - v_spent < v_cost then raise exception 'Not enough Drops yet'; end if;
  insert into drop_purchases (user_id, item, cost) values (auth.uid(), p_item, v_cost);
  update profiles set equipped_vial = p_item where id = auth.uid();
  return v_earned - v_spent - v_cost;
end $$;
revoke all on function public.buy_vial(text) from public, anon;
grant execute on function public.buy_vial(text) to authenticated;

-- Equip a vial the user owns (or null for the classic look).
create or replace function public.equip_vial(p_item text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_item is not null and not exists (select 1 from drop_purchases where user_id = auth.uid() and item = p_item) then
    raise exception 'Buy this vial first';
  end if;
  update profiles set equipped_vial = p_item where id = auth.uid();
end $$;
revoke all on function public.equip_vial(text) from public, anon;
grant execute on function public.equip_vial(text) to authenticated;
