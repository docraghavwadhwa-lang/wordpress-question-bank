import { bgReady, type BgSource } from "./pdf";
import type { Element, Page, StrokeEl, TemplateId, TextEl } from "./types";
import { isDarkPaper } from "./types";

export const TEMPLATES: { id: TemplateId; name: string }[] = [
  { id: "blank", name: "Blank" },
  { id: "ruled-narrow", name: "Narrow ruled" },
  { id: "ruled-wide", name: "Wide ruled" },
  { id: "grid", name: "Grid" },
  { id: "grid-small", name: "Fine grid" },
  { id: "dotted", name: "Dotted" },
  { id: "cornell", name: "Cornell notes" },
  { id: "todo", name: "To-do list" },
  { id: "weekly", name: "Weekly planner" },
  { id: "isometric", name: "Isometric" },
  { id: "music", name: "Music staff" },
  { id: "storyboard", name: "Case boxes" },
];

export const FONT_FAMILY = {
  sans: '"Montserrat", system-ui, sans-serif',
  serif: '"Newsreader", Georgia, serif',
  mono: 'ui-monospace, "SFMono-Regular", Menlo, monospace',
  hand: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive',
} as const satisfies Record<string, string>;

/** Draws the paper and its template lines in page units (ctx already scaled). */
export function drawTemplate(
  ctx: CanvasRenderingContext2D,
  template: TemplateId,
  w: number,
  h: number,
  paper: string,
) {
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  const dark = isDarkPaper(paper);
  const line = dark ? "rgba(255,255,255,0.16)" : "rgba(14,85,87,0.18)";
  const strong = dark ? "rgba(95,207,203,0.45)" : "rgba(220,38,38,0.35)";
  ctx.strokeStyle = line;
  ctx.fillStyle = line;
  ctx.lineWidth = 1;
  const hLines = (gap: number, top = gap * 2) => {
    ctx.beginPath();
    for (let y = top; y < h - 8; y += gap) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  };
  const grid = (gap: number) => {
    ctx.beginPath();
    for (let x = gap; x < w; x += gap) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = gap; y < h; y += gap) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  };
  switch (template) {
    case "blank":
      break;
    case "ruled-narrow":
      hLines(26, 90);
      margin();
      break;
    case "ruled-wide":
      hLines(34, 96);
      margin();
      break;
    case "grid":
      grid(28);
      break;
    case "grid-small":
      grid(16);
      break;
    case "dotted":
      for (let y = 24; y < h; y += 24)
        for (let x = 24; x < w; x += 24) {
          ctx.beginPath();
          ctx.arc(x, y, 1.2, 0, Math.PI * 2);
          ctx.fill();
        }
      break;
    case "cornell": {
      hLines(28, 110);
      ctx.strokeStyle = strong;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, 82);
      ctx.lineTo(w, 82);
      ctx.moveTo(w * 0.3, 82);
      ctx.lineTo(w * 0.3, h * 0.78);
      ctx.moveTo(0, h * 0.78);
      ctx.lineTo(w, h * 0.78);
      ctx.stroke();
      label("Cues", 14, 100);
      label("Notes", w * 0.3 + 14, 100);
      label("Summary", 14, h * 0.78 + 20);
      break;
    }
    case "todo": {
      label("To do", 40, 60, 22);
      for (let y = 110, i = 0; y < h - 40; y += 40, i++) {
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(80, y + 12);
        ctx.lineTo(w - 40, y + 12);
        ctx.stroke();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = dark ? "rgba(255,255,255,0.35)" : "rgba(14,85,87,0.45)";
        roundRect(ctx, 44, y - 8, 20, 20, 4);
        ctx.stroke();
        void i;
      }
      break;
    }
    case "weekly": {
      const days = [
        "Monday",
        "Tuesday",
        "Wednesday",
        "Thursday",
        "Friday",
        "Saturday",
        "Sunday",
        "Notes",
      ];
      const cols = w > h ? 4 : 2,
        rows = 8 / cols,
        top = 70,
        cw = (w - 40) / cols,
        rh = (h - top - 20) / rows;
      label("Week of ________", 20, 44, 18);
      days.forEach((d, i) => {
        const cx = 20 + (i % cols) * cw,
          cy = top + Math.floor(i / cols) * rh;
        ctx.strokeStyle = line;
        ctx.lineWidth = 1;
        roundRect(ctx, cx + 4, cy + 4, cw - 8, rh - 8, 8);
        ctx.stroke();
        label(d, cx + 16, cy + 26);
      });
      break;
    }
    case "isometric": {
      const g = 28;
      ctx.beginPath();
      for (let x = -h; x < w + h; x += g) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x + h * Math.tan(Math.PI / 6) * 1.732, h);
        ctx.moveTo(x, 0);
        ctx.lineTo(x - h * 1.732 * Math.tan(Math.PI / 6), h);
      }
      for (let x = g; x < w; x += g) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      ctx.stroke();
      break;
    }
    case "music": {
      for (let top = 90; top < h - 80; top += 96) {
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          ctx.moveTo(50, top + i * 10);
          ctx.lineTo(w - 50, top + i * 10);
        }
        ctx.stroke();
      }
      break;
    }
    case "storyboard": {
      const cols = w > h ? 3 : 2,
        rows = w > h ? 2 : 3,
        gap = 24,
        bw = (w - gap * (cols + 1)) / cols,
        bh = (h - 60 - gap * (rows + 1)) / rows;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < cols; c++) {
          const x = gap + c * (bw + gap),
            y = 40 + gap + r * (bh + gap);
          ctx.lineWidth = 1.2;
          roundRect(ctx, x, y, bw, bh * 0.68, 6);
          ctx.stroke();
          ctx.beginPath();
          for (let k = 1; k <= 3; k++) {
            ctx.moveTo(x, y + bh * 0.68 + k * ((bh * 0.3) / 3.3));
            ctx.lineTo(x + bw, y + bh * 0.68 + k * ((bh * 0.3) / 3.3));
          }
          ctx.stroke();
        }
      break;
    }
  }
  function margin() {
    ctx.strokeStyle = strong;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(72, 0);
    ctx.lineTo(72, h);
    ctx.stroke();
  }
  function label(text: string, x: number, y: number, size = 13) {
    ctx.save();
    ctx.fillStyle = dark ? "rgba(255,255,255,0.5)" : "rgba(14,85,87,0.6)";
    ctx.font = `600 ${size}px ${FONT_FAMILY.sans}`;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Ink colour shown on dark paper: near-black ink is flipped so it stays readable. */
export function inkFor(color: string, paper: string) {
  if (!isDarkPaper(paper)) return color;
  return color === "#000000" || color === "#0a2e30" ? "#f3fbfb" : color;
}

export function drawStroke(
  ctx: CanvasRenderingContext2D,
  s: Pick<StrokeEl, "tool" | "style" | "color" | "width" | "points">,
  paper = "#ffffff",
  alpha = 1,
) {
  const p = s.points;
  const n = p.length / 3;
  if (!n) return;
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (s.tool === "highlighter") {
    ctx.globalAlpha = 0.38 * alpha;
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = "butt";
    ctx.globalCompositeOperation = isDarkPaper(paper) ? "screen" : "multiply";
    path();
    ctx.stroke();
    ctx.restore();
    return;
  }
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = ctx.fillStyle = inkFor(s.color, paper);
  if (n === 1) {
    ctx.beginPath();
    ctx.arc(p[0]!, p[1]!, s.width / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  if (s.style === "ball") {
    ctx.lineWidth = s.width;
    path();
    ctx.stroke();
    ctx.restore();
    return;
  }
  // Fountain and brush: width follows pressure (or speed when the device has no pressure).
  const range = s.style === "brush" ? [0.25, 1.9] : [0.45, 1.35];
  for (let i = 1; i < n; i++) {
    const x0 = p[(i - 1) * 3]!,
      y0 = p[(i - 1) * 3 + 1]!,
      x1 = p[i * 3]!,
      y1 = p[i * 3 + 1]!;
    const pr = (p[(i - 1) * 3 + 2]! + p[i * 3 + 2]!) / 2;
    ctx.lineWidth = s.width * (range[0]! + (range[1]! - range[0]!) * pr);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    if (i < n - 1) {
      const mx = (x1 + p[(i + 1) * 3]!) / 2,
        my = (y1 + p[(i + 1) * 3 + 1]!) / 2;
      ctx.quadraticCurveTo(x1, y1, mx, my);
    } else ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
  function path() {
    ctx.beginPath();
    ctx.moveTo(p[0]!, p[1]!);
    if (n === 2) {
      ctx.lineTo(p[3]!, p[4]!);
      return;
    }
    for (let i = 1; i < n - 1; i++) {
      const mx = (p[i * 3]! + p[(i + 1) * 3]!) / 2,
        my = (p[i * 3 + 1]! + p[(i + 1) * 3 + 1]!) / 2;
      ctx.quadraticCurveTo(p[i * 3]!, p[i * 3 + 1]!, mx, my);
    }
    ctx.lineTo(p[(n - 1) * 3]!, p[(n - 1) * 3 + 1]!);
  }
}

export function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const out: string[] = [];
  for (const para of text.split("\n")) {
    const words = para.split(/(\s+)/);
    let line = "";
    for (const w of words) {
      const test = line + w;
      if (ctx.measureText(test).width > maxW && line.trim()) {
        out.push(line.trimEnd());
        line = w.trimStart();
      } else line = test;
    }
    out.push(line);
  }
  return out;
}

export function textFont(t: Pick<TextEl, "bold" | "italic" | "size" | "font">) {
  return `${t.italic ? "italic " : ""}${t.bold ? "700" : "400"} ${t.size}px ${FONT_FAMILY[t.font]}`;
}

/** Measures text box height for its width. */
export function measureText(ctx: CanvasRenderingContext2D, t: TextEl) {
  ctx.save();
  ctx.font = textFont(t);
  const lines = wrapText(ctx, t.text || " ", t.w - 8);
  ctx.restore();
  return lines.length * t.size * 1.3 + 8;
}

function withRotation(
  ctx: CanvasRenderingContext2D,
  e: { x: number; y: number; w: number; h: number; rotation: number },
  fn: () => void,
) {
  ctx.save();
  if (e.rotation) {
    const cx = e.x + e.w / 2,
      cy = e.y + e.h / 2;
    ctx.translate(cx, cy);
    ctx.rotate(e.rotation);
    ctx.translate(-cx, -cy);
  }
  fn();
  ctx.restore();
}

export type RenderOpts = {
  images: Map<string, HTMLImageElement>;
  paper: string;
  faded?: ((e: Element) => boolean) | undefined;
  hidden?: Set<string>;
  exporting?: boolean;
};

export function drawElement(ctx: CanvasRenderingContext2D, e: Element, o: RenderOpts) {
  const alpha = o.faded?.(e) ? 0.22 : 1;
  switch (e.kind) {
    case "stroke":
      drawStroke(ctx, e, o.paper, alpha);
      break;
    case "shape": {
      const p = e.points;
      if (p.length < 4) break;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineWidth = e.width;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.strokeStyle = inkFor(e.color, o.paper);
      ctx.beginPath();
      ctx.moveTo(p[0]!, p[1]!);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
      if (e.closed) ctx.closePath();
      if (e.fill) {
        ctx.fillStyle = e.fill;
        ctx.globalAlpha = alpha * 0.35;
        ctx.fill();
        ctx.globalAlpha = alpha;
      }
      ctx.stroke();
      if (e.shape === "arrow") {
        const n = p.length;
        const x2 = p[n - 2]!,
          y2 = p[n - 1]!,
          x1 = p[n - 4]!,
          y1 = p[n - 3]!;
        const a = Math.atan2(y2 - y1, x2 - x1),
          L = 10 + e.width * 3;
        ctx.beginPath();
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - L * Math.cos(a - 0.45), y2 - L * Math.sin(a - 0.45));
        ctx.moveTo(x2, y2);
        ctx.lineTo(x2 - L * Math.cos(a + 0.45), y2 - L * Math.sin(a + 0.45));
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
    case "text":
      withRotation(ctx, e, () => {
        ctx.globalAlpha = alpha;
        if (e.bg) {
          ctx.fillStyle = e.bg;
          roundRect(ctx, e.x, e.y, e.w, e.h, 6);
          ctx.fill();
        }
        ctx.font = textFont(e);
        ctx.fillStyle = inkFor(e.color, o.paper);
        ctx.textBaseline = "top";
        ctx.textAlign = e.align;
        const lines = wrapText(ctx, e.text, e.w - 8);
        const x =
          e.align === "left" ? e.x + 4 : e.align === "center" ? e.x + e.w / 2 : e.x + e.w - 4;
        lines.forEach((l, i) => ctx.fillText(l, x, e.y + 4 + i * e.size * 1.3));
      });
      break;
    case "image": {
      const img = o.images.get(e.asset);
      withRotation(ctx, e, () => {
        ctx.globalAlpha = alpha;
        if (img?.complete && img.naturalWidth) ctx.drawImage(img, e.x, e.y, e.w, e.h);
        else {
          ctx.fillStyle = "rgba(23,140,142,0.08)";
          ctx.fillRect(e.x, e.y, e.w, e.h);
        }
      });
      break;
    }
    case "tape": {
      const p = e.points;
      if (p.length < 4) break;
      ctx.save();
      ctx.lineCap = "butt";
      ctx.lineWidth = e.width;
      ctx.strokeStyle = e.color;
      ctx.globalAlpha = e.revealed ? 0.18 : 1;
      ctx.beginPath();
      ctx.moveTo(p[0]!, p[1]!);
      for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i]!, p[i + 1]!);
      ctx.stroke();
      if (!e.revealed) {
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 6]);
        ctx.stroke();
      }
      ctx.restore();
      break;
    }
  }
}

