import { useEffect } from "react";

/** Places where people may still type, paste and copy their own words. */
const EDITABLE = "input, textarea, select, [contenteditable=''], [contenteditable='true'], [data-allow-copy]";
/** Explanation text can be selected so it can be highlighted, but not copied. */
const SELECTABLE = ".qb-highlightable";

function inside(target: EventTarget | null, selector: string) {
  return target instanceof Element && !!target.closest(selector);
}

/**
 * Discourages copying and capturing study content on the web.
 * Browsers do not let a website block the operating system's screenshot keys or apps, so this
 * stops copy, cut, the right-click menu, dragging, printing and save shortcuts, and clears the
 * clipboard after Print Screen. The Android app also blocks screenshots natively.
 */
export function ContentProtection() {
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("content-protected");

    const onCopy = (e: ClipboardEvent) => {
      if (inside(e.target, EDITABLE)) return;
      e.preventDefault();
      e.clipboardData?.setData("text/plain", "");
    };
    const onMenu = (e: MouseEvent) => {
      if (inside(e.target, EDITABLE)) return;
      e.preventDefault();
    };
    const onDrag = (e: DragEvent) => {
      if (inside(e.target, EDITABLE) || inside(e.target, "[draggable='true']")) return;
      if (e.target instanceof HTMLImageElement || window.getSelection()?.toString()) e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;
      if (k === "printscreen") {
        void navigator.clipboard?.writeText("").catch(() => {});
        return;
      }
      if (!mod) return;
      if (k === "p" || k === "s") {
        e.preventDefault();
        return;
      }
      if ((k === "c" || k === "x") && !inside(e.target, EDITABLE)) e.preventDefault();
    };
    const onBeforePrint = () => root.classList.add("content-printing");
    const onAfterPrint = () => root.classList.remove("content-printing");

    document.addEventListener("copy", onCopy, true);
    document.addEventListener("cut", onCopy, true);
    document.addEventListener("contextmenu", onMenu, true);
    document.addEventListener("dragstart", onDrag, true);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("keyup", onKey, true);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      root.classList.remove("content-protected");
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("cut", onCopy, true);
      document.removeEventListener("contextmenu", onMenu, true);
      document.removeEventListener("dragstart", onDrag, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("keyup", onKey, true);
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, []);
  return null;
}

export const CONTENT_SELECTABLE = SELECTABLE;
