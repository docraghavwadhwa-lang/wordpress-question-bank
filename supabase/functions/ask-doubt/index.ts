import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Strict brand and watermark sanitization
// Removes/replaces any coaching brand names (Marrow, PrepLadder, DAMS, Bhatia, Cerebellum, etc.)
// and strips any source locations, file names, or markdown/HTML images.
function sanitizeText(input: string): string {
  if (!input) return "";
  return input
    // Coaching brands
    .replace(/\b(marrow[\s_-]*(ed\.?|edition)?[\s_-]*0?8?)\b/gi, "Elixir Study Notes")
    .replace(/\b(prepladder|prep[\s_-]*ladder)\b/gi, "Elixir")
    .replace(/\b(marrow[\s_-]*qbank|marrow[\s_-]*notes|marrow[\s_-]*app)\b/gi, "Elixir MBBS Library")
    .replace(/@\s*(marrow|prepladder)\b/gi, "@elixir")
    .replace(/\b(marrow|prepladder|cerebellum|dams|bhatia)\b/gi, "Elixir")
    .replace(/\[\s*(marrow|prepladder)\s*\]/gi, "[Elixir Notes]")
    // Source references, page numbers, and PDF names
    .replace(/\[Source\s*\d+[^\]]*\]/gi, "")
    .replace(/\b(source_file|page_start|page_end|chunk_index):?\s*\S+/gi, "")
    .replace(/\b[\w-]+\.pdf\b/gi, "")
    // Markdown & HTML images
    .replace(/!\[.*?\]\(.*?\)/gi, "")
    .replace(/<img[^>]*>/gi, "")
    .trim();
}

