import type { FontId, PenStyle, ShapeEl, Tool } from "@/lib/graphite/types";

export type ToolState = {
  tool: Tool;
  pen: { style: PenStyle; color: string; width: number };
  highlighter: { color: string; width: number; straight: boolean };
  eraser: { mode: "stroke" | "precise"; size: number; highlighterOnly: boolean };
  lasso: { ink: boolean; images: boolean; text: boolean };
  shape: { kind: "auto" | ShapeEl["shape"]; color: string; width: number; fill: boolean };
  tape: { color: string; width: number };
  text: {
    font: FontId;
    size: number;
    color: string;
    bold: boolean;
    italic: boolean;
    align: "left" | "center" | "right";
  };
  laser: { color: string; mode: "trail" | "dot" };
  holdToSnap: boolean;
  fingerDraw: boolean;
  penFavorites: string[];
};

export const DEFAULT_TOOLS: ToolState = {
  tool: "pen",
  pen: { style: "fountain", color: "#0a2e30", width: 2.4 },
  highlighter: { color: "#fde047", width: 16, straight: false },
  eraser: { mode: "precise", size: 10, highlighterOnly: false },
  lasso: { ink: true, images: true, text: true },
  shape: { kind: "auto", color: "#178C8E", width: 2.4, fill: false },
  tape: { color: "#178C8E", width: 22 },
  text: { font: "sans", size: 20, color: "#0a2e30", bold: false, italic: false, align: "left" },
  laser: { color: "#ef4444", mode: "trail" },
  holdToSnap: true,
  fingerDraw: true,
  penFavorites: ["#0a2e30", "#178C8E", "#dc2626"],
};

const KEY = "graphite-tools-v1";
export function loadTools(): ToolState {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_TOOLS, ...JSON.parse(raw) };
  } catch {
    /* defaults */
  }
  return DEFAULT_TOOLS;
}
export function saveTools(t: ToolState) {
  try {
    localStorage.setItem(KEY, JSON.stringify(t));
  } catch {
    /* ignore */
  }
}
