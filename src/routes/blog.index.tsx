import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage } from "@/components/seo/PublicPage";
import { breadcrumbs, seoHead, SITE_URL } from "@/lib/seo";
import { POSTS } from "@/seo/blog";

export const Route = createFileRoute("/blog/")({
  head: () =>
    seoHead({
      title: "NEET PG, INI-CET & FMGE Study Tips | Elixir Blog",
      description: "Practical study strategies for NEET PG, INI-CET and FMGE: using a question bank, daily MCQ targets, image-based questions and subject planning.",
      path: "/blog",
      jsonLd: [
        breadcrumbs([{ name: "Blog", path: "/blog" }]),
        { "@type": "Blog", name: "Elixir blog", url: `${SITE_URL}/blog`, publisher: { "@id": `${SITE_URL}/#org` }, blogPost: POSTS.map((p) => ({ "@type": "BlogPosting", headline: p.title, url: `${SITE_URL}/blog/${p.slug}`, datePublished: p.published })) },
      ],
    }),
  component: Blog,
});

function Blog() {
  return (
    <PublicPage crumbs={[{ name: "Blog", to: "/blog" }]} eyebrow="Study tips" title="The Elixir blog" intro={<p>Practical, exam-tested ways to study smarter with MCQs.</p>}>
      <section aria-labelledby="neurology-notes" className="mb-8 rounded-lg border p-4">
        <h2 id="neurology-notes" className="text-2xl text-primary">Neurology revision notes</h2>
        <h3 className="mt-3 font-medium"><Link to="/myasthenia-gravis" className="text-primary hover:underline underline-offset-4">Myasthenia gravis: high-yield notes and MCQs</Link></h3>
        <p className="mt-1 text-sm text-muted-foreground">Revise fatigable weakness, antibodies, diagnosis, management and myasthenic crisis, then test yourself with six original questions.</p>
      </section>
      <section aria-labelledby="respiratory-notes" className="mb-8 rounded-lg border p-4">
        <h2 id="respiratory-notes" className="text-2xl text-primary">Respiratory revision notes</h2>
        <h3 className="mt-3 font-medium"><Link to="/copd" className="text-primary hover:underline underline-offset-4">COPD: high-yield notes and MCQs</Link></h3>
        <p className="mt-1 text-sm text-muted-foreground">Revise spirometry, GOLD grades and ABE groups, inhaler therapy, oxygen and exacerbations, then test yourself with six original questions.</p>
      </section>
      <div className="space-y-6">
        {POSTS.map((p) => (
          <article key={p.slug} className="border-b pb-6">
            <h2 className="text-2xl text-primary"><Link to="/blog/$slug" params={{ slug: p.slug }} className="hover:underline underline-offset-4">{p.title}</Link></h2>
            <p className="mt-1 text-xs text-muted-foreground"><time dateTime={p.published}>{new Date(p.published).toLocaleDateString("en-IN", { dateStyle: "medium" })}</time> · {p.readMinutes} min read</p>
            <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>
          </article>
        ))}
      </div>
    </PublicPage>
  );
}
