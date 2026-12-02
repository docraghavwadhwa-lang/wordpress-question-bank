export type Appearance = "light" | "dark";

export function resolveAppearance(saved: string | null): Appearance {
  // Explicit user preference takes priority; otherwise default to dark mode.
  if (saved === "light") return "light";
  return "dark";
}
