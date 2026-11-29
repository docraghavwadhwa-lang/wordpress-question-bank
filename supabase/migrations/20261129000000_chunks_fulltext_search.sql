-- Migration: Switch Elixir AI to public.chunks table and PostgreSQL full-text search RPC (search_chunks)
-- Replaces pgvector match_study_chunks with fast, zero-embedding PostgreSQL FTS across 19 MBBS subjects.

-- 1. Create public.chunks table if not exists
CREATE TABLE IF NOT EXISTS public.chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject TEXT NOT NULL,
  source_file TEXT,
  chunk_index INT DEFAULT 0,
  page_start INT,
  page_end INT,
  topic TEXT,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- 2. Performance and Full-Text Search Indexes
CREATE INDEX IF NOT EXISTS idx_chunks_subject ON public.chunks(subject);

CREATE INDEX IF NOT EXISTS idx_chunks_fts ON public.chunks USING gin(
  to_tsvector('english', subject || ' ' || coalesce(topic, '') || ' ' || content)
);

-- 3. PostgreSQL Full-Text Search RPC Function
-- Returns matched subject, topic, and content.
-- STRICT SECURITY & PRIVACY: source_file, page_start, and page_end are intentionally NOT returned to clients.
CREATE OR REPLACE FUNCTION public.search_chunks(
  query_text text,
  filter_subject text DEFAULT NULL,
  match_count int DEFAULT 5
)
RETURNS TABLE (
  id UUID,
  subject TEXT,
  topic TEXT,
  content TEXT,
  rank float
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  parsed_query tsquery;
BEGIN
  -- Safely build tsquery using websearch or plain syntax
  BEGIN
    parsed_query := websearch_to_tsquery('english', query_text);
  EXCEPTION WHEN OTHERS THEN
    parsed_query := plainto_tsquery('english', query_text);
  END;

  RETURN QUERY
  SELECT
    c.id,
    c.subject,
    c.topic,
    c.content,
    ts_rank_cd(to_tsvector('english', c.subject || ' ' || coalesce(c.topic, '') || ' ' || c.content), parsed_query)::float AS rank
  FROM public.chunks c
  WHERE (filter_subject IS NULL OR c.subject ILIKE filter_subject)
    AND (
      to_tsvector('english', c.subject || ' ' || coalesce(c.topic, '') || ' ' || c.content) @@ parsed_query
      OR c.content ILIKE '%' || query_text || '%'
      OR (c.topic IS NOT NULL AND c.topic ILIKE '%' || query_text || '%')
    )
  ORDER BY rank DESC, c.chunk_index ASC
  LIMIT match_count;
END;
$$;

-- 4. Row Level Security (RLS)
ALTER TABLE public.chunks ENABLE ROW LEVEL SECURITY;

-- Allow authenticated students to read chunks via RPC or select
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'chunks' AND policyname = 'Allow authenticated read chunks'
  ) THEN
    CREATE POLICY "Allow authenticated read chunks"
      ON public.chunks
      FOR SELECT
      TO authenticated
      USING (true);
  END IF;
END $$;

-- Allow service_role complete access for admin ingestion and maintenance
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'chunks' AND policyname = 'Allow service_role full access chunks'
  ) THEN
    CREATE POLICY "Allow service_role full access chunks"
      ON public.chunks
      FOR ALL
      TO service_role
      USING (true)
      WITH CHECK (true);
  END IF;
END $$;

-- 5. Refresh doubt_cache for the new chunks dataset
CREATE TABLE IF NOT EXISTS public.doubt_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  query_hash TEXT UNIQUE NOT NULL,
  normalized_query TEXT NOT NULL,
  subject_filter TEXT,
  answer TEXT NOT NULL,
  hit_count INT DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now(),
  expires_at TIMESTAMPTZ DEFAULT (now() + interval '30 days')
);

CREATE INDEX IF NOT EXISTS idx_doubt_cache_hash ON public.doubt_cache(query_hash);

-- Clear legacy vector-derived cached entries so only public.chunks answers are served
TRUNCATE TABLE public.doubt_cache;
