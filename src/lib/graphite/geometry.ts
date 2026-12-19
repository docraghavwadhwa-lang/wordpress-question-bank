import type { Element, ShapeEl } from "./types";
import { uid } from "./types";

export type Box = { x: number; y: number; w: number; h: number };

const step = (e: Element) => (e.kind === "stroke" ? 3 : 2);
export function hasPoints(e: Element): e is Extract<Element, { points: number[] }> {
  return e.kind === "stroke" || e.kind === "shape" || e.kind === "tape";
}

export function bbox(e: Element): Box {
  if (!hasPoints(e)) {
    if (!e.rotation) return { x: e.x, y: e.y, w: e.w, h: e.h };
    const cs = corners(e);
    const xs = cs.map((c) => c[0]),
      ys = cs.map((c) => c[1]);
    return {
      x: Math.min(...xs),
      y: Math.min(...ys),
      w: Math.max(...xs) - Math.min(...xs),
      h: Math.max(...ys) - Math.min(...ys),
    };
  }
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  const s = step(e);
  for (let i = 0; i < e.points.length; i += s) {
    const x = e.points[i]!,
      y = e.points[i + 1]!;
    if (x < x0) x0 = x;
    if (y < y0) y0 = y;
    if (x > x1) x1 = x;
    if (y > y1) y1 = y;
  }
  const pad = "width" in e ? e.width / 2 : 0;
  return { x: x0 - pad, y: y0 - pad, w: x1 - x0 + pad * 2, h: y1 - y0 + pad * 2 };
}
export function unionBox(els: Element[]): Box | null {
  if (!els.length) return null;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const e of els) {
    const b = bbox(e);
    x0 = Math.min(x0, b.x);
    y0 = Math.min(y0, b.y);
    x1 = Math.max(x1, b.x + b.w);
    y1 = Math.max(y1, b.y + b.h);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
function corners(e: { x: number; y: number; w: number; h: number; rotation: number }) {
  const cx = e.x + e.w / 2,
    cy = e.y + e.h / 2,
    c = Math.cos(e.rotation),
    s = Math.sin(e.rotation);
  return [
    [e.x, e.y],
    [e.x + e.w, e.y],
    [e.x + e.w, e.y + e.h],
    [e.x, e.y + e.h],
  ].map(
    ([x, y]) =>
      [cx + (x! - cx) * c - (y! - cy) * s, cy + (x! - cx) * s + (y! - cy) * c] as [number, number],
  );
}

export function segDist(px: number, py: number, x0: number, y0: number, x1: number, y1: number) {
  const dx = x1 - x0,
    dy = y1 - y0,
    L = dx * dx + dy * dy;
  let t = L ? ((px - x0) * dx + (py - y0) * dy) / L : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x0 + t * dx), py - (y0 + t * dy));
}

/** Is page point (x, y) within r of the element's ink? */
export function hit(e: Element, x: number, y: number, r: number) {
  if (!hasPoints(e)) {
    const b = bbox(e);
    return x >= b.x - r && x <= b.x + b.w + r && y >= b.y - r && y <= b.y + b.h + r;
  }
  const s = step(e),
    p = e.points,
    extra = ("width" in e ? e.width / 2 : 0) + r;
  if (p.length <= s) return Math.hypot(p[0]! - x, p[1]! - y) <= extra;
  for (let i = s; i < p.length; i += s)
    if (segDist(x, y, p[i - s]!, p[i - s + 1]!, p[i]!, p[i + 1]!) <= extra) return true;
  if (e.kind === "shape" && e.closed) {
    if (segDist(x, y, p[p.length - 2]!, p[p.length - 1]!, p[0]!, p[1]!) <= extra) return true;
    if (e.fill && pointInPoly(x, y, p, 2)) return true;
  }
  return false;
}

