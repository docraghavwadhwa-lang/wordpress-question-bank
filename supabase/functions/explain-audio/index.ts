// Reads a question explanation aloud with Google's Gemini text-to-speech.
// Returns base64 16-bit PCM (24 kHz, mono); the browser wraps it as WAV and caches it.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const MODELS = ["gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"];
const VOICES = new Set(["Kore", "Charon", "Aoede", "Puck", "Sulafat", "Iapetus"]);
const MAX_CHARS = 1800;

const STYLE =
  "You are an experienced Indian medical professor reading an MCQ explanation to a NEET PG student. " +
  "Speak in a warm, clear, neutral Indian English accent at a calm, measured pace with natural pauses between sentences. " +
  "Pronounce every medical term, drug name, eponym, organism and anatomical word correctly as doctors do. " +
  "Read abbreviations the way clinicians say them (for example 'mg' as milligrams, 'IV' as I-V, 'ECG' as E-C-G). " +
  "Read only the text below, without adding anything:\n\n";

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Please sign in to listen." }, 401);
    const client = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: { user } } = await client.auth.getUser();
    if (!user) return json({ error: "Please sign in to listen." }, 401);

    const apiKey = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_API_KEY") || "";
    if (!apiKey) return json({ error: "Audio is not configured yet." }, 503);

    const body = await req.json().catch(() => ({}));
    const text = String(body?.text ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_CHARS);
    if (!text) return json({ error: "Nothing to read." }, 400);
    const voice = VOICES.has(body?.voice) ? body.voice : "Kore";

    let lastError = "";
    for (const model of MODELS) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: STYLE + text }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
            },
          }),
        },
      );
      if (!res.ok) {
        lastError = `${model}: ${res.status} ${(await res.text()).slice(0, 300)}`;
        console.error("TTS failed", lastError);
        continue;
      }
      const data = await res.json();
      const part = data?.candidates?.[0]?.content?.parts?.find((p: { inlineData?: unknown }) => p.inlineData);
      const audio = part?.inlineData?.data as string | undefined;
      if (audio) {
        const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType ?? "")?.[1] ?? 24000);
        return json({ audio, sampleRate: rate });
      }
      lastError = `${model}: no audio in response`;
    }
    return json({ error: "Couldn't create audio right now.", detail: lastError }, 502);
  } catch (err) {
    console.error(err);
    return json({ error: "Couldn't create audio right now." }, 500);
  }
});
