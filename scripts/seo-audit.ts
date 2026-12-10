// Crawls every URL in the live sitemap and flags SEO problems in the raw (server-rendered) HTML.
// Run monthly: bun scripts/seo-audit.ts [https://elixir.nirmayacare.com]
const base = (process.argv[2] ?? "https://elixir.nirmayacare.com").replace(/\/$/, "");
const sitemap = await (await fetch(`${base}/sitemap.xml`)).text();
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]!.replace("https://elixir.nirmayacare.com", base));
const titles = new Map<string, string>();
let problems = 0;
for (const url of urls) {
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" }, redirect: "manual" });
  const html = await res.text();
  const issues: string[] = [];
  if (res.status !== 200) issues.push(`status ${res.status}`);
  const title = html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "";
  const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? "";
  const h1s = html.match(/<h1[\s>]/g)?.length ?? 0;
  const text = html.slice(html.indexOf("<body")).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  if (!title) issues.push("no title");
  else if (title.length > 65) issues.push(`title ${title.length} chars`);
  if (!desc) issues.push("no meta description");
  else if (desc.length > 165) issues.push(`description ${desc.length} chars`);
  if (h1s !== 1) issues.push(`${h1s} h1 tags`);
  if (!/rel="canonical"/.test(html)) issues.push("no canonical");
  if (/name="robots" content="noindex/.test(html)) issues.push("noindex on a sitemap URL");
  const legal = /\/(contact|privacy|terms|refund-policy|shipping-policy|delete-account)$/.test(url);
  if (!legal && !html.includes("application/ld+json")) issues.push("no structured data");
  if (text < 80) issues.push(`only ${text} words in raw HTML`);
  if (titles.has(title)) issues.push(`duplicate title with ${titles.get(title)}`);
  titles.set(title, url);
  if (issues.length) problems++;
  console.log(`${issues.length ? "✗" : "✓"} ${url}${issues.length ? "  — " + issues.join("; ") : ""}`);
}
console.log(`\n${urls.length} URLs checked, ${problems} with problems.`);
