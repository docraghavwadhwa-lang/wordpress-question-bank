-- To-do alarms: the time a task should ring in the app.
alter table public.study_todos add column if not exists remind_at timestamptz;
create index if not exists study_todos_remind_idx on public.study_todos (user_id, remind_at) where remind_at is not null and completed = false;
