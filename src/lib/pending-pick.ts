import type { Pick } from "@/components/qbank/SubjectGrid";

const KEY = "elixir-pending-pick";
/** Study pages hand a chosen practice set to Home, which owns the quiz. */
export function setPendingPick(p: Pick) {
  try { sessionStorage.setItem(KEY, JSON.stringify(p)); } catch { /* storage blocked */ }
}
export function takePendingPick(): Pick | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    sessionStorage.removeItem(KEY);
    return JSON.parse(raw) as Pick;
  } catch { return null; }
}
