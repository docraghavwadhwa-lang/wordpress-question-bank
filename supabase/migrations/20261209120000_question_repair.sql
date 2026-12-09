-- Q-bank repair tools for admins (Admin → Content & Curriculum → Question health).
-- 1. admin_question_scan: read every question in pages, so badly imported ones can be found.
-- 2. admin_recover_questions: split a question whose options swallowed the next question(s)
--    back into separate questions. The original keeps its id (attempts/bookmarks stay linked);
--    recovered questions are inserted right after it in the same chapter.
-- 3. admin_save_question_text: punctuation-only edits; option count and answer are untouched.

CREATE OR REPLACE FUNCTION public.admin_question_scan(_after bigint DEFAULT 0, _limit integer DEFAULT 1000)
RETURNS TABLE(id bigint, subject text, deck_path text, stem text, options jsonb, answer text, explanation text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $fn$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  RETURN QUERY
    SELECT q.id, q.subject, q.deck_path, q.stem, q.options, q.answer, q.explanation
    FROM public.questions q
    WHERE q.id > coalesce(_after, 0)
    ORDER BY q.id
    LIMIT least(greatest(coalesce(_limit, 1000), 1), 1000);
END $fn$;
REVOKE ALL ON FUNCTION public.admin_question_scan(bigint, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_question_scan(bigint, integer) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_question_check(_q jsonb)
RETURNS void LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $fn$
DECLARE html text; n int;
BEGIN
  IF jsonb_typeof(_q->'options') <> 'array' THEN RAISE EXCEPTION 'Options must be a list'; END IF;
  n := jsonb_array_length(_q->'options');
  IF length(btrim(coalesce(_q->>'stem', ''))) NOT BETWEEN 1 AND 100000
     OR length(coalesce(_q->>'explanation', '')) > 200000
     OR n < 2 OR n > 5
     OR coalesce(_q->>'answer', '') NOT IN ('A','B','C','D','E')
     OR ascii(_q->>'answer') - 64 > n
     OR EXISTS (SELECT 1 FROM jsonb_array_elements(_q->'options') o WHERE jsonb_typeof(o) <> 'string' OR btrim(o #>> '{}') = '') THEN
    RAISE EXCEPTION 'Each question needs text, 2 to 5 filled options and an answer letter among them';
  END IF;
  html := concat(_q->>'stem', _q->>'explanation', (_q->'options')::text);
  IF html ~* '<\s*(script|iframe|object|embed|svg|math|form|style|link|meta|base)' OR html ~* '\son[a-z]+\s*=' OR html ~* '(javascript|vbscript|data)\s*:' THEN
    RAISE EXCEPTION 'Executable HTML is not allowed';
  END IF;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_question_check(jsonb) FROM PUBLIC, anon;

CREATE OR REPLACE FUNCTION public.admin_recover_questions(_id bigint, _first jsonb, _recovered jsonb)
RETURNS bigint[] LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE src public.questions; item jsonb; i int := 0; new_id bigint; ids bigint[] := '{}';
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  IF jsonb_typeof(_recovered) <> 'array' OR jsonb_array_length(_recovered) NOT BETWEEN 1 AND 20 THEN
    RAISE EXCEPTION 'Nothing to recover';
  END IF;
  PERFORM public.admin_question_check(_first);
  FOR item IN SELECT * FROM jsonb_array_elements(_recovered) LOOP PERFORM public.admin_question_check(item); END LOOP;

  SELECT * INTO src FROM public.questions WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Question not found'; END IF;

  UPDATE public.questions
     SET stem = _first->>'stem', options = _first->'options', answer = _first->>'answer', explanation = nullif(_first->>'explanation', '')
   WHERE id = _id;

  -- One recovery at a time so new ids never collide.
  PERFORM pg_advisory_xact_lock(hashtext('admin_recover_questions'));
  FOR item IN SELECT * FROM jsonb_array_elements(_recovered) LOOP
    i := i + 1;
    SELECT coalesce(max(id), 0) + 1 INTO new_id FROM public.questions;
    INSERT INTO public.questions(id, deck_path, subject, sort_key, stem, options, answer, explanation, is_free)
    VALUES (new_id, src.deck_path, src.subject, src.sort_key || '~' || lpad(i::text, 2, '0'),
            item->>'stem', item->'options', item->>'answer', nullif(item->>'explanation', ''), src.is_free);
    ids := ids || new_id;
  END LOOP;

  -- The chapter and its parent section/subject each count the recovered questions.
  UPDATE public.decks d SET question_count = d.question_count + i
   WHERE src.deck_path = d.path OR src.deck_path LIKE d.path || ' > %';

  INSERT INTO public.admin_audit(actor_id, action, entity, record_key, changed_fields)
  VALUES (auth.uid(), 'recover', 'questions', _id::text, to_jsonb(ids));
  RETURN ids;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_recover_questions(bigint, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_recover_questions(bigint, jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_save_question_text(_id bigint, _stem text, _options jsonb, _explanation text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $fn$
DECLARE cur public.questions; html text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN RAISE EXCEPTION 'Administrator access required'; END IF;
  SELECT * INTO cur FROM public.questions WHERE id = _id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Question not found'; END IF;
  IF length(btrim(coalesce(_stem, ''))) NOT BETWEEN 1 AND 100000 OR length(coalesce(_explanation, '')) > 200000
     OR jsonb_typeof(_options) <> 'array' OR jsonb_array_length(_options) <> jsonb_array_length(cur.options) THEN
    RAISE EXCEPTION 'Punctuation fixes must keep the same options';
  END IF;
  html := concat(_stem, _explanation, _options::text);
  IF html ~* '<\s*(script|iframe|object|embed|svg|math|form|style|link|meta|base)' OR html ~* '\son[a-z]+\s*=' OR html ~* '(javascript|vbscript|data)\s*:' THEN
    RAISE EXCEPTION 'Executable HTML is not allowed';
  END IF;
  UPDATE public.questions SET stem = _stem, options = _options, explanation = _explanation WHERE id = _id;
  INSERT INTO public.admin_audit(actor_id, action, entity, record_key, changed_fields)
  VALUES (auth.uid(), 'punctuation', 'questions', _id::text, '["stem","options","explanation"]');
END $fn$;
REVOKE ALL ON FUNCTION public.admin_save_question_text(bigint, text, jsonb, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_save_question_text(bigint, text, jsonb, text) TO authenticated;
