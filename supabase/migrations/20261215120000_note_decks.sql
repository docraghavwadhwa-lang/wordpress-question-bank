-- Sticky notes browser on Home: the deck (subject > chapter > topic) of each question the caller has notes on.
-- Returns only the caller's own noted question ids and their public deck path, never question content (additive).
CREATE OR REPLACE FUNCTION public.qb_my_note_decks()
RETURNS TABLE (question_id bigint, deck_path text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT n.question_id, q.deck_path
  FROM public.question_notes n
  JOIN public.questions q ON q.id = n.question_id
  WHERE n.user_id = auth.uid() AND jsonb_array_length(n.notes) > 0;
$$;
REVOKE ALL ON FUNCTION public.qb_my_note_decks() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.qb_my_note_decks() TO authenticated;
