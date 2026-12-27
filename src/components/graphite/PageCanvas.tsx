import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { Element, Page, StrokeEl, TextEl } from "@/lib/graphite/types";
import { uid } from "@/lib/graphite/types";
import { drawElement, drawPage, drawStroke, measureText, FONT_FAMILY } from "@/lib/graphite/render";
import {
  bbox,
  boxShape,
  eraseAt,
  hit,
  lassoSelect,
  recognise,
  rotateAbout,
  scaleAbout,
  transform,
  translate,
  unionBox,
  type Box,
} from "@/lib/graphite/geometry";
import type { ToolState } from "./tools";
import { lowMemory, type BgSource } from "@/lib/graphite/pdf";

export type PageCanvasProps = {
  page: Page;
  zoom: number;
  /** Zoom the page picture is drawn for (follows `zoom` once zooming settles). */
  drawZoom?: number;
  visible: boolean;
  images: Map<string, HTMLImageElement>;
  bg: BgSource | null;
  tools: ToolState;
  readOnly: boolean;
  faded: ((e: Element) => boolean) | undefined;
  selection: string[];
  editingText: string | null;
  recording: { rec: string; start: number } | null;
  onSelect: (pageId: string, ids: string[]) => void;
  onChange: (pageId: string, elements: Element[], before?: Element[]) => void;
  onEditText: (pageId: string, id: string | null) => void;
  onPen: () => void;
  onFocus: (pageId: string) => void;
  renderSelectionMenu: (box: Box) => ReactNode;
};

/** Touch pointers currently on any page; a second finger turns drawing into pinch/scroll. */
export const activeTouches = new Set<number>();
/** True while an Apple Pencil / stylus is touching a page: palms and stray fingers are ignored. */
export const penState = { down: false, lastUp: 0 };
/** A stylus touched the page within the last moment (palm often lands just before/after the pencil). */
export const penRecently = () => penState.down || Date.now() - penState.lastUp < 400;

type Gesture =
  | {
      kind: "ink";
      el: StrokeEl;
      last: number;
      lastXY: [number, number];
      holdTimer: number | null;
      snapped: Element | null;
    }
  | { kind: "erase"; before: Element[]; working: Element[] }
  | { kind: "lasso"; poly: number[] }
  | { kind: "box"; x0: number; y0: number; x1: number; y1: number }
  | { kind: "tape"; x0: number; y0: number; x1: number; y1: number }
  | { kind: "tap"; x: number; y: number; moved: boolean }
  | { kind: "laser" }
  | {
      kind: "pan";
      sx: number;
      sy: number;
      scroller: HTMLElement | null;
      left: number;
      top: number;
    };

