import { useEffect, useState } from "react";
import { isNativeApp } from "@/lib/native-auth";

/**
 * Google Play "consumption-only" mode.
 * Inside the Android app nothing can be bought: plans, prices and checkout are hidden and
 * students are told, in plain text without a link, to upgrade on the website.
 */
export const WEB_PURCHASE_NOTE = "To upgrade or renew your plan, please visit elixir.nirmayacare.com from your browser.";

/** True only inside the Android (Capacitor) app. False during server rendering and on the website. */
export function useNativeApp(): boolean {
  const [native, setNative] = useState(false);
  useEffect(() => setNative(isNativeApp()), []);
  return native;
}
