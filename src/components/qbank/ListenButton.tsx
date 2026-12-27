import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Pause, Play, Square, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import {
  AudioLimitError,
  chunkAudio,
  claimNarration,
  deviceVoice,
  markListenUsed,
  narrationChunks,
  streamChunk,
  tapAudioContext,
  type StreamPlayer,
  voiceLimited,
  warmExplanation,
} from "@/lib/explain-audio";

type State = "idle" | "loading" | "playing" | "paused";
// 0.05 s of silence. Playing it inside the tap "unlocks" the audio element on iPhone/iPad,
// so the real narration can start once it has downloaded.
const SILENCE =
  "data:audio/wav;base64,UklGRkQDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==";
// "1×" is the voice's natural, normal pace.
const BASE_RATE = 1;
const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
// New key: everyone starts again at normal 1× speed.
const SPEED_KEY = "elixir-listen-speed-v2";
const savedSpeed = () => {
  if (typeof localStorage === "undefined") return 1;
  const n = Number(localStorage.getItem(SPEED_KEY));
  return SPEEDS.includes(n) ? n : 1;
};
const rate = (s: number) => s * BASE_RATE;

type NativeSpeech = { ready(): boolean; speak(text: string, rate: number, id: string): void; stop(): void };
const nativeSpeech = (): NativeSpeech | null => {
  if (typeof window === "undefined") return null;
  const n = (window as unknown as { ElixirSpeech?: NativeSpeech }).ElixirSpeech;
  return n && typeof n.speak === "function" ? n : null;
};

