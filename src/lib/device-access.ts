import { supabase } from "@/integrations/supabase/client";
import { isNativeApp } from "@/lib/native-auth";
export const DEVICE_LIMIT = 2;
export type AccountDevice = { session_id: string; device_name: string; updated_at: string; created_at?: string };
export type DeviceResult = { status: "active" | "choose" | "revoked"; devices?: AccountDevice[] };
/** Presentation cache only; the database still verifies every online request. */
export function deviceApprovalKey(userId: string, token: string): string | null {
  try {
    const payload = token.split(".")[1];
    if (!payload) return null;
    const claims = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/"))) as { sub?: string; session_id?: string };
    return claims.sub === userId && typeof claims.session_id === "string" ? `elixir-device-session:${userId}:${claims.session_id}` : null;
  } catch { return null; }
}
export function deviceName(agent: string, nativeApp = false) {
  const platform = /Android/i.test(agent) ? "Android" : /iPad/i.test(agent) ? "iPad" : /iPhone/i.test(agent) ? "iPhone" : /Windows/i.test(agent) ? "Windows" : /Mac/i.test(agent) ? "Mac" : /Linux|CrOS/i.test(agent) ? "Computer" : "Device";
  const browser = nativeApp || /ElixirApp/i.test(agent) ? "Elixir app" : /SamsungBrowser/i.test(agent) ? "Samsung Internet" : /Edg/i.test(agent) ? "Edge" : /OPR|Opera/i.test(agent) ? "Opera" : /Firefox|FxiOS/i.test(agent) ? "Firefox" : /Chrome|CriOS/i.test(agent) ? "Chrome" : /Safari/i.test(agent) ? "Safari" : "Browser";
  return `${platform} · ${browser}`;
}
/** Admin only: sign one of a student's devices out so its slot is free. */
export async function adminReleaseDevice(user: string, session: string) {
  const { error } = await supabase.rpc("admin_release_device" as never, { _user: user, _session: session } as never);
  if (error) throw error;
}
export async function registerDevice(replace?: string): Promise<DeviceResult> {
  let device = localStorage.getItem("elixir-device-id");
  if (!device) { device = crypto.randomUUID(); localStorage.setItem("elixir-device-id", device); }
  const { data, error } = await supabase.rpc("register_account_device", { _device: device, _name: deviceName(navigator.userAgent, isNativeApp()), ...(replace ? { _replace: replace } : {}) });
  if (error) throw error;
  return data as unknown as DeviceResult;
}