/** Renders a whole page: paper, background, highlighters (under ink), then everything else. */
export function drawPage(
  ctx: CanvasRenderingContext2D,
  page: Page,
  bg: BgSource | null | undefined,
  o: RenderOpts,
) {
  const hasBg = !!bg || !!page.pdf;
  drawTemplate(ctx, hasBg ? "blank" : page.template, page.w, page.h, page.paper);
  if (bgReady(bg)) {
    const r = ((page.rotation ?? 0) % 4 + 4) % 4;
    if (!r) ctx.drawImage(bg, 0, 0, page.w, page.h);
    else {
      // Rotated pages: the picture keeps its own shape, turned to fit the page.
      ctx.save();
      ctx.translate(page.w / 2, page.h / 2);
      ctx.rotate((r * Math.PI) / 2);
      const [dw, dh] = r % 2 ? [page.h, page.w] : [page.w, page.h];
      ctx.drawImage(bg, -dw / 2, -dh / 2, dw, dh);
      ctx.restore();
    }
  }
  if (hasBg && page.template !== "blank") {
    ctx.save();
    ctx.globalAlpha = 0.8;
    drawTemplateLinesOnly(ctx, page);
    ctx.restore();
  }
  const visible = page.elements.filter((e) => !o.hidden?.has(e.id));
  for (const e of visible)
    if (e.kind === "stroke" && e.tool === "highlighter") drawElement(ctx, e, o);
  for (const e of visible)
    if (!(e.kind === "stroke" && e.tool === "highlighter")) drawElement(ctx, e, o);
}

// One small reusable canvas for ruled lines over picture/PDF pages, instead of a new
// page-sized canvas on every redraw.
const lineCache = new Map<string, HTMLCanvasElement>();
function drawTemplateLinesOnly(ctx: CanvasRenderingContext2D, page: Page) {
  const key = `${page.template}:${page.w}x${page.h}`;
  let c = lineCache.get(key);
  if (!c) {
    c = document.createElement("canvas");
    c.width = page.w;
    c.height = page.h;
    drawTemplate(c.getContext("2d")!, page.template, page.w, page.h, "rgba(0,0,0,0)");
    if (lineCache.size > 6) lineCache.delete(lineCache.keys().next().value!);
    lineCache.set(key, c);
  }
  ctx.drawImage(c, 0, 0);
}

export function loadImage(url: string) {
  return new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = url;
  });
}