export function pointInPoly(x: number, y: number, poly: number[], s = 2) {
  let inside = false;
  for (let i = 0, j = poly.length - s; i < poly.length; j = i, i += s) {
    const xi = poly[i]!,
      yi = poly[i + 1]!,
      xj = poly[j]!,
      yj = poly[j + 1]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Elements mostly inside a lasso polygon (flat x,y list). */
export function lassoSelect(
  els: Element[],
  poly: number[],
  kinds: { ink: boolean; images: boolean; text: boolean },
) {
  return els.filter((e) => {
    if ((e.kind === "stroke" || e.kind === "shape" || e.kind === "tape") && !kinds.ink)
      return false;
    if (e.kind === "image" && !kinds.images) return false;
    if (e.kind === "text" && !kinds.text) return false;
    if (!hasPoints(e)) {
      const b = bbox(e);
      return pointInPoly(b.x + b.w / 2, b.y + b.h / 2, poly);
    }
    const s = step(e);
    let inside = 0,
      total = 0;
    for (let i = 0; i < e.points.length; i += s) {
      total++;
      if (pointInPoly(e.points[i]!, e.points[i + 1]!, poly)) inside++;
    }
    return total > 0 && inside / total >= 0.5;
  });
}

/** Partial eraser: splits ink around the eraser circle. Returns null when untouched. */
export function eraseAt(e: Element, x: number, y: number, r: number): Element[] | null {
  if (!hasPoints(e) || !hit(e, x, y, r)) return null;
  const s = step(e),
    p = e.points;
  const pieces: number[][] = [];
  let cur: number[] = [];
  const closed = e.kind === "shape" && e.closed;
  const pts = closed ? [...p, p[0]!, p[1]!] : p;
  for (let i = 0; i < pts.length; i += s) {
    const px = pts[i]!,
      py = pts[i + 1]!;
    if (Math.hypot(px - x, py - y) <= r + ("width" in e ? e.width / 2 : 0)) {
      if (cur.length) pieces.push(cur);
      cur = [];
    } else cur.push(...pts.slice(i, i + s));
  }
  if (cur.length) pieces.push(cur);
  return pieces
    .filter((pc) => pc.length >= s * 2)
    .map(
      (pc) =>
        ({
          ...e,
          id: uid(),
          points: pc,
          ...(e.kind === "shape" ? { closed: false, shape: "polygon", fill: null } : {}),
        }) as Element,
    );
}

export type Matrix = [number, number, number, number, number, number]; // a b c d e f
export const translate = (dx: number, dy: number): Matrix => [1, 0, 0, 1, dx, dy];
export function scaleAbout(sx: number, sy: number, ox: number, oy: number): Matrix {
  return [sx, 0, 0, sy, ox - sx * ox, oy - sy * oy];
}
export function rotateAbout(a: number, ox: number, oy: number): Matrix {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, s, -s, c, ox - c * ox + s * oy, oy - s * ox - c * oy];
}
const apply = (m: Matrix, x: number, y: number) =>
  [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] as const;

/** Applies a transform; rotation angle passed separately for boxed elements (text, images). */
export function transform(e: Element, m: Matrix, rot = 0, scale = 1): Element {
  if (hasPoints(e)) {
    const s = step(e),
      p = e.points.slice();
    for (let i = 0; i < p.length; i += s) {
      const [x, y] = apply(m, p[i]!, p[i + 1]!);
      p[i] = x;
      p[i + 1] = y;
    }
    return {
      ...e,
      points: p,
      ...("width" in e && scale !== 1 ? { width: Math.max(0.5, e.width * Math.sqrt(scale)) } : {}),
    } as Element;
  }
  const [cx, cy] = apply(m, e.x + e.w / 2, e.y + e.h / 2);
  const w = e.w * scale,
    h = e.h * scale;
  const out = { ...e, x: cx - w / 2, y: cy - h / 2, w, h, rotation: e.rotation + rot };
  if (e.kind === "text" && scale !== 1) (out as typeof e).size = Math.max(6, e.size * scale);
  return out as Element;
}

/* ---------- Shape recognition (hold-to-snap and the shape tool) ---------- */
function simplify(pts: [number, number][], eps: number): [number, number][] {
  if (pts.length < 3) return pts;
  let max = 0,
    idx = 0;
  const a = pts[0]!,
    b = pts[pts.length - 1]!;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = segDist(pts[i]![0], pts[i]![1], a[0], a[1], b[0], b[1]);
    if (d > max) {
      max = d;
      idx = i;
    }
  }
  if (max > eps) {
    const l = simplify(pts.slice(0, idx + 1), eps),
      r = simplify(pts.slice(idx), eps);
    return [...l.slice(0, -1), ...r];
  }
  return [a, b];
}

