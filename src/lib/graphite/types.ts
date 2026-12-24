/** Graphite: Elixir's handwritten-notes workspace. Everything is stored on the device (IndexedDB). */
export type Tool =
  "pen" | "highlighter" | "eraser" | "lasso" | "shape" | "text" | "tape" | "laser" | "hand";
export type PenStyle = "ball" | "fountain" | "brush";
export type TemplateId =
  | "blank"
  | "ruled-narrow"
  | "ruled-wide"
  | "grid"
  | "grid-small"
  | "dotted"
  | "cornell"
  | "todo"
  | "weekly"
  | "music"
  | "isometric"
  | "storyboard";
export type FontId = "sans" | "serif" | "mono" | "hand";

type Base = { id: string; t?: { rec: string; at: number } };
/** Freehand ink. Points are a flat list of x, y, pressure. */
export type StrokeEl = Base & {
  kind: "stroke";
  tool: "pen" | "highlighter";
  style: PenStyle;
  color: string;
  width: number;
  points: number[];
};
/** Recognised or drawn shapes are polylines so every element can be moved, scaled and rotated the same way. */
export type ShapeEl = Base & {
  kind: "shape";
  shape: "line" | "arrow" | "rect" | "ellipse" | "triangle" | "polygon";
  color: string;
  width: number;
  fill: string | null;
  closed: boolean;
  points: number[];
};
export type TextEl = Base & {
  kind: "text";
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  text: string;
  size: number;
  color: string;
  font: FontId;
  bold: boolean;
  italic: boolean;
  align: "left" | "center" | "right";
  bg?: string | null;
};
export type ImageEl = Base & {
  kind: "image";
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  asset: string;
};
/** Study tape: covers what's underneath; tap to reveal. */
export type TapeEl = Base & {
  kind: "tape";
  color: string;
  width: number;
  points: number[];
  revealed: boolean;
};
export type Element = StrokeEl | ShapeEl | TextEl | ImageEl | TapeEl;

export type Page = {
  id: string;
  notebookId: string;
  index: number;
  w: number;
  h: number;
  template: TemplateId;
  paper: string;
  /** Asset id of a background (imported PDF page, image or custom template). */
  bg?: string | null;
  /** A page of a book kept as the original PDF, drawn on demand instead of stored as a picture. */
  pdf?: { asset: string; page: number } | null;
  /** Quarter turns clockwise (0–3) for the page background. */
  rotation?: number;
  elements: Element[];
  bookmarked?: boolean;
  title?: string;
};

export type Cover = {
  color: string;
  pattern: "solid" | "stripes" | "dots" | "linen" | "grid";
  label?: string;
};

export type Flashcard = {
  id: string;
  front: string;
  back: string;
  frontImg?: string | null;
  backImg?: string | null;
  due: number;
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  createdAt: number;
};

export type NotebookKind = "notebook" | "pdf" | "quicknote" | "flashcards";
export type Notebook = {
  id: string;
  title: string;
  kind: NotebookKind;
  folderId: string | null;
  cover: Cover;
  createdAt: number;
  updatedAt: number;
  openedAt: number;
  favorite: boolean;
  trashedAt: number | null;
  pageCount: number;
  thumb?: string | null;
  defaults: { template: TemplateId; paper: string; w: number; h: number };
  cards?: Flashcard[];
};

export type Folder = {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  createdAt: number;
  favorite: boolean;
  trashedAt: number | null;
};
export type Recording = {
  id: string;
  notebookId: string;
  name: string;
  createdAt: number;
  duration: number;
  blob: Blob;
};
export type SavedElement = {
  id: string;
  name: string;
  createdAt: number;
  elements: Element[];
  w: number;
  h: number;
  assets: Record<string, Blob>;
};
export type Asset = { id: string; blob: Blob };

export const PAGE_SIZES = {
  "A4 portrait": { w: 794, h: 1123 },
  "A4 landscape": { w: 1123, h: 794 },
  "Letter portrait": { w: 816, h: 1056 },
  "Letter landscape": { w: 1056, h: 816 },
  "A5 portrait": { w: 559, h: 794 },
  "Widescreen 16:9": { w: 1280, h: 720 },
  Square: { w: 900, h: 900 },
} as const;

export const PAPER_COLORS = [
  { id: "#ffffff", name: "White" },
  { id: "#fbf6e9", name: "Cream" },
  { id: "#eef7f7", name: "Elixir mist" },
  { id: "#fff9db", name: "Legal yellow" },
  { id: "#2a3436", name: "Slate" },
  { id: "#121a1b", name: "Night" },
];

export const INK_COLORS = [
  "#0a2e30",
  "#000000",
  "#178C8E",
  "#2563eb",
  "#dc2626",
  "#16a34a",
  "#9333ea",
  "#ea580c",
  "#db2777",
  "#ca8a04",
  "#64748b",
  "#ffffff",
];
export const HIGHLIGHT_COLORS = [
  "#fde047",
  "#86efac",
  "#7dd3fc",
  "#f9a8d4",
  "#fdba74",
  "#c4b5fd",
  "#5fcfcb",
];
export const TAPE_COLORS = ["#178C8E", "#f59e0b", "#ec4899", "#6366f1", "#64748b"];
export const COVER_COLORS = [
  "#0b3a3c",
  "#178C8E",
  "#2aa3a4",
  "#5fcfcb",
  "#0e5557",
  "#1f2937",
  "#7c2d12",
  "#b45309",
  "#be123c",
  "#6d28d9",
  "#1d4ed8",
  "#15803d",
  "#e2e8f0",
  "#f5e6c8",
];
export const FOLDER_COLORS = [
  "#178C8E",
  "#0e5557",
  "#f59e0b",
  "#ef4444",
  "#8b5cf6",
  "#3b82f6",
  "#22c55e",
  "#64748b",
];

export const uid = () =>
  crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
export const isDarkPaper = (paper: string) => {
  const h = paper.replace("#", "");
  const n = parseInt(
    h.length === 3
      ? h
          .split("")
          .map((c) => c + c)
          .join("")
      : h,
    16,
  );
  const r = (n >> 16) & 255,
    g = (n >> 8) & 255,
    b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 110;
};