export function PageCanvas(p: PageCanvasProps) {
  const { page, zoom } = p;
  const base = useRef<HTMLCanvasElement>(null);
  const over = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const pointerId = useRef<number | null>(null);
  const laser = useRef<{ x: number; y: number; t: number }[]>([]);
  const raf = useRef<number | null>(null);
  // Phones draw at up to 2x: sharper than that is invisible but costs a lot of memory and scroll smoothness.
  const dpr =
    typeof window === "undefined"
      ? 1
      : Math.min(window.devicePixelRatio || 1, window.matchMedia?.("(max-width: 767px)").matches ? 2 : 2.5);
  // Caps each page's pixel size (smaller on phones and low-memory devices) so a zoomed book
  // page never grows into a canvas that stalls or crashes the browser.
  const maxSide = lowMemory() ? 2600 : 4096;
  // Sharpness steps in quarter-octaves of the settled zoom: zooming only stretches the picture
  // (cheap, on the GPU) and the page is re-drawn once, when the zoom has settled.
  const dz = p.drawZoom ?? zoom;
  const stepZoom = Math.pow(2, Math.ceil(Math.log2(Math.max(0.05, dz)) * 4 - 0.05) / 4);
  const res = Math.min(stepZoom * dpr, maxSide / Math.max(page.w, page.h));
  const cssW = page.w * zoom,
    cssH = page.h * zoom;
  const hidden = useRef(new Set<string>());

  // Base layer
  useLayoutEffect(() => {
    const c = base.current;
    if (!c) return;
    if (!p.visible) {
      // Off-screen pages hand their memory back.
      if (c.width > 1) c.width = c.height = 1;
      return;
    }
    c.width = Math.round(page.w * res);
    c.height = Math.round(page.h * res);
    const ctx = c.getContext("2d")!;
    ctx.setTransform(res, 0, 0, res, 0, 0);
    drawPage(ctx, page, p.bg, {
      images: p.images,
      paper: page.paper,
      faded: p.faded,
      hidden: hidden.current,
    });
  }, [page, res, p.visible, p.bg, p.images, p.faded]);

  useEffect(() => {
    const c = over.current;
    if (!c || !p.visible) return;
    c.width = Math.round(page.w * res);
    c.height = Math.round(page.h * res);
    c.getContext("2d", { desynchronized: true });
  }, [res, p.visible, page.w, page.h]);

  const octx = () => {
    const c = over.current!;
    const ctx = c.getContext("2d")!;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, c.width, c.height);
    // Reset everything a previous tool may have left behind (the laser's glow, alpha,
    // blend mode, dashes) so the next tool's live stroke is drawn clean.
    ctx.shadowBlur = 0;
    ctx.shadowColor = "transparent";
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
    ctx.setLineDash([]);
    ctx.filter = "none";
    ctx.setTransform(res, 0, 0, res, 0, 0);
    return ctx;
  };
  const toPage = (e: { clientX: number; clientY: number }) => {
    const r = base.current!.getBoundingClientRect();
    return [(e.clientX - r.left) / zoom, (e.clientY - r.top) / zoom] as [number, number];
  };

  // Draw the live overlay at most once per animation frame for smooth inking.
  const frame = useRef<number | null>(null);
  const pending = useRef<(() => void) | null>(null);
  function paint(fn: () => void) {
    pending.current = fn;
    if (frame.current == null)
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        const f = pending.current;
        pending.current = null;
        f?.();
      });
  }
  function dropPaint() {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = null;
    pending.current = null;
  }

  const drawing = !p.readOnly && p.tools.tool !== "hand";
  const drawingRef = useRef(drawing);
  drawingRef.current = drawing;

  function pressure(e: PointerEvent | React.PointerEvent, speed: number) {
    const pc = p.tools.pencil;
    if (e.pointerType === "pen" && e.pressure > 0) {
      const gamma = pc.pressure === "soft" ? 0.6 : pc.pressure === "firm" ? 1.6 : 1;
      let v = Math.pow(Math.min(1, e.pressure), gamma);
      // Tilted pencil = lighter, thinner line (altitude 90° is upright).
      const alt = (e as PointerEvent & { altitudeAngle?: number }).altitudeAngle;
      if (pc.tilt && typeof alt === "number") v *= 0.45 + 0.55 * Math.min(1, alt / (Math.PI / 2));
      return Math.max(0.08, Math.min(1, v));
    }
    return Math.max(0.15, Math.min(1, 1 - speed / 2.2));
  }
  /** Steadies the nib position: weighted toward the previous point by the smoothing setting. */
  const smooth = useRef<[number, number] | null>(null);
  function steady(x: number, y: number): [number, number] {
    const k = Math.min(0.85, (p.tools.pencil.smoothing / 100) * 0.85);
    const s0 = smooth.current;
    const v: [number, number] = s0 ? [s0[0] * k + x * (1 - k), s0[1] * k + y * (1 - k)] : [x, y];
    smooth.current = v;
    return v;
  }
  function hoverNib(e: React.PointerEvent) {
    const t = p.tools.tool;
    if (!p.tools.pencil.hover || (t !== "pen" && t !== "highlighter" && t !== "eraser")) return;
    const [x, y] = toPage(e);
    const r = t === "pen" ? Math.max(1.5, p.tools.pen.width / 2) : t === "highlighter" ? p.tools.highlighter.width / 2 : p.tools.eraser.size;
    const color = t === "pen" ? p.tools.pen.color : t === "highlighter" ? p.tools.highlighter.color : "#178C8E";
    paint(() => {
      const ctx = octx();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = color;
      if (t !== "eraser") ctx.fill();
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = 1 / zoom;
      ctx.strokeStyle = t === "eraser" ? color : "rgba(10,46,48,.6)";
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
  }

  function onDown(e: React.PointerEvent) {
    p.onFocus(page.id);
    if (e.pointerType === "pen") {
      p.onPen();
      penState.down = true;
    }
    if (e.pointerType === "touch") {
      // Palm rejection: while the pencil is writing, ignore every finger/palm contact.
      if (penRecently()) return;
      activeTouches.add(e.pointerId);
      if (activeTouches.size > 1) {
        cancel();
        return;
      }
      if (!p.tools.fingerDraw && p.tools.tool !== "laser") {
        // Fingers scroll the notebook with the device's own scrolling: exact under the finger,
        // with the system's natural momentum (no extra glide that overshoots pages).
        return;
      }
    }
    if (e.button > 0) return;
    const [x, y] = toPage(e);
    const t = p.tools;
    if (!drawing) {
      if (e.pointerType === "mouse") {
        const sc = base.current!.closest("[data-graphite-scroller]") as HTMLElement | null;
        gesture.current = {
          kind: "pan",
          sx: e.clientX,
          sy: e.clientY,
          scroller: sc,
          left: sc?.scrollLeft ?? 0,
          top: sc?.scrollTop ?? 0,
        };
      } else gesture.current = { kind: "tap", x, y, moved: false };
      capture(e);
      return;
    }
    if (p.selection.length && t.tool !== "lasso") p.onSelect(page.id, []);
    switch (t.tool) {
      case "pen":
      case "highlighter": {
        const hl = t.tool === "highlighter";
        const el: StrokeEl = {
          id: uid(),
          kind: "stroke",
          tool: t.tool,
          style: hl ? "ball" : t.pen.style,
          color: hl ? t.highlighter.color : t.pen.color,
          width: hl ? t.highlighter.width : t.pen.width,
          points: [x, y, pressure(e, 0)],
        };
        if (p.recording) el.t = { rec: p.recording.rec, at: Date.now() - p.recording.start };
        gesture.current = {
          kind: "ink",
          el,
          last: performance.now(),
          lastXY: [x, y],
          holdTimer: null,
          snapped: null,
        };
        break;
      }
      case "eraser":
        gesture.current = { kind: "erase", before: page.elements, working: page.elements };
        eraseStep(x, y);
        break;
      case "lasso": {
        const box = unionBox(page.elements.filter((el) => p.selection.includes(el.id)));
        if (box && x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) return; // handled by selection overlay
        if (p.selection.length) p.onSelect(page.id, []);
        gesture.current = { kind: "lasso", poly: [x, y] };
        break;
      }
      case "shape":
        gesture.current =
          t.shape.kind === "auto"
            ? {
                kind: "ink",
                el: {
                  id: uid(),
                  kind: "stroke",
                  tool: "pen",
                  style: "ball",
                  color: t.shape.color,
                  width: t.shape.width,
                  points: [x, y, 0.5],
                },
                last: performance.now(),
                lastXY: [x, y],
                holdTimer: null,
                snapped: null,
              }
            : { kind: "box", x0: x, y0: y, x1: x, y1: y };
        break;
      case "tape":
        gesture.current = { kind: "tape", x0: x, y0: y, x1: x, y1: y };
        break;
      case "text":
        gesture.current = { kind: "tap", x, y, moved: false };
        break;
      case "laser":
        gesture.current = { kind: "laser" };
        laser.current.push({ x, y, t: performance.now() });
        runLaser();
        break;
      default:
        break;
    }
    capture(e);
  }
  function capture(e: React.PointerEvent) {
    smooth.current = toPage(e);
    pointerId.current = e.pointerId;
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  }

  function onMove(e: React.PointerEvent) {
    const g = gesture.current;
    if (
      g?.kind === "laser" ||
      (p.tools.tool === "laser" && e.pointerType === "mouse" && p.tools.laser.mode === "dot")
    ) {
      if (!g && e.buttons === 0 && p.tools.laser.mode !== "dot") return;
      const [x, y] = toPage(e);
      laser.current.push({ x, y, t: performance.now() });
      runLaser();
      return;
    }
    if (!g && e.pointerType === "pen" && e.buttons === 0 && drawing) return hoverNib(e);
    if (!g || e.pointerId !== pointerId.current) return;
    const evs = (e.nativeEvent as PointerEvent).getCoalescedEvents?.() ?? [e.nativeEvent];
    for (const ev of evs.length ? evs : [e.nativeEvent]) step(ev as PointerEvent);
  }

  function step(e: PointerEvent) {
    const g = gesture.current!;
    let [x, y] = toPage(e);
    switch (g.kind) {
      case "ink": {
        if (g.snapped) {
          if (Math.hypot(x - g.lastXY[0], y - g.lastXY[1]) > 2) resizeSnapped(g, x, y);
          return;
        }
        if (p.tools.pencil.smoothing > 0 && g.el.tool === "pen") [x, y] = steady(x, y);
        const now = performance.now();
        const dist = Math.hypot(x - g.lastXY[0], y - g.lastXY[1]);
        if (dist < 0.6 / zoom) return;
        const speed = dist / Math.max(1, now - g.last);
        if (p.tools.tool === "highlighter" && p.tools.highlighter.straight)
          g.el.points = [g.el.points[0]!, g.el.points[1]!, 0.5, x, y, 0.5];
        else g.el.points.push(x, y, pressure(e, speed));
        g.last = now;
        g.lastXY = [x, y];
        if (g.holdTimer) clearTimeout(g.holdTimer);
        if ((p.tools.holdToSnap || p.tools.tool === "shape") && g.el.tool === "pen")
          g.holdTimer = window.setTimeout(() => trySnap(g), p.tools.tool === "shape" ? 1 : 600);
        paint(() => drawStroke(octx(), g.el, page.paper));
        break;
      }
      case "erase":
        eraseStep(x, y);
        break;
      case "lasso": {
        g.poly.push(x, y);
        paint(() => {
          const ctx = octx();
          ctx.setLineDash([6, 5]);
          ctx.strokeStyle = "#178C8E";
          ctx.lineWidth = 1.5 / zoom;
          ctx.fillStyle = "rgba(23,140,142,0.07)";
          ctx.beginPath();
          ctx.moveTo(g.poly[0]!, g.poly[1]!);
          for (let i = 2; i < g.poly.length; i += 2) ctx.lineTo(g.poly[i]!, g.poly[i + 1]!);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        });
        break;
      }
      case "box": {
        g.x1 = x;
        g.y1 = y;
        paint(() => {
          const s = p.tools.shape;
          const sh = boxShape(
            s.kind === "auto" ? "rect" : s.kind,
            g.x0,
            g.y0,
            x,
            y,
            s.color,
            s.width,
            s.fill ? s.color : null,
          );
          const ctx = octx();
          drawElement(ctx, sh, { images: p.images, paper: page.paper });
        });
        break;
      }
      case "tape": {
        g.x1 = x;
        g.y1 = y;
        paint(() => {
          const ctx = octx();
          drawElement(
            ctx,
            {
              id: "",
              kind: "tape",
              color: p.tools.tape.color,
              width: p.tools.tape.width,
              points: [g.x0, g.y0, x, y],
              revealed: false,
            },
            { images: p.images, paper: page.paper },
          );
        });
        break;
      }
      case "tap":
        if (Math.hypot(x - g.x, y - g.y) > 6) g.moved = true;
        break;
      case "pan":
        if (g.scroller) {
          g.scroller.scrollLeft = g.left - (e.clientX - g.sx);
          g.scroller.scrollTop = g.top - (e.clientY - g.sy);
        }
        break;
      default:
        break;
    }
  }

  function trySnap(g: Extract<Gesture, { kind: "ink" }>) {
    if (gesture.current !== g) return;
    const shape = recognise(g.el.points, g.el.color, g.el.width);
    if (!shape) return;
    g.snapped = shape;
    const ctx = octx();
    drawElement(ctx, shape, { images: p.images, paper: page.paper });
  }
  function resizeSnapped(g: Extract<Gesture, { kind: "ink" }>, x: number, y: number) {
    const s = g.snapped!;
    if (s.kind !== "shape") return;
    if (s.shape === "line" || s.shape === "arrow") {
      s.points = [s.points[0]!, s.points[1]!, x, y];
    }
    const ctx = octx();
    drawElement(ctx, s, { images: p.images, paper: page.paper });
    g.lastXY = [x, y];
  }

  function eraseStep(x: number, y: number) {
    const g = gesture.current;
    if (g?.kind !== "erase") return;
    const t = p.tools.eraser;
    const r = t.size / 2;
    let changed = false;
    const out: Element[] = [];
    for (const el of g.working) {
      if (
        el.kind === "image" ||
        el.kind === "text" ||
        (t.highlighterOnly && !(el.kind === "stroke" && el.tool === "highlighter"))
      ) {
        out.push(el);
        continue;
      }
      if (t.mode === "stroke") {
        if (hit(el, x, y, r)) {
          changed = true;
          continue;
        }
        out.push(el);
      } else {
        const parts = eraseAt(el, x, y, r);
        if (parts) {
          changed = true;
          out.push(...parts);
        } else out.push(el);
      }
    }
    const ctx = octx();
    ctx.strokeStyle = "rgba(14,85,87,0.6)";
    ctx.lineWidth = 1 / zoom;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    if (changed) {
      g.working = out;
      p.onChange(page.id, out);
    }
  }

  function onUp(e: React.PointerEvent) {
    if (e.pointerType === "pen") {
      penState.down = false;
      penState.lastUp = Date.now();
    }
    dropPaint();
    if (e.pointerType === "touch") activeTouches.delete(e.pointerId);
    const g = gesture.current;
    if (!g || e.pointerId !== pointerId.current) {
      if (g?.kind === "laser") {
        gesture.current = null;
      }
      return;
    }
    gesture.current = null;
    pointerId.current = null;
    const ctx = over.current ? octx() : null;
    void ctx;
    switch (g.kind) {
      case "ink": {
        if (g.holdTimer) clearTimeout(g.holdTimer);
        let el: Element = g.snapped ?? g.el;
        if (p.tools.tool === "shape" && !g.snapped) {
          const s = recognise(g.el.points, g.el.color, g.el.width);
          if (s) el = s;
        }
        if (el.kind === "shape" && p.tools.tool === "shape" && p.tools.shape.fill && el.closed)
          el = { ...el, fill: el.color };
        if (g.el.t) el.t = g.el.t;
        p.onChange(page.id, [...page.elements, el], page.elements);
        break;
      }
      case "erase":
        if (g.working !== g.before) p.onChange(page.id, g.working, g.before);
        break;
      case "lasso": {
        if (g.poly.length < 6) break;
        const sel = lassoSelect(page.elements, g.poly, p.tools.lasso);
        p.onSelect(
          page.id,
          sel.map((s) => s.id),
        );
        break;
      }
      case "box": {
        if (Math.hypot(g.x1 - g.x0, g.y1 - g.y0) < 4) break;
        const s = p.tools.shape;
        const sh = boxShape(
          s.kind === "auto" ? "rect" : s.kind,
          g.x0,
          g.y0,
          g.x1,
          g.y1,
          s.color,
          s.width,
          s.fill ? s.color : null,
        );
        p.onChange(page.id, [...page.elements, sh], page.elements);
        break;
      }
      case "tape": {
        if (Math.hypot(g.x1 - g.x0, g.y1 - g.y0) < 6) {
          toggleTapeAt(g.x0, g.y0);
          break;
        }
        // Snap nearly-horizontal tape flat, like laying a strip of tape.
        const y1 = Math.abs(g.y1 - g.y0) < 12 ? g.y0 : g.y1;
        p.onChange(
          page.id,
          [
            ...page.elements,
            {
              id: uid(),
              kind: "tape",
              color: p.tools.tape.color,
              width: p.tools.tape.width,
              points: [g.x0, g.y0, g.x1, y1],
              revealed: false,
            },
          ],
          page.elements,
        );
        break;
      }
      case "tap": {
        if (g.moved) break;
        if (p.tools.tool === "text" && !p.readOnly) {
          const existing = [...page.elements]
            .reverse()
            .find((el) => el.kind === "text" && hit(el, g.x, g.y, 2));
          if (existing) {
            p.onEditText(page.id, existing.id);
            break;
          }
          const t = p.tools.text;
          const el: TextEl = {
            id: uid(),
            kind: "text",
            x: g.x,
            y: g.y - t.size * 0.6,
            w: Math.min(360, page.w - g.x - 16),
            h: t.size * 1.3 + 8,
            rotation: 0,
            text: "",
            size: t.size,
            color: t.color,
            font: t.font,
            bold: t.bold,
            italic: t.italic,
            align: t.align,
          };
          if (el.w < 80) {
            el.x = Math.max(8, page.w - 240);
            el.w = 230;
          }
          p.onChange(page.id, [...page.elements, el]);
          p.onEditText(page.id, el.id);
          break;
        }
        toggleTapeAt(g.x, g.y);
        break;
      }
      default:
        break;
    }
  }
  function toggleTapeAt(x: number, y: number) {
    const tape = [...page.elements].reverse().find((el) => el.kind === "tape" && hit(el, x, y, 2));
    if (tape && tape.kind === "tape")
      p.onChange(
        page.id,
        page.elements.map((el) => (el.id === tape.id ? { ...tape, revealed: !tape.revealed } : el)),
      );
  }
  function cancel() {
    dropPaint();
    const g = gesture.current;
    gesture.current = null;
    pointerId.current = null;
    if (g?.kind === "erase" && g.working !== g.before) p.onChange(page.id, g.before);
    if (over.current) octx();
  }
  useEffect(() => {
    if (activeTouches.size > 1 && gesture.current?.kind !== "ink") cancel();
  });

  function runLaser() {
    if (raf.current) return;
    const tick = () => {
      const now = performance.now();
      const life = p.tools.laser.mode === "dot" ? 120 : 900;
      laser.current = laser.current.filter((pt) => now - pt.t < life);
      const ctx = octx();
      const pts = laser.current;
      if (pts.length) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.shadowColor = p.tools.laser.color;
        ctx.shadowBlur = 12;
        for (let i = 1; i < pts.length; i++) {
          const a = 1 - (now - pts[i]!.t) / life;
          ctx.strokeStyle = p.tools.laser.color;
          ctx.globalAlpha = Math.max(0, a);
          ctx.lineWidth = 5 / Math.sqrt(zoom);
          ctx.beginPath();
          ctx.moveTo(pts[i - 1]!.x, pts[i - 1]!.y);
          ctx.lineTo(pts[i]!.x, pts[i]!.y);
          ctx.stroke();
        }
        const last = pts[pts.length - 1]!;
        ctx.globalAlpha = 1;
        ctx.fillStyle = p.tools.laser.color;
        ctx.beginPath();
        ctx.arc(last.x, last.y, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.shadowColor = "transparent";
        raf.current = requestAnimationFrame(tick);
      } else {
        raf.current = null;
        if (over.current) octx();
      }
    };
    raf.current = requestAnimationFrame(tick);
  }
  // Leaving the laser wipes its trail at once, so it never bleeds into the next tool.
  useEffect(() => {
    if (p.tools.tool === "laser") return;
    laser.current = [];
    if (raf.current) {
      cancelAnimationFrame(raf.current);
      raf.current = null;
    }
    if (over.current && p.visible) octx();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.tools.tool]);
  useEffect(
    () => () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    },
    [],
  );

  // Fingers pan natively. The pencil is stopped from scrolling by the touch listener below
  // (it cancels stylus touches), so drawing never moves the page. With finger drawing on,
  // the browser may not pan at all.
  const fingerInk = drawing && p.tools.fingerDraw;
  const touchAction = fingerInk ? "none" : "pan-x pan-y";
  useEffect(() => {
    const c = over.current;
    if (!c) return;
    const stop = (e: TouchEvent) => {
      const stylus = Array.from(e.changedTouches).some(
        (t) => (t as Touch & { touchType?: string }).touchType === "stylus",
      );
      // A pencil/stylus touch (or one landing while the pencil writes) never scrolls the book.
      if ((stylus || penRecently()) && drawingRef.current && e.cancelable) e.preventDefault();
    };
    c.addEventListener("touchstart", stop, { passive: false });
    c.addEventListener("touchmove", stop, { passive: false });
    return () => {
      c.removeEventListener("touchstart", stop);
      c.removeEventListener("touchmove", stop);
    };
  }, [p.visible]);
  const cursor = !drawing
    ? "grab"
    : p.tools.tool === "text"
      ? "text"
      : p.tools.tool === "lasso"
        ? "crosshair"
        : p.tools.tool === "eraser"
          ? "cell"
          : "crosshair";

  return (
    <div
      data-page={page.id}
      className="relative mx-auto shadow-[0_2px_14px_rgba(10,46,48,0.14)] ring-1 ring-black/5"
      style={{ width: cssW, height: cssH, background: page.paper }}
    >
      {p.page.pdf && !p.bg && <div aria-hidden className="graphite-page-loading absolute inset-0" />}
      {p.visible && (
        <>
          <canvas ref={base} className="absolute inset-0" style={{ width: cssW, height: cssH }} />
          <canvas
            ref={over}
            className="absolute inset-0"
            style={{ width: cssW, height: cssH, touchAction, cursor, WebkitUserSelect: "none", userSelect: "none", WebkitTouchCallout: "none" } as React.CSSProperties}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
            onPointerCancel={(e) => {
              if (e.pointerType === "pen") {
                penState.down = false;
                penState.lastUp = Date.now();
              }
              if (e.pointerType === "touch" && gesture.current?.kind === "ink" && e.pointerId !== pointerId.current) return;
              activeTouches.delete(e.pointerId);
              cancel();
            }}
            onPointerLeave={(e) => {
              if (e.pointerType === "pen" && !gesture.current) paint(() => void octx());
            }}
            onContextMenu={(e) => e.preventDefault()}
          />
          {!!p.selection.length && <Selection {...p} />}
          {p.editingText && <TextEditor {...p} id={p.editingText} />}
        </>
      )}
    </div>
  );
}