/** Turns a rough freehand stroke into a clean shape, or null if it doesn't look like one. */
export function recognise(points: number[], color: string, width: number): ShapeEl | null {
  const pts: [number, number][] = [];
  for (let i = 0; i < points.length; i += 3) pts.push([points[i]!, points[i + 1]!]);
  if (pts.length < 4) return null;
  let len = 0;
  for (let i = 1; i < pts.length; i++)
    len += Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]);
  if (len < 24) return null;
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys),
    diag = Math.hypot(x1 - x0, y1 - y0);
  const a = pts[0]!,
    b = pts[pts.length - 1]!;
  const gap = Math.hypot(a[0] - b[0], a[1] - b[1]);
  const base = { id: uid(), kind: "shape" as const, color, width, fill: null };
  // Straight line
  const dev = Math.max(...pts.map((p) => segDist(p[0], p[1], a[0], a[1], b[0], b[1])));
  if (gap > len * 0.8 && dev < Math.max(6, gap * 0.07))
    return { ...base, shape: "line", closed: false, points: [a[0], a[1], b[0], b[1]] };
  // Open stroke with a hook at the end = arrow
  if (gap > diag * 0.5) {
    const s = simplify(pts, diag * 0.08);
    if (s.length >= 3 && s.length <= 5) {
      const body = Math.hypot(s[1]![0] - s[0]![0], s[1]![1] - s[0]![1]);
      if (body > len * 0.55)
        return {
          ...base,
          shape: "arrow",
          closed: false,
          points: [s[0]![0], s[0]![1], s[1]![0], s[1]![1]],
        };
    }
    return null;
  }
  if (gap > diag * 0.3) return null;
  // Closed shapes
  const cx = xs.reduce((s, v) => s + v, 0) / xs.length,
    cy = ys.reduce((s, v) => s + v, 0) / ys.length;
  const rx = (x1 - x0) / 2,
    ry = (y1 - y0) / 2;
  const ellErr =
    pts.reduce(
      (s, p) =>
        s +
        Math.abs(Math.hypot((p[0] - (x0 + rx)) / (rx || 1), (p[1] - (y0 + ry)) / (ry || 1)) - 1),
      0,
    ) / pts.length;
  const simp = simplify([...pts, a], diag * 0.09);
  const verts = simp.slice(0, -1);
  const corners = verts.length;
  if (corners === 3) return { ...base, shape: "triangle", closed: true, points: verts.flat() };
  if (corners === 4) {
    const angles = verts.map((v, i) => {
      const p = verts[(i + 3) % 4]!,
        n = verts[(i + 1) % 4]!;
      const a1 = Math.atan2(p[1] - v[1], p[0] - v[0]),
        a2 = Math.atan2(n[1] - v[1], n[0] - v[0]);
      let d = Math.abs(a1 - a2);
      if (d > Math.PI) d = 2 * Math.PI - d;
      return d;
    });
    if (angles.every((an) => Math.abs(an - Math.PI / 2) < 0.4))
      return { ...base, shape: "rect", closed: true, points: [x0, y0, x1, y0, x1, y1, x0, y1] };
    return { ...base, shape: "polygon", closed: true, points: verts.flat() };
  }
  if (ellErr < 0.2) return ellipse(base, x0 + rx, y0 + ry, rx, ry);
  if (corners >= 5 && corners <= 8)
    return { ...base, shape: "polygon", closed: true, points: verts.flat() };
  void cx;
  void cy;
  return null;
}
export function ellipse(
  base: Omit<ShapeEl, "shape" | "closed" | "points">,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): ShapeEl {
  const pts: number[] = [];
  for (let i = 0; i < 64; i++) {
    const t = (i / 64) * Math.PI * 2;
    pts.push(cx + rx * Math.cos(t), cy + ry * Math.sin(t));
  }
  return { ...base, shape: "ellipse", closed: true, points: pts };
}
/** Shapes from the shape picker, drawn by dragging a box. */
export function boxShape(
  kind: ShapeEl["shape"],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  width: number,
  fill: string | null,
): ShapeEl {
  const base = { id: uid(), kind: "shape" as const, color, width, fill };
  const l = Math.min(x0, x1),
    r = Math.max(x0, x1),
    t = Math.min(y0, y1),
    b = Math.max(y0, y1);
  switch (kind) {
    case "line":
      return { ...base, fill: null, shape: "line", closed: false, points: [x0, y0, x1, y1] };
    case "arrow":
      return { ...base, fill: null, shape: "arrow", closed: false, points: [x0, y0, x1, y1] };
    case "ellipse":
      return ellipse(base, (l + r) / 2, (t + b) / 2, (r - l) / 2, (b - t) / 2);
    case "triangle":
      return { ...base, shape: "triangle", closed: true, points: [(l + r) / 2, t, r, b, l, b] };
    default:
      return { ...base, shape: "rect", closed: true, points: [l, t, r, t, r, b, l, b] };
  }
}