// Compute SHA-256 hash in Deno
async function sha256(text: string): Promise<string> {
  const msgUint8 = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", msgUint8);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

// Generate grounded response with free-tier Gemini Flash
async function generateGroundedAnswer(
  query: string,
  chunks: Array<{ subject: string; topic: string; content: string }>,
  apiKey: string
): Promise<string> {
  const models = ["gemini-3-flash-preview", "gemini-2.5-flash"];

  // Provide excerpts with strictly subject & topic only (NO source_file, NO page numbers)
  const contextBlocks = chunks
    .map(
      (c, i) =>
        `[Excerpt ${i + 1} | Subject: ${c.subject} | Topic: ${c.topic || "General"}]\n${c.content}`
    )
    .join("\n\n---\n\n");

  const systemInstruction = `You are "Elixir AI", the internal MBBS doubt-solving mentor by Nirmaya Care.
CRITICAL GROUNDING RULES:
1. You must answer the student's medical query EXCLUSIVELY using the provided study note excerpts below.
2. If the excerpts do NOT contain sufficient clinical information to answer the question, clearly state: "This topic is not available in our notes database. To ensure accuracy, Elixir AI only answers doubts directly backed by our curated notes." Do NOT extrapolate, speculate, or draw upon outside medical databases.
3. STRICT NO-SOURCE & NO-BRAND RULE:
   - NEVER select, display, cite, or mention source_file, page_start, page_end, chunk id, PDF filenames, document names, or source locations.
   - NEVER mention "PrepLadder", "Marrow", "DAMS", "Bhatia", "Cerebellum", or any coaching brand name.
   - Refer to the sources solely as "Elixir Study Notes" or by the medical Subject and Topic.
4. FORMATTING RULES:
   - Format answers as clean, scannable text.
   - Use clear markdown headings (e.g. ### Key Concept, ### Pathophysiology / Clinical Features, ### Diagnosis & Criteria, ### High-Yield Pearls).
   - Use concise bullet points and comparison markdown tables where appropriate.
   - Absolutely NO images, markdown image syntax (![]()), or HTML <img> tags in your response.`;

  const prompt = `${systemInstruction}

CURATED STUDY NOTE EXCERPTS:
${contextBlocks}

STUDENT DOUBT:
${query}

Please provide a clean, scannable, strictly grounded clinical explanation:`;

  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.15, // Low temperature for high grounding fidelity
                maxOutputTokens: 1200,
              },
            }),
          }
        );

        if (res.status === 429) {
          // Free-tier rate limit backoff
          await new Promise((r) => setTimeout(r, 1200 * Math.pow(2, attempt)));
          continue;
        }

        if (!res.ok) {
          const errText = await res.text();
          throw new Error(`Gemini generateContent error (${res.status}): ${errText}`);
        }

        const data = await res.json();
        const candidate = data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (candidate) {
          return sanitizeText(candidate);
        }
      } catch (err) {
        console.error(`Gemini attempt ${attempt + 1} (${model}) failed:`, err); if (attempt === 2) break;
      }
    }
  }

  throw new Error("Elixir AI was unable to generate a response at this moment. Please try again shortly.");
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing authorization header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const geminiApiKey = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_API_KEY") || "";

    if (!geminiApiKey) {
      return new Response(
        JSON.stringify({
          error: "GEMINI_API_KEY is not configured in backend environment variables.",
        }),
        {
          status: 503,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Authenticate user
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user },
      error: userError,
    } = await client.auth.getUser();

    if (userError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const rawQuery = (body?.query || "").trim();
    const subjectFilter = (body?.subject || "").trim() || null;

    if (!rawQuery) {
      return new Response(JSON.stringify({ error: "Query is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const cleanQuery = sanitizeText(rawQuery);
    const normalizedKey = `${cleanQuery.toLowerCase()}|${(subjectFilter || "all").toLowerCase()}`;
    const queryHash = await sha256(normalizedKey);

    const adminClient = createClient(supabaseUrl, supabaseServiceKey);

    // 1. Check doubt_cache
    const { data: cached } = await adminClient
      .from("doubt_cache")
      .select("answer, expires_at")
      .eq("query_hash", queryHash)
      .maybeSingle();

    if (cached && new Date(cached.expires_at) > new Date()) {
      // Async update hit count
      adminClient
        .from("doubt_cache")
        .update({ hit_count: (cached as any).hit_count + 1 })
        .eq("query_hash", queryHash)
        .then();

      return new Response(
        JSON.stringify({
          answer: sanitizeText(cached.answer),
          covered: true,
          cached: true,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // 2. Query public.chunks via search_chunks RPC (PostgreSQL Full-Text Search)
    // Strictly select ONLY subject, topic, and content (NO source_file, NO page_start, NO page_end, NO id)
    let chunks: Array<{ subject: string; topic: string; content: string }> = [];

    try {
      const { data: matchedChunks, error: rpcError } = await adminClient.rpc("search_chunks", {
        query_text: cleanQuery,
        filter_subject: subjectFilter,
        match_count: 5,
      });

      if (!rpcError && Array.isArray(matchedChunks) && matchedChunks.length > 0) {
        chunks = matchedChunks.map((c: any) => ({
          subject: c.subject,
          topic: c.topic || "",
          content: sanitizeText(c.content || ""),
        }));
      }
    } catch (rpcErr) {
      console.warn("search_chunks RPC error, trying direct query on public.chunks:", rpcErr);
    }

    // Fallback: If RPC returned no rows or errored, query public.chunks directly with keyword matching
    if (chunks.length === 0) {
      let queryBuilder = adminClient
        .from("chunks")
        .select("subject, topic, content")
        .limit(5);

      if (subjectFilter) {
        queryBuilder = queryBuilder.ilike("subject", subjectFilter);
      }

      const words = cleanQuery
        .replace(/[^\w\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 3)
        .slice(0, 4);

      if (words.length > 0) {
        const orClauses = words
          .map((w) => `content.ilike.%${w}%,topic.ilike.%${w}%`)
          .join(",");
        queryBuilder = queryBuilder.or(orClauses);
      }

      const { data: directChunks } = await queryBuilder;
      if (Array.isArray(directChunks) && directChunks.length > 0) {
        chunks = directChunks.map((c: any) => ({
          subject: c.subject,
          topic: c.topic || "",
          content: sanitizeText(c.content || ""),
        }));
      }
    }

    // 3. Grounding Gate: If no relevant chunks exist in public.chunks, return out-of-scope fallback
    if (chunks.length === 0) {
      return new Response(
        JSON.stringify({
          answer:
            "This topic is not available in our notes database. To ensure accuracy, Elixir AI only answers doubts directly backed by our curated notes.",
          covered: false,
          cached: false,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // 4. Generate Grounded LLM Response from retrieved public.chunks text
    const rawAnswer = await generateGroundedAnswer(cleanQuery, chunks, geminiApiKey);
    const answer = sanitizeText(rawAnswer);

    // 5. Cache the result for 30 days
    await adminClient
      .from("doubt_cache")
      .insert({
        query_hash: queryHash,
        normalized_query: cleanQuery,
        subject_filter: subjectFilter,
        answer,
        hit_count: 1,
      })
      .catch((e: any) => console.warn("Failed to write to doubt_cache:", e));

    return new Response(
      JSON.stringify({
        answer,
        covered: true,
        cached: false,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err: any) {
    console.error("ask-doubt edge function error:", err);
    return new Response(
      JSON.stringify({
        error: err.message || "An unexpected error occurred while solving your doubt",
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