function Selection(p: PageCanvasProps) {
  const { page, zoom } = p;
  const sel = page.elements.filter((e) => p.selection.includes(e.id));
  const box = unionBox(sel);
  const drag = useRef<{
    mode: "move" | "scale" | "rotate";
    sx: number;
    sy: number;
    before: Element[];
    box: Box;
  } | null>(null);
  const [angle, setAngle] = useState(0);
  if (!box) return null;
  const pad = 6 / zoom;
  const start = (mode: "move" | "scale" | "rotate") => (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { mode, sx: e.clientX, sy: e.clientY, before: page.elements, box };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = (e.clientX - d.sx) / zoom,
      dy = (e.clientY - d.sy) / zoom;
    const ids = new Set(p.selection);
    let m;
    let rot = 0;
    let scale = 1;
    if (d.mode === "move") m = translate(dx, dy);
    else if (d.mode === "scale") {
      scale = Math.max(0.1, (d.box.w + dx + d.box.h + dy) / (d.box.w + d.box.h));
      m = scaleAbout(scale, scale, d.box.x, d.box.y);
    } else {
      const cx = d.box.x + d.box.w / 2,
        cy = d.box.y + d.box.h / 2;
      const r = (e.target as HTMLElement).closest("[data-page]")!.getBoundingClientRect();
      const px = (e.clientX - r.left) / zoom,
        py = (e.clientY - r.top) / zoom;
      rot = Math.atan2(py - cy, px - cx) + Math.PI / 2;
      if (e.shiftKey) rot = Math.round(rot / (Math.PI / 12)) * (Math.PI / 12);
      setAngle(rot);
      m = rotateAbout(rot, cx, cy);
    }
    p.onChange(
      page.id,
      d.before.map((el) => (ids.has(el.id) ? transform(el, m, rot, scale) : el)),
    );
  };
  const end = () => {
    const d = drag.current;
    drag.current = null;
    setAngle(0);
    if (d) p.onChange(page.id, page.elements, d.before);
  };
  const s = {
    left: (box.x - pad) * zoom,
    top: (box.y - pad) * zoom,
    width: (box.w + pad * 2) * zoom,
    height: (box.h + pad * 2) * zoom,
  };
  return (
    <>
      <div
        className="absolute z-10 cursor-move rounded-sm border-2 border-dashed border-[#178C8E] bg-[#178C8E]/5"
        style={{ ...s, touchAction: "none" }}
        onPointerDown={start("move")}
        onPointerMove={move}
        onPointerUp={end}
        onPointerCancel={end}
      >
        <span
          className="absolute -right-2.5 -bottom-2.5 h-5 w-5 cursor-nwse-resize rounded-full border-2 border-white bg-[#178C8E] shadow"
          onPointerDown={start("scale")}
          onPointerMove={move}
          onPointerUp={end}
        />
        <span
          className="absolute left-1/2 -top-8 h-5 w-5 -translate-x-1/2 cursor-grab rounded-full border-2 border-white bg-[#0e5557] shadow"
          title="Rotate"
          onPointerDown={start("rotate")}
          onPointerMove={move}
          onPointerUp={end}
        />
        <span className="pointer-events-none absolute left-1/2 -top-3 h-3 w-px -translate-x-1/2 bg-[#178C8E]" />
        {angle !== 0 && (
          <span className="pointer-events-none absolute -top-14 left-1/2 -translate-x-1/2 rounded bg-black/70 px-1.5 text-[10px] text-white">
            {Math.round((angle * 180) / Math.PI)}°
          </span>
        )}
      </div>
      {!drag.current && (
        <div
          className="absolute z-20"
          style={{ left: Math.max(0, s.left), top: s.top > 56 ? s.top - 52 : s.top + s.height + 8 }}
        >
          {p.renderSelectionMenu(box)}
        </div>
      )}
    </>
  );
}

