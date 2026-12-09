import { supabase } from "@/integrations/supabase/client";
import { isNativeApp } from "./native-auth";

const TICK_MS = 15_000;
const FLUSH_AFTER_S = 60;

let started = false;
let pending = 0;
let lastTick = 0;

function visible(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "visible";
}

function tick() {
  const now = Date.now();
  if (visible() && lastTick) pending += Math.min(now - lastTick, TICK_MS * 2) / 1000;
  lastTick = visible() ? now : 0;
}

async function flush() {
  const seconds = Math.round(pending);
  if (seconds < 1) return;
  pending = 0;
  const { data } = await supabase.auth.getSession();
  if (!data.session) return;
  const { error } = await supabase.rpc("track_app_usage" as never, {
    _platform: isNativeApp() ? "android" : "web",
    _seconds: Math.min(seconds, 120),
  } as never);
  if (error && /network|fetch/i.test(error.message)) pending += seconds; // retry on the next flush when offline
}

/** Counts how long a signed-in student keeps Elixir open on screen, per day and platform. */
export function startAppUsageTracking() {
  if (started || typeof window === "undefined") return;
  started = true;
  lastTick = visible() ? Date.now() : 0;
  window.setInterval(() => {
    tick();
    if (pending >= FLUSH_AFTER_S) void flush();
  }, TICK_MS);
  document.addEventListener("visibilitychange", () => {
    tick();
    if (!visible()) void flush();
  });
  window.addEventListener("pagehide", () => {
    tick();
    void flush();
  });
}
