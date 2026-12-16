-- Post-exam feedback (one per attempt) and room for whole-explanation sticky notes.
create table if not exists public.test_feedback (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null unique references public.test_attempts(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  test_id text not null,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or length(comment) <= 1000),
  created_at timestamptz not null default now()
);
alter table public.test_feedback enable row level security;
grant select, insert on public.test_feedback to authenticated;
grant all on public.test_feedback to service_role;

drop policy if exists "Own test feedback add" on public.test_feedback;
create policy "Own test feedback add" on public.test_feedback for insert to authenticated
  with check (user_id = auth.uid() and exists (select 1 from public.test_attempts a where a.id = attempt_id and a.user_id = auth.uid()));
drop policy if exists "Own or admin test feedback read" on public.test_feedback;
create policy "Own or admin test feedback read" on public.test_feedback for select to authenticated
  using (user_id = auth.uid() or public.has_role(auth.uid(), 'admin'));

-- A note can now carry a copy of the whole explanation (largest is under 7,000 characters).
alter table public.question_notes drop constraint if exists question_notes_notes_array;
alter table public.question_notes add constraint question_notes_notes_array
  check (jsonb_typeof(notes) = 'array' and jsonb_array_length(notes) <= 30 and octet_length(notes::text) <= 300000);