function TextEditor(p: PageCanvasProps & { id: string }) {
  const { page, zoom } = p;
  const el = page.elements.find((e) => e.id === p.id);
  const ref = useRef<HTMLTextAreaElement>(null);
  const before = useRef<Element[]>(page.elements);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  // Toolbar changes apply to the box being edited.
  const t = p.tools.text;
  useEffect(() => {
    if (!el || el.kind !== "text") return;
    if (
      el.font !== t.font ||
      el.size !== t.size ||
      el.color !== t.color ||
      el.bold !== t.bold ||
      el.italic !== t.italic ||
      el.align !== t.align
    )
      update({
        font: t.font,
        size: t.size,
        color: t.color,
        bold: t.bold,
        italic: t.italic,
        align: t.align,
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.font, t.size, t.color, t.bold, t.italic, t.align]);
  if (!el || el.kind !== "text") return null;
  function update(patch: Partial<TextEl>) {
    const cur = page.elements.find((e) => e.id === p.id) as TextEl | undefined;
    if (!cur) return;
    const next = { ...cur, ...patch };
    const ctx = document.createElement("canvas").getContext("2d")!;
    next.h = measureText(ctx, next);
    p.onChange(
      page.id,
      page.elements.map((e) => (e.id === p.id ? next : e)),
    );
  }
  function finish() {
    const cur = page.elements.find((e) => e.id === p.id);
    if (cur?.kind === "text" && !cur.text.trim())
      p.onChange(
        page.id,
        page.elements.filter((e) => e.id !== p.id),
        before.current.some((e) => e.id === p.id) ? before.current : undefined,
      );
    else p.onChange(page.id, page.elements, before.current);
    p.onEditText(page.id, null);
  }
  return (
    <textarea
      ref={ref}
      value={el.text}
      onChange={(e) => update({ text: e.target.value })}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === "Escape") (e.target as HTMLTextAreaElement).blur();
        e.stopPropagation();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      placeholder="Type…"
      className="absolute z-20 resize-none overflow-hidden rounded border-2 border-[#178C8E] bg-white/80 p-1 outline-none dark:bg-black/30"
      style={{
        left: el.x * zoom,
        top: el.y * zoom,
        width: el.w * zoom,
        height: Math.max(el.h, el.size * 1.3 + 8) * zoom + 4,
        fontSize: el.size * zoom,
        lineHeight: 1.3,
        fontFamily: FONT_FAMILY[el.font],
        fontWeight: el.bold ? 700 : 400,
        fontStyle: el.italic ? "italic" : "normal",
        textAlign: el.align,
        color: el.color,
      }}
    />
  );
}

export function selectionBox(page: Page, ids: string[]) {
  return unionBox(page.elements.filter((e) => ids.includes(e.id)));
}
export { bbox };
