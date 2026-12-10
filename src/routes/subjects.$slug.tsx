import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { PublicPage, Section, StartCta } from "@/components/seo/PublicPage";
import { breadcrumbs, seoHead, SITE_URL } from "@/lib/seo";
import { EXAMS, SUBJECTS, subjectBySlug } from "@/seo/content";

/** Meta description kept under ~160 characters: names as many chapters as fit. */
function subjectDescription(s: { short: string; questions: number; chapters: { name: string }[] }) {
  const head = `${s.questions.toLocaleString("en-IN")} ${s.short} MCQs with explanations for NEET PG, INI-CET and FMGE`;
  const names: string[] = [];
  for (const c of s.chapters) {
    const next = `${head}, covering ${[...names, c.name].join(", ")} and more.`;
    if (next.length > 158 || names.length === 3) break;
    names.push(c.name);
  }
  return names.length ? `${head}, covering ${names.join(", ")} and more.` : `${head}.`;
}

export const Route = createFileRoute("/subjects/$slug")({
  loader: ({ params }) => {
    const subject = subjectBySlug(params.slug);
    if (!subject) throw notFound();
    return { slug: subject.slug };
  },
  head: ({ params }) => {
    const s = subjectBySlug(params.slug);
    if (!s) return { meta: [{ title: "Subject not found | Elixir" }, { name: "robots", content: "noindex" }] };
    return seoHead({
      title: `${s.short} MCQs for NEET PG & FMGE (${s.questions.toLocaleString("en-IN")}) | Elixir`,
      description: subjectDescription(s),
      path: `/subjects/${s.slug}`,
      jsonLd: [
        breadcrumbs([{ name: "Subjects", path: "/subjects" }, { name: s.name, path: `/subjects/${s.slug}` }]),
        {
          "@type": "Course",
          name: `${s.name} MCQs`,
          description: s.intro,
          provider: { "@id": `${SITE_URL}/#org` },
          inLanguage: "en-IN",
          about: s.name,
          hasCourseInstance: { "@type": "CourseInstance", courseMode: "online", courseWorkload: "Self-paced" },
          syllabusSections: s.chapters.map((c) => ({ "@type": "Syllabus", name: c.name })),
          offers: { "@type": "Offer", category: "Subscription", url: `${SITE_URL}/plans`, priceCurrency: "INR" },
        },
      ],
    });
  },
  component: SubjectPage,
});

function SubjectPage() {
  const { slug } = Route.useLoaderData();
  const s = subjectBySlug(slug)!;
  const i = SUBJECTS.findIndex((x) => x.slug === s.slug);
  const neighbours = [SUBJECTS[(i + SUBJECTS.length - 1) % SUBJECTS.length]!, SUBJECTS[(i + 1) % SUBJECTS.length]!];
  return (
    <PublicPage
      crumbs={[{ name: "Subjects", to: "/subjects" }, { name: s.name, to: `/subjects/${s.slug}` }]}
      eyebrow={`${s.questions.toLocaleString("en-IN")} MCQs · ${s.chapters.length} chapters`}
      title={`${s.name} MCQs`}
      intro={<p>{s.intro}</p>}
    >
      <Section title={`High-yield areas in ${s.short}`}>
        <ul className="list-disc space-y-1 pl-5">{s.focus.map((f) => <li key={f}>{f}</li>)}</ul>
      </Section>
      <Section title={`${s.short} chapters and topics`}>
        <p>Every chapter is a separate question bank in Elixir, with explanations for every question. Free samples are available in every subject after you sign in.</p>
        <div className="mt-4 space-y-5">
          {s.chapters.map((c) => (
            <div key={c.name}>
              <h3 className="font-semibold text-foreground">{c.name} <span className="text-xs font-normal text-muted-foreground">· {c.questions.toLocaleString("en-IN")} MCQs</span></h3>
              {c.topics.length > 0 && <p className="mt-1 text-sm">{c.topics.join(" · ")}</p>}
            </div>
          ))}
        </div>
      </Section>
      <StartCta title={`Practise ${s.short} free`} text={`Sign in with Google to open the free ${s.short} chapter samples.`} />
      <p className="mt-6 text-sm text-muted-foreground">
        For{" "}
        {EXAMS.map((e, n) => <span key={e.slug}>{n > 0 && " · "}<Link to={`/${e.slug}` as "/"} className="text-primary underline-offset-4 hover:underline">{e.exam}</Link></span>)}
        {" · "}More subjects:{" "}
        {neighbours.map((n, k) => <span key={n.slug}>{k > 0 && " · "}<Link to="/subjects/$slug" params={{ slug: n.slug }} className="text-primary underline-offset-4 hover:underline">{n.name}</Link></span>)}
        {" · "}<Link to="/subjects" className="text-primary underline-offset-4 hover:underline">All subjects</Link>
      </p>
    </PublicPage>
  );
}