/** "Listen to explanation": plays a natural voice reading of the explanation, chunk by chunk. */
export function ListenButton({ html, className }: { html: string; className?: string }) {
  const [state, setState] = useState<State>("idle");
  const [speed, setSpeed] = useState(savedSpeed);
  const [progress, setProgress] = useState(0);
  const audio = useRef<HTMLAudioElement | null>(null);
  const run = useRef(0);
  const speedRef = useRef(speed);
  const device = useRef(false);
  const pauseTimer = useRef<number | null>(null);
  const streamCtx = useRef<AudioContext | null>(null);
  const streaming = useRef<StreamPlayer | null>(null);
  const retried = useRef(false);
  const noStream = useRef(false);
  speedRef.current = speed;
  // Reset only when the words change (not when image links in the HTML are rewritten).
  const chunks = useMemo(() => narrationChunks(html), [html]);
  const textKey = chunks.map((c) => c.text).join("|");

  const cleanup = () => {
    run.current++;
    audio.current?.pause();
    streaming.current?.stop();
    streaming.current = null;
    if (pauseTimer.current) window.clearTimeout(pauseTimer.current);
    pauseTimer.current = null;
    if (typeof speechSynthesis !== "undefined" && (device.current || speechSynthesis.speaking))
      speechSynthesis.cancel();
    if (device.current) nativeSpeech()?.stop();
    device.current = false;
  };
  // Another Listen player starting stops this one, so voices never overlap.
  const stopFromOutside = useRef(() => {
    cleanup();
    setState("idle");
    setProgress(0);
  });
  useEffect(
    () => () => {
      stopFromOutside.current();
    },
    [],
  );
  useEffect(() => {
    cleanup();
    setState("idle");
    setProgress(0);
    // Prepare the opening sentences in the background, so the tap plays instantly.
    const w = typeof window !== "undefined" ? window : null;
    const idle =
      w && "requestIdleCallback" in w
        ? (w as Window & { requestIdleCallback: (f: () => void) => number }).requestIdleCallback(
            () => warmExplanation(html),
          )
        : setTimeout(() => warmExplanation(html), 300);
    return () => {
      cleanup();
      if (w && "cancelIdleCallback" in w)
        (w as Window & { cancelIdleCallback: (n: number) => void }).cancelIdleCallback(
          idle as number,
        );
      else clearTimeout(idle as ReturnType<typeof setTimeout>);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textKey]);

  const wait = (ms: number, id: number) =>
    new Promise<boolean>((res) => {
      pauseTimer.current = window.setTimeout(() => res(run.current === id), ms);
    });

  function speakOnDevice(from: number, id: number) {
    if (typeof speechSynthesis === "undefined") {
      // Android app: speak through the phone's own voice engine.
      if (nativeSpeech()) return speakNative(from, id);
      // No device voice here (Android WebView): try the Elixir voice once more as whole clips,
      // which play through the regular audio player instead of a live stream.
      if (!retried.current) {
        retried.current = true;
        noStream.current = true;
        void start(true);
        return;
      }
      toast.error("Couldn't play the explanation. Check your volume and connection, then tap again.");
      setState("idle");
      return;
    }
    device.current = true;
    const voice = deviceVoice();
    let i = from;
    const next = () => {
      if (run.current !== id) return;
      if (i >= chunks.length) {
        setState("idle");
        setProgress(1);
        device.current = false;
        return;
      }
      const c = chunks[i]!;
      const u = new SpeechSynthesisUtterance(c.text);
      if (voice) u.voice = voice;
      u.lang = voice?.lang ?? "en-IN";
      u.rate = Math.min(2, speedRef.current);
      u.pitch = voice ? 1 : 1.15;
      u.onend = () => {
        i++;
        setProgress(i / chunks.length);
        // A one-second pause where the explanation shows a picture, then carry on.
        if (c.pauseAfter) void wait(1000, id).then((ok) => ok && next());
        else next();
      };
      u.onerror = () => {
        if (run.current === id) setState("idle");
      };
      speechSynthesis.speak(u);
    };
    setState("playing");
    next();
  }

  /** Android app bridge to the phone's text-to-speech (see mobile/MainActivity.java). */
  function speakNative(from: number, id: number) {
    const ns = nativeSpeech()!;
    device.current = true;
    let i = from;
    const next = () => {
      if (run.current !== id) return;
      if (i >= chunks.length) {
        setState("idle");
        setProgress(1);
        device.current = false;
        return;
      }
      const key = `u${id}_${i}`;
      const on = (e: Event) => {
        const d = (e as CustomEvent<{ kind: string; id: string }>).detail;
        if (d?.id !== key) return;
        window.removeEventListener("elixir-speech", on);
        if (run.current !== id) return;
        if (d.kind === "error") {
          setState("idle");
          device.current = false;
          return;
        }
        i++;
        setProgress(i / chunks.length);
        if (chunks[i - 1]!.pauseAfter) void wait(1000, id).then((ok) => ok && next());
        else next();
      };
      window.addEventListener("elixir-speech", on);
      ns.speak(chunks[i]!.text, speedRef.current, key);
    };
    setState("playing");
    next();
  }

  /** One audio element per player, unlocked during the user's tap. */
  function unlockedAudio() {
    const a = audio.current ?? new Audio();
    a.setAttribute("playsinline", "");
    a.preload = "auto";
    audio.current = a;
    a.src = SILENCE;
    void a.play().catch(() => undefined);
    return a;
  }

  /** iPhone/iPad only allow the device voice if it first speaks inside the tap itself. */
  function unlockDeviceVoice() {
    if (typeof speechSynthesis === "undefined") return;
    try {
      const u = new SpeechSynthesisUtterance(" ");
      u.volume = 0;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {
      /* unsupported */
    }
  }

  async function start(retry = false) {
    if (!chunks.length) return;
    if (!retry) {
      retried.current = false;
      noStream.current = false;
    }
    cleanup();
    claimNarration(stopFromOutside.current);
    markListenUsed();
    unlockDeviceVoice();
    const a = unlockedAudio();
    // At normal speed the opening is streamed: it starts speaking while it is still being made.
    // (Other speeds use whole clips, which keep the pitch natural when sped up.)
    const ctx =
      speedRef.current === 1 && !noStream.current ? (streamCtx.current ??= tapAudioContext()) : null;
    if (ctx) void ctx.resume().catch(() => undefined);
    if (voiceLimited()) {
      speakOnDevice(0, run.current);
      return;
    }
    const id = run.current;
    setState("loading");
    setProgress(0);
    // Fetch the first two chunks straight away; later ones while earlier ones play.
    const blobs = chunks.map((c, i) => ((i === 0 && !ctx) || i === 1 ? chunkAudio(c.text) : null));
    const get = (i: number) => (blobs[i] ??= chunkAudio(chunks[i]!.text));
    for (let i = 0; i < chunks.length; i++) {
      if (run.current !== id) return;
      let url: string;
      try {
        if (i === 0 && ctx) {
          const r = await streamChunk(ctx, chunks[0]!.text).catch((e) => {
            if (e instanceof AudioLimitError) throw e;
            return null; // streaming unavailable: use a whole clip instead
          });
          if (run.current !== id) {
            if (r && "player" in r) r.player.stop();
            return;
          }
          if (r && "player" in r) {
            const ok = await r.player.started.then(
              () => true,
              () => false,
            );
            if (run.current !== id) return r.player.stop();
            if (ok) {
              streaming.current = r.player;
              setState("playing");
              await r.player.done;
              if (run.current !== id) return;
              streaming.current = null;
              setProgress(1 / chunks.length);
              if (chunks[0]!.pauseAfter && chunks.length > 1 && !(await wait(1000, id))) return;
              continue;
            }
          }
          url = r && "url" in r ? r.url : await get(0);
        } else url = await get(i);
      } catch (e) {
        if (run.current !== id) return;
        if (e instanceof AudioLimitError && i === 0)
          toast("Using your device's voice for now", {
            description: "The natural Elixir voice is busy. It switches back automatically.",
          });
        // Never mix voices mid-explanation: if the Elixir voice fails after it started, stop cleanly.
        if (i === 0) speakOnDevice(0, id);
        else {
          setState("idle");
          setProgress(1);
        }
        return;
      }
      if (run.current !== id) return;
      if (i + 1 < chunks.length) void get(i + 1).catch(() => undefined);
      a.pause();
      a.src = url;
      a.preservesPitch = true;
      a.defaultPlaybackRate = rate(speedRef.current);
      a.playbackRate = rate(speedRef.current);
      const done = new Promise<void>((res) => {
        a.onended = () => res();
        a.onerror = () => res();
      });
      a.ontimeupdate = () =>
        a.duration && setProgress((i + a.currentTime / a.duration) / chunks.length);
      try {
        await a.play();
      } catch {
        if (run.current !== id) return;
        // Browser refused to play without a fresh tap: use the device voice (only if nothing has played yet).
        if (i === 0) speakOnDevice(0, id);
        else setState("paused");
        return;
      }
      if (run.current !== id) return;
      setState("playing");
      await done;
      if (chunks[i]!.pauseAfter && i + 1 < chunks.length && !(await wait(1000, id))) return;
    }
    if (run.current === id) {
      setState("idle");
      setProgress(1);
    }
  }

  function toggle() {
    if (state === "idle") return void start();
    claimNarration(stopFromOutside.current);
    if (state === "loading") return;
    if (streaming.current) {
      if (state === "playing") {
        streaming.current.pause();
        setState("paused");
      } else {
        streaming.current.resume();
        setState("playing");
      }
      return;
    }
    if (device.current && typeof speechSynthesis === "undefined") {
      // The phone's voice can't pause mid-sentence: stop, and play from the start next time.
      cleanup();
      setState("idle");
      return;
    }
    if (device.current) {
      if (state === "playing") {
        speechSynthesis.pause();
        setState("paused");
      } else {
        speechSynthesis.resume();
        setState("playing");
      }
      return;
    }
    const a = audio.current;
    if (!a) return;
    if (state === "playing") {
      a.pause();
      setState("paused");
    } else {
      a.play()
        .then(() => setState("playing"))
        .catch(() => setState("paused"));
    }
  }

  function cycleSpeed() {
    const next = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!;
    setSpeed(next);
    try {
      localStorage.setItem(SPEED_KEY, String(next));
    } catch {
      /* private mode */
    }
    if (audio.current) audio.current.playbackRate = rate(next);
  }

  const active = state !== "idle";
  // Small round control: a progress ring around the icon, sound waves while playing.
  const R = 17;
  const C = 2 * Math.PI * R;
  return (
    <div className={cn("inline-flex items-center gap-1", className)}>
      <button
        type="button"
        onClick={toggle}
        aria-label={
          state === "playing"
            ? "Pause explanation audio"
            : state === "paused"
              ? "Resume explanation audio"
              : state === "loading"
                ? "Preparing explanation audio"
                : "Listen to explanation"
        }
        title="Listen to explanation"
        className={cn(
          "listen-orb group relative grid h-10 w-10 shrink-0 place-items-center rounded-full text-white transition-all duration-300 active:scale-90",
          state === "playing" && "listen-orb-on",
        )}
      >
        <span
          aria-hidden
          className="absolute inset-[3px] rounded-full bg-gradient-to-br from-[#178C8E] to-[#0b3a3c] shadow-md shadow-[#178C8E]/40 transition-transform duration-300 group-hover:scale-105"
        />
        <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 h-10 w-10 -rotate-90">
          <circle cx="20" cy="20" r={R} fill="none" stroke="currentColor" strokeWidth="2.5" className="text-accent/20" />
          <circle
            cx="20"
            cy="20"
            r={R}
            fill="none"
            stroke="#5fcfcb"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={C}
            strokeDashoffset={C * (1 - (active ? progress : 0))}
            className={cn("transition-[stroke-dashoffset] duration-300", state === "loading" && "listen-ring-spin")}
            style={state === "loading" ? { strokeDashoffset: C * 0.72 } : undefined}
          />
        </svg>
        <span className="relative">
          {state === "loading" ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : state === "playing" ? (
            <span className="listen-bars listen-bars-light" aria-hidden>
              <i />
              <i />
              <i />
              <i />
            </span>
          ) : state === "paused" ? (
            <Play className="h-4 w-4 translate-x-[1px] fill-current" />
          ) : (
            <Volume2 className="listen-idle-icon h-4 w-4" />
          )}
        </span>
      </button>
      <button
        type="button"
        onClick={toggle}
        tabIndex={-1}
        aria-hidden
        className="listen-caption -ml-0.5 pr-1 text-[11px] font-semibold leading-none text-accent transition-colors hover:text-primary"
      >
        <span key={state} className="inline-block animate-in fade-in slide-in-from-left-1 duration-300">
          {state === "loading"
            ? "Preparing…"
            : state === "playing"
              ? "Playing"
              : state === "paused"
                ? "Paused"
                : "Listen to explanation"}
        </span>
      </button>
      {active && (
        <span className="inline-flex items-center gap-0.5 animate-in fade-in slide-in-from-left-2 duration-200">
          {state === "playing" && (
            <button
              type="button"
              onClick={toggle}
              className="grid h-7 w-7 place-items-center rounded-full text-accent transition-colors hover:bg-accent/10"
              aria-label="Pause"
            >
              <Pause className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={cycleSpeed}
            className="h-7 rounded-full px-1.5 text-[11px] font-bold tabular-nums text-accent transition-colors hover:bg-accent/10"
            aria-label={`Playback speed ${speed}×`}
          >
            {speed}×
          </button>
          <button
            type="button"
            onClick={() => {
              cleanup();
              setState("idle");
              setProgress(0);
            }}
            className="grid h-7 w-7 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted"
            aria-label="Stop"
          >
            <Square className="h-3 w-3 fill-current" />
          </button>
        </span>
      )}
    </div>
  );
}
