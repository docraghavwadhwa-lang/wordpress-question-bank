// Regenerates public/sitemap.xml and public/llms.txt from src/seo. Run: bun scripts/generate-seo-files.ts
import { writeFileSync } from "node:fs";
import { SITE_URL } from "../src/lib/seo";
import { SITEMAP } from "../src/seo/routes";
import { EXAMS, SUBJECTS, QUESTIONS_HEADLINE, FAQS } from "../src/seo/content";
import { POSTS } from "../src/seo/blog";

const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SITEMAP.map((e) => `  <url>
    <loc>${SITE_URL}${e.path}</loc>
    <lastmod>${e.lastmod}</lastmod>
    <changefreq>${e.changefreq}</changefreq>
    <priority>${e.priority.toFixed(1)}</priority>
  </url>`).join("\n")}
</urlset>
`;
writeFileSync("public/sitemap.xml", xml);

const llms = `# Elixir by Nirmaya Care

> Elixir is a medical MCQ question bank for NEET PG, INI-CET, FMGE and MBBS students in India: ${QUESTIONS_HEADLINE} questions across all 19 MBBS subjects, each with a detailed explanation, on the web (${SITE_URL}) and in an Android app that works offline.

Key facts:
- Covers all 19 MBBS subjects, organised chapter by chapter.
- Quiz mode (answer after each question) and timed Test mode; Mistake Vault, bookmarks, Beat the Clock, Question of the Day, streaks and subject-wise accuracy.
- Free chapter samples in every subject after Google sign-in; 14-day full-access trial on request; paid Pro plans (Reagent, Catalyst, Panacea) for 1, 2 or 3 years, bought on the website via Cashfree.
- Operated by RAGHAV TUTION CENTER. Contact: elixir@nirmayacare.com, +91 9108630772.

## Exam pages
${EXAMS.map((e) => `- [${e.h1}](${SITE_URL}/${e.slug}): ${e.description}`).join("\n")}

## Subjects
${SUBJECTS.map((s) => `- [${s.name} MCQs](${SITE_URL}/subjects/${s.slug}): ${s.questions} questions, ${s.chapters.length} chapters`).join("\n")}

## Guides and help
- [How to use Elixir](${SITE_URL}/guide)
- [FAQ](${SITE_URL}/faq)
- [Plans and pricing](${SITE_URL}/plans)
- [Android app](${SITE_URL}/app)
- [About](${SITE_URL}/about)
- [Daily MCQ target calculator](${SITE_URL}/tools/daily-mcq-target)

## Blog
${POSTS.map((p) => `- [${p.title}](${SITE_URL}/blog/${p.slug}): ${p.description}`).join("\n")}

## Policies
- [Privacy Policy](${SITE_URL}/privacy)
- [Terms of Use](${SITE_URL}/terms)
- [Refund & Cancellation](${SITE_URL}/refund-policy)
- [Contact](${SITE_URL}/contact)

## Frequently asked questions
${FAQS.map((f) => `- ${f.q} ${f.a}`).join("\n")}
`;
writeFileSync("public/llms.txt", llms);
console.log(`sitemap: ${SITEMAP.length} URLs; llms.txt written`);
