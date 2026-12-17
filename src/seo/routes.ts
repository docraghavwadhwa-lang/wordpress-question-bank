// Every public, indexable URL. The sitemap and llms.txt are generated from this list (scripts/generate-seo-files.ts).
import { POSTS } from "./blog";
import { EXAMS, SUBJECTS } from "./content";

export type SitemapEntry = { path: string; changefreq: "weekly" | "monthly" | "yearly"; priority: number; lastmod: string };
const UPDATED = "2026-12-10";

export const SITEMAP: SitemapEntry[] = [
  { path: "/", changefreq: "weekly", priority: 1.0, lastmod: UPDATED },
  ...EXAMS.map((e) => ({ path: `/${e.slug}`, changefreq: "monthly" as const, priority: 0.9, lastmod: UPDATED })),
  { path: "/subjects", changefreq: "monthly", priority: 0.9, lastmod: UPDATED },
  ...SUBJECTS.map((s) => ({ path: `/subjects/${s.slug}`, changefreq: "monthly" as const, priority: 0.8, lastmod: UPDATED })),
  { path: "/plans", changefreq: "weekly", priority: 0.8, lastmod: UPDATED },
  { path: "/guide", changefreq: "monthly", priority: 0.7, lastmod: UPDATED },
  { path: "/app", changefreq: "monthly", priority: 0.7, lastmod: UPDATED },
  { path: "/faq", changefreq: "monthly", priority: 0.7, lastmod: UPDATED },
  { path: "/about", changefreq: "yearly", priority: 0.5, lastmod: UPDATED },
  { path: "/blog", changefreq: "weekly", priority: 0.7, lastmod: UPDATED },
  ...POSTS.map((p) => ({ path: `/blog/${p.slug}`, changefreq: "monthly" as const, priority: 0.6, lastmod: p.updated })),
  { path: "/als", changefreq: "monthly", priority: 0.6, lastmod: "2026-12-15" },
  { path: "/myasthenia-gravis", changefreq: "monthly", priority: 0.6, lastmod: "2026-12-17" },
  { path: "/copd", changefreq: "monthly", priority: 0.6, lastmod: "2026-12-17" },
  { path: "/tools/daily-mcq-target", changefreq: "monthly", priority: 0.6, lastmod: UPDATED },
  { path: "/contact", changefreq: "yearly", priority: 0.3, lastmod: "2026-12-08" },
  { path: "/privacy", changefreq: "yearly", priority: 0.3, lastmod: "2026-12-08" },
  { path: "/terms", changefreq: "yearly", priority: 0.3, lastmod: "2026-12-08" },
  { path: "/refund-policy", changefreq: "yearly", priority: 0.3, lastmod: "2026-12-08" },
  { path: "/shipping-policy", changefreq: "yearly", priority: 0.3, lastmod: "2026-12-08" },
  { path: "/delete-account", changefreq: "yearly", priority: 0.2, lastmod: "2026-12-04" },
];
