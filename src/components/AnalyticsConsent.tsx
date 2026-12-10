import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { isNativeApp } from "@/lib/native-auth";

/**
 * Google Analytics 4 behind a consent banner. Does nothing until VITE_GA_MEASUREMENT_ID is set,
 * never runs in the Android app, and loads Google's script only after the visitor accepts.
 */
const GA_ID = (import.meta.env["VITE_GA_MEASUREMENT_ID"] as string | undefined)?.trim();
const KEY = "elixir-analytics-consent";

type Gtag = (...args: unknown[]) => void;

function loadGa(id: string) {
  const w = window as unknown as { dataLayer: unknown[]; gtag?: Gtag };
  if (w.gtag) return;
  w.dataLayer = w.dataLayer || [];
  // eslint-disable-next-line prefer-rest-params
  w.gtag = function gtag() { w.dataLayer.push(arguments); };
  w.gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
  w.gtag("js", new Date());
  w.gtag("config", id, { anonymize_ip: true });
  const s = document.createElement("script");
  s.async = true;
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  document.head.appendChild(s);
}

export function AnalyticsConsent() {
  const [choice, setChoice] = useState<"granted" | "denied" | "unset" | null>(null);
  useEffect(() => {
    if (!GA_ID || isNativeApp()) return;
    let saved: string | null = null;
    try { saved = localStorage.getItem(KEY); } catch { /* storage blocked */ }
    const value = saved === "granted" || saved === "denied" ? saved : "unset";
    setChoice(value);
    if (value === "granted") loadGa(GA_ID);
  }, []);
  if (!GA_ID || choice !== "unset") return null;
  const decide = (value: "granted" | "denied") => {
    try { localStorage.setItem(KEY, value); } catch { /* storage blocked */ }
    setChoice(value);
    if (value === "granted") loadGa(GA_ID);
  };
  return (
    <div role="dialog" aria-label="Cookie choice" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-lg rounded-lg border bg-card p-4 text-sm shadow-lg">
      <p className="text-muted-foreground">We use Google Analytics cookies to understand how Elixir is used and improve it. No ads. <Link to="/privacy" className="text-primary underline underline-offset-4">Privacy Policy</Link></p>
      <div className="mt-3 flex justify-end gap-2">
        <Button size="sm" variant="outline" onClick={() => decide("denied")}>Decline</Button>
        <Button size="sm" onClick={() => decide("granted")}>Accept</Button>
      </div>
    </div>
  );
}
