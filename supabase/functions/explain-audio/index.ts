// Reads a question explanation aloud with Google's Gemini text-to-speech.
// Every generated clip is saved once to the public "explain-audio" bucket, so any later
// listener (on any device) gets it instantly from storage without generating again.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Expose-Headers": "x-sample-rate",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

// Fastest first. Measured from this project (one sentence): 3.8 Flash-Lite ~2.7 s whole clip and
// ~0.35 s to first sound when streamed; 3.8 Flash ~3.8 s; the old 2.5 Flash took up to 54 s.
const MODELS = [
  "gemini-3.8-flash-tts",
  "gemini-3.8-flash-lite-tts",
  "gemini-3.1-flash-tts-preview",
  "gemini-2.5-flash-preview-tts",
];
const STREAM_MODELS = ["gemini-3.8-flash-lite-tts", "gemini-3.8-flash-tts", "gemini-3.1-flash-tts-preview"];
const VOICES = new Set(["Erinome", "Despina", "Sulafat", "Kore", "Aoede", "Charon", "Puck", "Iapetus"]);
const MAX_CHARS = 1800;
const BUCKET = "explain-audio";
const VERSION = "v5";

const STYLE =
  "Read this NEET PG explanation aloud as a senior Indian woman doctor teaching a student she likes. " +
  "Use a natural, educated Indian English accent (as spoken by doctors in Delhi or Mumbai): soft retroflex consonants, clear vowels, no American or British imitation. " +
  "Speak fluently and smoothly at a relaxed conversational pace, in full flowing sentences — never word by word, never robotic, never rushed. " +
  "Articulate every syllable crisply. Lift your voice slightly on key facts and take a short natural breath at commas and full stops. " +
  "Pronounce medical terms, drug names, eponyms, organisms and anatomy exactly as Indian doctors do. " +
  "Say abbreviations as clinicians say them (for example 'mg' as milligrams, 'IV' as I-V, 'ECG' as E-C-G, 'MI' as M-I). " +
  "Read only the text below, without adding anything:\n\n";

// The 3.x voices read a written instruction aloud, so they are steered with an audio tag instead
// (tested: the tag adds no spoken words). The older 2.5 voice still takes the full instruction.
const TAG = "[clear, warm, fluent Indian English accent, like an Indian woman doctor teaching] ";
const prompt = (model: string, text: string) =>
  (model.startsWith("gemini-2.5") ? STYLE : TAG) + text;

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

/** Raw 16-bit PCM from a returned clip: newer models send a WAV file, older ones bare PCM. */
function pcmOf(b64: string, mime: string): { pcm: Uint8Array; rate: number } {
  const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  let rate = Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000);
  if (/wav/i.test(mime) || String.fromCharCode(...bytes.slice(0, 4)) === "RIFF") {
    const v = new DataView(bytes.buffer);
    rate = v.getUint32(24, true) || rate;
    let o = 12;
    while (o + 8 <= bytes.length) {
      const id = String.fromCharCode(...bytes.slice(o, o + 4));
      const size = v.getUint32(o + 4, true);
      if (id === "data") return { pcm: bytes.slice(o + 8, Math.min(bytes.length, o + 8 + size)), rate };
      o += 8 + size + (size % 2);
    }
    return { pcm: bytes.slice(44), rate };
  }
  return { pcm: bytes, rate };
}

const b64 = (u: Uint8Array) => {
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};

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
    // Wake-up call when an explanation appears, so the first tap doesn't wait for a cold start.
    if (body?.ping) return json({ ok: true });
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

    const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    // Save for everyone else; don't make this listener wait for the upload.
    const saveClip = (pcm: Uint8Array, rate: number) => {
      if (!service || !pcm.length) return;
      const save = createClient(url, service)
        .storage.from(BUCKET)
        .upload(`${key}.wav`, wav(pcm, rate), {
          contentType: "audio/wav",
          cacheControl: "31536000",
          upsert: true,
        })
        .then(({ error }) => error && console.error("cache upload", error.message));
      // deno-lint-ignore no-explicit-any
      (globalThis as any).EdgeRuntime?.waitUntil?.(save);
    };
    const request = (model: string, stream: boolean) =>
      fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:${
          stream ? "streamGenerateContent?alt=sse&" : "generateContent?"
        }key=${apiKey}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt(model, text) }] }],
            generationConfig: {
              responseModalities: ["AUDIO"],
              speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
            },
          }),
        },
      );

    let lastError = "";
    // Streaming: raw 16-bit PCM is passed on the moment it is spoken, so sound starts in well
    // under a second. The finished clip is still saved for everyone.
    if (body?.stream) {
      for (const model of STREAM_MODELS) {
        const res = await request(model, true);
        if (!res.ok || !res.body) {
          lastError = `${model}: ${res.status} ${(await res.text()).slice(0, 300)}`;
          console.error("TTS stream failed", lastError);
          if (res.status === 429) break;
          continue;
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        const parts: Uint8Array[] = [];
        let rate = 24000;
        let buf = "";
        const out = new ReadableStream<Uint8Array>({
          async pull(ctrl) {
            for (;;) {
              const { done, value } = await reader.read();
              if (done) {
                const total = parts.reduce((n, p) => n + p.length, 0);
                const all = new Uint8Array(total);
                let o = 0;
                for (const p of parts) (all.set(p, o), (o += p.length));
                saveClip(all, rate);
                ctrl.close();
                return;
              }
              buf += dec.decode(value, { stream: true });
              const events = buf.split(/\r?\n\r?\n/);
              buf = events.pop() ?? "";
              let sent = false;
              for (const ev of events) {
                const line = ev.split(/\r?\n/).find((l) => l.startsWith("data:"));
                if (!line) continue;
                try {
                  const j = JSON.parse(line.slice(5));
                  for (const p of j?.candidates?.[0]?.content?.parts ?? []) {
                    if (!p?.inlineData?.data) continue;
                    const { pcm, rate: r } = pcmOf(p.inlineData.data, p.inlineData.mimeType ?? "");
                    rate = r;
                    parts.push(pcm);
                    ctrl.enqueue(pcm);
                    sent = true;
                  }
                } catch {
                  /* partial or non-audio event */
                }
              }
              if (sent) return;
            }
          },
          cancel() {
            void reader.cancel();
          },
        });
        return new Response(out, {
          headers: { ...cors, "Content-Type": "audio/L16", "x-sample-rate": "24000", "Cache-Control": "no-store" },
        });
      }
      if (/429|RESOURCE_EXHAUSTED/.test(lastError))
        return json({ error: "Couldn't create audio right now.", detail: lastError }, 502);
    }

    for (const model of MODELS) {
      const res = await request(model, false);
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
        const { pcm, rate } = pcmOf(audio, part.inlineData.mimeType ?? "");
        saveClip(pcm, rate);
        return json({ audio: b64(pcm), sampleRate: rate });
      }
      lastError = `${model}: no audio in response`;
    }
    return json({ error: "Couldn't create audio right now.", detail: lastError }, 502);
  } catch (err) {
    console.error(err);
    return json({ error: "Couldn't create audio right now." }, 500);
  }
});
