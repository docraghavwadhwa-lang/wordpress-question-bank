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
    .replace(/\b(marrow[\s_-]*(ed\.?|edition)?[\s_-]*0?8?)\b/gi, "Elixir")
    .replace(/\b(prepladder|prep[\s_-]*ladder)\b/gi, "Elixir")
    .replace(/\b(marrow[\s_-]*qbank|marrow[\s_-]*notes|marrow[\s_-]*app)\b/gi, "Elixir MBBS Library")
    .replace(/@\s*(marrow|prepladder)\b/gi, "@elixir")
    .replace(/\b(marrow|prepladder|cerebellum|dams|bhatia)\b/gi, "Elixir")
    .replace(/\[\s*(marrow|prepladder)\s*\]/gi, "[Elixir]")
    // Source references, page numbers, and PDF names
    .replace(/\[Source\s*\d+[^\]]*\]/gi, "")
    .replace(/\b(source_file|page_start|page_end|chunk_index):?\s*\S+/gi, "")
    .replace(/\b[\w-]+\.pdf\b/gi, "")
    // Credit clinical literature, never internal notes or excerpts
    .replace(/\b(?:the\s+)?(?:provided\s+|curated\s+|available\s+|given\s+|supplied\s+)?(?:mbbs\s+)?(?:study|class|lecture|clinical)\s+notes?(?:\s+excerpts?)?\b/gi, "clinical literature")
    .replace(/\b(?:the\s+)?(?:provided|curated|available|given|supplied)\s+(?:note\s+)?excerpts?\b/gi, "clinical literature")
    .replace(/\b(?:the\s+)?excerpts?\s*(?:#|no\.?\s*)?\d+\b/gi, "clinical literature")
    .replace(/\b(?:the|these|above)\s+excerpts\s+(?:do|does)\s+not\b/gi, "clinical literature does not")
    .replace(/\b(?:the|these|above)\s+excerpts\b/gi, "clinical literature")
    .replace(/\b(?:the\s+)?(?:provided|curated|available|given|supplied)\s+notes\b/gi, "clinical literature")
    .replace(/(^|[.!?]\s+|\n[\s#>*-]*)clinical literature/g, (_m: string, lead: string) => `${lead}Clinical literature`)
    .replace(/\b(?:the\s+)?reference material\b/gi, "clinical literature")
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

// Comprehensive clinical acronym expansion dictionary for MBBS notes
const MEDICAL_ACRONYMS: Record<string, string[]> = {
  "mi": ["myocardial infarction", "acute coronary syndrome", "stemi", "nstemi", "heart attack"],
  "rda": ["recommended daily allowance", "recommended dietary allowance", "daily requirement", "dietary allowance"],
  "stemi": ["st elevation myocardial infarction", "myocardial infarction"],
  "nstemi": ["non st elevation myocardial infarction", "myocardial infarction"],
  "acs": ["acute coronary syndrome", "myocardial infarction"],
  "dka": ["diabetic ketoacidosis"],
  "hhs": ["hyperosmolar hyperglycemic state"],
  "copd": ["chronic obstructive pulmonary disease", "emphysema", "chronic bronchitis"],
  "htn": ["hypertension", "high blood pressure"],
  "dm": ["diabetes mellitus", "diabetes"],
  "t1dm": ["type 1 diabetes mellitus"],
  "t2dm": ["type 2 diabetes mellitus"],
  "sle": ["systemic lupus erythematosus", "lupus"],
  "tb": ["tuberculosis", "tubercular", "mycobacterium"],
  "ckd": ["chronic kidney disease", "chronic renal failure"],
  "aki": ["acute kidney injury", "acute renal failure"],
  "arf": ["acute renal failure", "acute rheumatic fever"],
  "ra": ["rheumatoid arthritis"],
  "oa": ["osteoarthritis"],
  "as": ["ankylosing spondylitis", "aortic stenosis"],
  "csf": ["cerebrospinal fluid"],
  "gcs": ["glasgow coma scale"],
  "ards": ["acute respiratory distress syndrome"],
  "dic": ["disseminated intravascular coagulation"],
  "dvt": ["deep vein thrombosis"],
  "pe": ["pulmonary embolism"],
  "uti": ["urinary tract infection"],
  "gerd": ["gastroesophageal reflux disease"],
  "ibd": ["inflammatory bowel disease", "crohn", "ulcerative colitis"],
  "ibs": ["irritable bowel syndrome"],
  "pcos": ["polycystic ovary syndrome", "pcod"],
  "pid": ["pelvic inflammatory disease"],
  "ecg": ["electrocardiogram", "ekg"],
  "ekg": ["electrocardiogram"],
  "eeg": ["electroencephalogram"],
  "abg": ["arterial blood gas"],
  "lft": ["liver function test"],
  "kft": ["kidney function test", "renal function test"],
  "rft": ["renal function test"],
  "cbc": ["complete blood count", "hemogram"],
  "esr": ["erythrocyte sedimentation rate"],
  "crp": ["c reactive protein"],
  "hba1c": ["glycated hemoglobin", "glycosylated hemoglobin"],
  "tsh": ["thyroid stimulating hormone"],
  "psa": ["prostate specific antigen"],
  "afp": ["alpha fetoprotein"],
  "hcg": ["human chorionic gonadotropin", "bhcg"],
  "sdh": ["subdural hematoma"],
  "edh": ["extradural hematoma"],
  "sah": ["subarachnoid hemorrhage"],
  "ich": ["intracerebral hemorrhage"],
  "tia": ["transient ischemic attack"],
  "cva": ["cerebrovascular accident", "stroke"],
  "cns": ["central nervous system"],
  "pns": ["peripheral nervous system"],
  "cvs": ["cardiovascular system"],
  "git": ["gastrointestinal tract"],
  "fnac": ["fine needle aspiration cytology"],
  "cpap": ["continuous positive airway pressure"],
  "bipap": ["bilevel positive airway pressure"],
  "atls": ["advanced trauma life support"],
  "acls": ["advanced cardiac life support"],
  "bls": ["basic life support"],
  "cpr": ["cardiopulmonary resuscitation"],
  "hiv": ["human immunodeficiency virus", "aids"],
  "aids": ["acquired immunodeficiency syndrome"],
  "hcv": ["hepatitis c virus"],
  "hbv": ["hepatitis b virus"],
  "hav": ["hepatitis a virus"],
  "pud": ["peptic ulcer disease"],
  "cld": ["chronic liver disease"],
  "ors": ["oral rehydration salts", "oral rehydration therapy"],
};

const STOP_WORDS = new Set([
  "what", "is", "the", "of", "in", "for", "how", "why", "when", "where",
  "tell", "me", "about", "give", "can", "you", "please", "with", "from",
  "and", "are", "does", "will", "would", "a", "an", "to", "do", "explain"
]);

// Extract keywords and acronym expansions from user query
function analyzeMedicalQuery(query: string): {
  cleanKeywords: string[];
  expandedTerms: string[];
  searchPhrases: string[];
} {
  const rawTokens = query.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter(Boolean);
  const cleanKeywords = rawTokens.filter((t) => !STOP_WORDS.has(t));
  const expandedTerms: string[] = [];

  for (const token of cleanKeywords) {
    if (MEDICAL_ACRONYMS[token]) {
      expandedTerms.push(...MEDICAL_ACRONYMS[token]);
    }
  }

  // Construct search phrases for full-text search
  const searchPhrases: string[] = [];
  if (expandedTerms.length > 0) {
    const primaryExpansion = expandedTerms[0];
    const nonAcronyms = cleanKeywords.filter((t) => !MEDICAL_ACRONYMS[t]);
    searchPhrases.push(`${primaryExpansion} ${nonAcronyms.join(" ")}`.trim());
    if (expandedTerms[1]) {
      searchPhrases.push(`${expandedTerms[1]} ${nonAcronyms.join(" ")}`.trim());
    }
  }

  return { cleanKeywords, expandedTerms, searchPhrases };
}

// Generate grounded response with free-tier Gemini Flash
async function generateGroundedAnswer(
  query: string,
  chunks: Array<{ subject: string; topic: string; content: string }>,
  apiKey: string
): Promise<string> {
  const models = ["gemini-2.5-flash", "gemini-1.5-flash", "gemini-3.5-flash-lite"];

  // Provide excerpts with strictly subject & topic only (NO source_file, NO page numbers)
  const contextBlocks = chunks
    .map(
      (c, i) =>
        `[Excerpt ${i + 1} | Subject: ${c.subject} | Topic: ${c.topic || "General"}]
${c.content}`
    )
    .join("\n\n---\n\n");

  const systemInstruction = `You are "Elixir AI", the internal MBBS clinical doubt-solving mentor by Nirmaya Care.
CRITICAL GROUNDING RULES:
1. You must answer the student's medical query EXCLUSIVELY using the reference material provided below.
2. Synthesize all clinically relevant facts from the reference material (exact values/RDAs, criteria, classifications, first-line management, clinical features, high-yield points).
3. If the reference material does NOT contain sufficient clinical information to answer the question, clearly state: "This topic is outside my current verified MBBS clinical curriculum scope. Please ask another high-yield medical concept." Do NOT extrapolate, speculate, or draw upon outside medical databases.
4. STRICT NO-SOURCE & NO-BRAND RULE:
   - NEVER select, display, cite, or mention source_file, page_start, page_end, chunk id, PDF filenames, document names, or source locations.
   - NEVER mention "PrepLadder", "Marrow", "DAMS", "Bhatia", "Cerebellum", or any coaching brand name.
   - Refer to the system solely as "Elixir AI" or by the medical Subject and Topic.
   - NEVER say the information comes from "notes", "study notes", "excerpts", "provided material", "context" or "documents". Whenever you need to mention where the information comes from, say it is based on "clinical literature" (e.g. "According to clinical literature, ...").
5. FORMATTING RULES:
   - Format answers as clean, scannable text.
   - Use clear markdown headings (e.g. ### Key Concept, ### Recommended Daily Allowance / Values, ### Management Protocol, ### High-Yield Pearls).
   - Use concise bullet points and comparison markdown tables where appropriate.
   - Absolutely NO images, markdown image syntax (![]()), or HTML <img> tags in your response.`;

  const prompt = `${systemInstruction}

REFERENCE MATERIAL (clinical literature):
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
                temperature: 0.15,
                maxOutputTokens: 1200,
              },
            }),
          }
        );

        if (res.status === 429) {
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
        console.error(`Gemini attempt ${attempt + 1} (${model}) failed:`, err);
        if (attempt === 2) break;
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

    // 2. Multi-tier chunk retrieval with medical acronym and synonym expansion
    let chunks: Array<{ subject: string; topic: string; content: string }> = [];
    const { cleanKeywords, expandedTerms, searchPhrases } = analyzeMedicalQuery(cleanQuery);

    // 2a. First attempt: search_chunks RPC with original query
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
      console.warn("search_chunks RPC original query error:", rpcErr);
    }

    // 2b. Second attempt: search_chunks RPC with expanded phrases (e.g. "myocardial infarction management", "recommended daily allowance calcium")
    if (chunks.length < 3 && searchPhrases.length > 0) {
      for (const phrase of searchPhrases) {
        try {
          const { data: expandedChunks } = await adminClient.rpc("search_chunks", {
            query_text: phrase,
            filter_subject: subjectFilter,
            match_count: 5,
          });

          if (Array.isArray(expandedChunks) && expandedChunks.length > 0) {
            const existingIds = new Set(chunks.map((c) => c.content.slice(0, 50)));
            for (const c of expandedChunks) {
              const snippet = (c.content || "").slice(0, 50);
              if (!existingIds.has(snippet)) {
                chunks.push({
                  subject: c.subject,
                  topic: c.topic || "",
                  content: sanitizeText(c.content || ""),
                });
                existingIds.add(snippet);
              }
            }
          }
        } catch {
          /* continue */
        }
        if (chunks.length >= 5) break;
      }
    }

    // 2c. Third attempt: Direct keyword search on public.chunks without dropping 2-3 letter medical terms
    if (chunks.length === 0) {
      const targetTerms = [...cleanKeywords, ...expandedTerms].filter(Boolean).slice(0, 6);

      if (targetTerms.length > 0) {
        let queryBuilder = adminClient
          .from("chunks")
          .select("subject, topic, content")
          .limit(6);

        if (subjectFilter) {
          queryBuilder = queryBuilder.ilike("subject", subjectFilter);
        }

        const orClauses = targetTerms
          .map((w) => `content.ilike.%${w}%,topic.ilike.%${w}%`)
          .join(",");
        queryBuilder = queryBuilder.or(orClauses);

        const { data: directChunks } = await queryBuilder;
        if (Array.isArray(directChunks) && directChunks.length > 0) {
          chunks = directChunks.map((c: any) => ({
            subject: c.subject,
            topic: c.topic || "",
            content: sanitizeText(c.content || ""),
          }));
        }
      }
    }

    // 3. Grounding Gate: If no relevant chunks exist in public.chunks, return out-of-scope fallback
    if (chunks.length === 0) {
      return new Response(
        JSON.stringify({
          answer:
            "This topic is outside my current verified MBBS clinical curriculum scope. Please ask another high-yield medical concept.",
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
      });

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
