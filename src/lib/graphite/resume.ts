/**
 * Remembers where the reader was in Graphite, on this device:
 * - the spot inside each notebook (page + how far down that page), and
 * - which notebook was open when they left Graphite, so coming back reopens it
 *   directly instead of making them dig through folders again.
 */
export type GraphitePosition = { pid: string; i: number; f: number };
export type GraphiteOpen = { kind: "nb" | "deck"; id: string };

const posKey = (id: string) => `graphite-pos:${id}`;
const openKey = (userId: string) => `graphite-open:${userId}`;

function read<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}
function write(key: string, value: unknown) {
  try {
    if (value == null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage full or blocked */
  }
}

export function readGraphitePosition(notebookId: string): GraphitePosition | null {
  const p = read<GraphitePosition>(posKey(notebookId));
  return p && typeof p.pid === "string" && Number.isFinite(p.i) ? p : null;
}
export function saveGraphitePosition(notebookId: string, pos: GraphitePosition) {
  write(posKey(notebookId), {
    pid: pos.pid,
    i: Math.max(0, pos.i),
    f: Math.round(pos.f * 1000) / 1000,
  });
}

export function readGraphiteOpen(userId: string): GraphiteOpen | null {
  const o = read<GraphiteOpen>(openKey(userId));
  return o && (o.kind === "nb" || o.kind === "deck") && typeof o.id === "string" ? o : null;
}
export function saveGraphiteOpen(userId: string, open: GraphiteOpen | null) {
  write(openKey(userId), open);
}
