// Reads a question explanation aloud with Google's Gemini text-to-speech.
// Every generated clip is saved once to the public "explain-audio" bucket, so any later
// listener (on any device) gets it instantly from storage without generating again.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const MODELS = ["gemini-2.5-flash-preview-tts", "gemini-2.5-pro-preview-tts"];
const VOICES = new Set(["Erinome", "Despina", "Sulafat", "Kore", "Aoede", "Charon", "Puck", "Iapetus"]);
const MAX_CHARS = 1800;
const BUCKET = "explain-audio";
const VERSION = "v4";

const STYLE =
  "Read this NEET PG explanation aloud as a senior Indian woman doctor teaching a student she likes. " +
  "Use a natural, educated Indian English accent (as spoken by doctors in Delhi or Mumbai): soft retroflex consonants, clear vowels, no American or British imitation. " +
  "Speak fluently and smoothly at a relaxed conversational pace, in full flowing sentences — never word by word, never robotic, never rushed. " +
  "Articulate every syllable crisply. Lift your voice slightly on key facts and take a short natural breath at commas and full stops. " +
  "Pronounce medical terms, drug names, eponyms, organisms and anatomy exactly as Indian doctors do. " +
  "Say abbreviations as clinicians say them (for example 'mg' as milligrams, 'IV' as I-V, 'ECG' as E-C-G, 'MI' as M-I). " +
  "Read only the text below, without adding anything:\n\n";

/** Must match audioKey() in src/lib/explain-audio.ts. */
async function audioKey(voice: string, text: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`${VERSION}:${voice}:${text}`),
  );
  return [...new Uint8Array(buf)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 40);
}

function wav(pcm: Uint8Array, sampleRate: number) {
  const out = new Uint8Array(44 + pcm.length);
  const v = new DataView(out.buffer);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  v.setUint32(4, 36 + pcm.length, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, "data");
  v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const auth = req.headers.get("Authorization");
    if (!auth) return json({ error: "Please sign in to listen." }, 401);
    const client = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });

    const body = await req.json().catch(() => ({}));
    const text = String(body?.text ?? "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, MAX_CHARS);
    if (!text) return json({ error: "Nothing to read." }, 400);
    const voice = VOICES.has(body?.voice) ? body.voice : "Erinome";
    const key = await audioKey(voice, text);
    const publicUrl = `${url}/storage/v1/object/public/${BUCKET}/${key}.wav`;

    const [
      {
        data: { user },
      },
      existing,
    ] = await Promise.all([
      client.auth.getUser(),
      fetch(publicUrl, { method: "HEAD" }).catch(() => null),
    ]);
    if (!user) return json({ error: "Please sign in to listen." }, 401);
    if (existing?.ok) return json({ url: publicUrl });

    const apiKey = Deno.env.get("GEMINI_API_KEY") || Deno.env.get("GOOGLE_API_KEY") || "";
    if (!apiKey) return json({ error: "Audio is not configured yet." }, 503);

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
      const part = data?.candidates?.[0]?.content?.parts?.find(
        (p: { inlineData?: unknown }) => p.inlineData,
      );
      const audio = part?.inlineData?.data as string | undefined;
      if (audio) {
        const rate = Number(/rate=(\d+)/.exec(part.inlineData.mimeType ?? "")?.[1] ?? 24000);
        // Save for everyone else; don't make this listener wait for the upload.
        const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
        if (service) {
          const admin = createClient(url, service);
          const pcm = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
          const save = admin.storage
            .from(BUCKET)
            .upload(`${key}.wav`, wav(pcm, rate), {
              contentType: "audio/wav",
              cacheControl: "31536000",
              upsert: true,
            })
            .then(({ error }) => error && console.error("cache upload", error.message));
          // deno-lint-ignore no-explicit-any
          (globalThis as any).EdgeRuntime?.waitUntil?.(save);
        }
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
