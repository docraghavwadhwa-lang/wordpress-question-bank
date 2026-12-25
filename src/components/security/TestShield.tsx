import { useEffect, useState } from "react";
import { EyeOff } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";

/**
 * Extra protection for test pages on the web.
 * Websites cannot switch off a device's screenshot keys, so this makes captures far less useful:
 * the questions blur whenever the page loses focus or a capture shortcut starts (Print Screen,
 * Cmd+Shift on Mac, Windows+Shift on PC), and every screen carries a faint watermark with the
 * signed-in person's email so a shared capture can be traced.
 */
export function TestShield({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    const hide = (ms?: number) => {
      setHidden(true);
      window.clearTimeout(timer);
      if (ms) timer = window.setTimeout(() => setHidden(document.visibilityState !== "visible" || !document.hasFocus()), ms);
    };
    const show = () => { window.clearTimeout(timer); setHidden(false); };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k === "printscreen" || k === "snapshot") { hide(2500); return; }
      // Mac: Cmd+Shift+3/4/5 · Windows: Win+Shift+S. Blur as soon as the combination starts.
      if ((e.metaKey && e.shiftKey) || (k === "meta" && e.shiftKey) || (k === "shift" && e.metaKey)) hide(2500);
    };
    const onVisibility = () => (document.visibilityState === "visible" ? show() : hide());
    const onBlur = () => hide();
    const onFocus = () => show();
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const mark = user?.email ?? "";
  return (
    <div className="test-shield relative" onCopy={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
      <div className={hidden ? "test-shield-content is-hidden" : "test-shield-content"} aria-hidden={hidden}>
        {children}
      </div>
      {mark && (
        <div className="test-watermark" aria-hidden>
          {Array.from({ length: 40 }, (_, i) => <span key={i}>{mark} · Elixir</span>)}
        </div>
      )}
      {hidden && (
        <div className="test-shield-cover" role="status">
          <EyeOff className="h-7 w-7" />
          <p className="font-semibold">Test content is hidden</p>
          <p className="text-sm opacity-80">Click or tap here to continue.</p>
        </div>
      )}
    </div>
  );
}
