/**
 * Many questions carry two versions of the same stem separated by a lone "OR":
 * a clinical vignette first, then a single-line version. Split them so the
 * student sees one at a time.
 */
export type StemVersions = { vignette: string; oneLiner: string };
export type StemVersion = "vignette" | "oneLiner";

const SPACE = String.raw`(?:\s|&nbsp;|&#160;|\u00a0)*`;
const OPEN_INLINE = String.raw`(?:<(?:strong|b|em|i|u|span|font|mark)\b[^>]*>${SPACE})*`;
const CLOSE_INLINE = String.raw`(?:${SPACE}<\/(?:strong|b|em|i|u|span|font|mark)>)*`;
const DECOR = String.raw`[-–—_=*~•.:\s]*`;
const WORD = String.raw`${OPEN_INLINE}${SPACE}${DECOR}\(?\[?OR\]?\)?${DECOR}${SPACE}${CLOSE_INLINE}`;

/** "OR" alone in its own paragraph/block. */
const BLOCK = new RegExp(String.raw`<(p|div|h[1-6]|li|center|blockquote)\b[^>]*>${SPACE}${WORD}${SPACE}<\/\1>`, "i");
/** "OR" alone on its own line (between line breaks / newlines / blocks). */
const LINE = new RegExp(String.raw`(?:<br\s*\/?>|\n|<\/(?:p|div|li|h[1-6])>)${SPACE}${WORD}${SPACE}(?=<br\s*\/?>|\n|<(?:p|div|ul|ol|li|h[1-6])\b)`, "i");
/** Capital "OR" between two sentences, e.g. "…diagnosis? OR Which of…". */
const INLINE = new RegExp(String.raw`(?<=[.?!:)\]])(?:\s|&nbsp;|&#160;|\u00a0)+${OPEN_INLINE}OR${CLOSE_INLINE}(?:\s|&nbsp;|&#160;|\u00a0)+(?=(?:<[^>]+>)*[A-Z0-9“"(])`);

function hasText(html: string) {
  return html.replace(/<img\b[^>]*>/gi, "x").replace(/<[^>]*>/g, "").replace(/&nbsp;|&#160;|\u00a0/g, " ").trim().length > 0;
}

export function splitStemVersions(html: string | null | undefined): StemVersions | null {
  if (!html) return null;
  for (const re of [BLOCK, LINE, INLINE]) {
    const m = re.exec(html);
    if (!m || m.index === undefined) continue;
    let vignette = html.slice(0, m.index);
    let oneLiner = html.slice(m.index + m[0].length);
    // A line-break match consumed the closing tag of the block before it.
    if (re === LINE && /^<\//.test(m[0])) vignette += m[0].match(/^<\/[a-z0-9]+>/i)?.[0] ?? "";
    vignette = vignette.trim();
    oneLiner = oneLiner.replace(/^(?:\s|<br\s*\/?>)+/i, "").trim();
    if (hasText(vignette) && hasText(oneLiner)) return { vignette, oneLiner };
  }
  return null;
}

const KEY = "elixir:question-version";
export function readStemVersion(): StemVersion {
  try { return localStorage.getItem(KEY) === "oneLiner" ? "oneLiner" : "vignette"; } catch { return "vignette"; }
}
export function saveStemVersion(v: StemVersion) {
  try { localStorage.setItem(KEY, v); } catch { /* Storage may be disabled. */ }
}
