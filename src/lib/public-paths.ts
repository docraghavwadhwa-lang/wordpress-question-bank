/** Public information pages that render without the sign-in, device and onboarding checks. */
const EXACT = new Set(["/plans", "/guide", "/app", "/faq", "/about", "/subjects", "/blog", "/neet-pg-question-bank", "/inicet-question-bank", "/fmge-question-bank", "/tools/daily-mcq-target"]);
const PREFIXES = ["/subjects/", "/blog/"];

export function isPublicSeoPath(pathname: string): boolean {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return EXACT.has(path) || PREFIXES.some((p) => path.startsWith(p));
}
