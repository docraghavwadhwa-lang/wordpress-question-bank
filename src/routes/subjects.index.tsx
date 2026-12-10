import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage, StartCta } from "@/components/seo/PublicPage";
import { breadcrumbs, seoHead, SITE_URL } from "@/lib/seo";
import { QUESTIONS_HEADLINE, SUBJECTS } from "@/seo/content";

export const Route = createFileRoute("/subjects/")({
  head: () =>
    seoHead({
      title: "NEET PG Subjects: MCQs for All 19 MBBS Subjects | Elixir",
      description: `Subject-wise medical MCQs for NEET PG, INI-CET and FMGE: ${QUESTIONS_HEADLINE} questions across Anatomy, Physiology, Pathology, Medicine, Surgery, OBG and 13 more subjects.`,
      path: "/subjects",
      jsonLd: [
        breadcrumbs([{ name: "Subjects", path: "/subjects" }]),
        { "@type": "ItemList", itemListElement: SUBJECTS.map((s, i) => ({ "@type": "ListItem", position: i + 1, name: `${s.name} MCQs`, url: `${SITE_URL}/subjects/${s.slug}` })) },
      ],
    }),
  component: Subjects,
});

function Subjects() {
  return (
    <PublicPage wide crumbs={[{ name: "Subjects", to: "/subjects" }]} eyebrow="Question bank" title="MCQs for all 19 subjects" intro={<p>{QUESTIONS_HEADLINE} questions with explanations, organised by subject and chapter. Pick a subject to see its chapters and topics.</p>}>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {SUBJECTS.map((s) => (
          <Link key={s.slug} to="/subjects/$slug" params={{ slug: s.slug }} className="rounded-[8px] border bg-card p-5 transition-colors hover:border-accent">
            <h2 className="text-xl text-primary">{s.name}</h2>
            <p className="mt-1 text-xs text-muted-foreground">{s.questions.toLocaleString("en-IN")} MCQs · {s.chapters.length} chapters</p>
            <p className="mt-3 line-clamp-3 text-sm text-muted-foreground">{s.intro}</p>
          </Link>
        ))}
      </div>
      <StartCta />
    </PublicPage>
  );
}
