import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { PublicPage, Section, StartCta } from "@/components/seo/PublicPage";
import { breadcrumbs, seoHead, SITE_URL, LOGO_IMAGE } from "@/lib/seo";
import { POSTS, postBySlug } from "@/seo/blog";

export const Route = createFileRoute("/blog/$slug")({
  loader: ({ params }) => {
    if (!postBySlug(params.slug)) throw notFound();
    return { slug: params.slug };
  },
  head: ({ params }) => {
    const p = postBySlug(params.slug);
    if (!p) return { meta: [{ title: "Article not found | Elixir" }, { name: "robots", content: "noindex" }] };
    return seoHead({
      title: p.title.length > 56 ? p.title : `${p.title} | Elixir`,
      description: p.description,
      path: `/blog/${p.slug}`,
      type: "article",
      jsonLd: [
        breadcrumbs([{ name: "Blog", path: "/blog" }, { name: p.title, path: `/blog/${p.slug}` }]),
        {
          "@type": "Article",
          headline: p.title,
          description: p.description,
          datePublished: p.published,
          dateModified: p.updated,
          inLanguage: "en-IN",
          mainEntityOfPage: `${SITE_URL}/blog/${p.slug}`,
          author: { "@type": "Organization", name: "Elixir team", url: `${SITE_URL}/about` },
          publisher: { "@type": "Organization", name: "Elixir", logo: { "@type": "ImageObject", url: LOGO_IMAGE } },
          image: `${SITE_URL}/og-image.png`,
        },
      ],
    });
  },
  component: Post,
});

function Post() {
  const { slug } = Route.useLoaderData();
  const p = postBySlug(slug)!;
  const more = POSTS.filter((x) => x.slug !== p.slug).slice(0, 3);
  return (
    <PublicPage crumbs={[{ name: "Blog", to: "/blog" }, { name: p.title, to: `/blog/${p.slug}` }]} eyebrow={`${p.readMinutes} min read · Elixir team`} title={p.title} intro={<><p className="text-xs"><time dateTime={p.published}>{new Date(p.published).toLocaleDateString("en-IN", { dateStyle: "long" })}</time></p><p className="mt-3">{p.intro}</p></>}>
      <article>
        {p.sections.map((s) => (
          <Section key={s.heading} title={s.heading}>
            {s.paragraphs.map((t) => <p key={t}>{t}</p>)}
            {s.list && <ul className="list-disc space-y-1 pl-5">{s.list.map((l) => <li key={l}>{l}</li>)}</ul>}
          </Section>
        ))}
      </article>
      <p className="mt-8 text-sm text-muted-foreground">Related: {p.related.map((r, i) => <span key={r.to}>{i > 0 && " · "}<Link to={r.to as "/"} className="text-primary underline-offset-4 hover:underline">{r.label}</Link></span>)}</p>
      <StartCta />
      <section className="mt-8">
        <h2 className="text-xl text-primary">More from the blog</h2>
        <ul className="mt-3 space-y-2 text-sm">{more.map((m) => <li key={m.slug}><Link to="/blog/$slug" params={{ slug: m.slug }} className="text-primary underline-offset-4 hover:underline">{m.title}</Link></li>)}</ul>
      </section>
    </PublicPage>
  );
}
