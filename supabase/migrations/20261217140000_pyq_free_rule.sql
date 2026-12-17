-- Previous Year Papers live in public.questions under deck_path 'Previous Year Papers > <Subject> > <Paper>'
-- with no deck rows, so they never appear in the subject/chapter lists. Their free samples follow the same
-- rule as the Q-banks: 10% of each subject's papers (at least one), shuffled by the same hash.
CREATE OR REPLACE FUNCTION public.refresh_free_questions()
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $$ begin
  -- 10% of each subject's Q-banks (chapters), shuffled by a hash so there is no visible pattern; at least one per subject.
  update public.decks d set is_free = (r.rn <= greatest(1, floor(r.total*0.10)))
  from (select path, row_number() over(partition by subject order by md5('elixir-free:'||path)) rn, count(*) over(partition by subject) total
        from public.decks where depth = 3) r
  where d.path = r.path;
  update public.decks set is_free = false where depth <> 3 and is_free;
  update public.questions q set is_free = coalesce((select d.is_free from public.decks d where d.path = q.deck_path), false)
  where q.deck_path not like 'Previous Year Papers > %'
    and q.is_free is distinct from coalesce((select d.is_free from public.decks d where d.path = q.deck_path), false);
  -- Previous Year Papers: same 10% rule per subject, over distinct papers.
  update public.questions q set is_free = (p.rn <= greatest(1, floor(p.total*0.10)))
  from (select deck_path, row_number() over(partition by subject order by md5('elixir-free:'||deck_path)) rn, count(*) over(partition by subject) total
        from (select distinct deck_path, subject from public.questions where deck_path like 'Previous Year Papers > %') x) p
  where q.deck_path = p.deck_path and q.is_free is distinct from (p.rn <= greatest(1, floor(p.total*0.10)));
end $$;
