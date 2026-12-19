import { Link } from "@tanstack/react-router";
import { Check } from "lucide-react";
import { PublicPage, Section, StartCta } from "@/components/seo/PublicPage";
import { breadcrumbs, faqPage, seoHead, SITE_URL } from "@/lib/seo";
import { EXAMS, QUESTIONS_HEADLINE, SUBJECTS, type ExamPage } from "@/seo/content";

export function examHead(exam: ExamPage) {
  return seoHead({
    title: exam.title,
    description: exam.description,
    path: `/${exam.slug}`,
    jsonLd: [
      breadcrumbs([{ name: exam.h1, path: `/${exam.slug}` }]),
      faqPage(exam.faqs),
      {
        "@type": "Course",
        name: `${exam.exam} question bank`,
        description: exam.description,
        provider: { "@id": `${SITE_URL}/#org` },
        inLanguage: "en-IN",
        educationalLevel: "Postgraduate entrance",
        hasCourseInstance: { "@type": "CourseInstance", courseMode: "online", courseWorkload: "Self-paced" },
        offers: { "@type": "Offer", category: "Subscription", url: `${SITE_URL}/plans`, priceCurrency: "INR" },
      },
    ],
  });
}

export function ExamPageView({ exam }: { exam: ExamPage }) {
  return (
    <PublicPage crumbs={[{ name: exam.h1, to: `/${exam.slug}` }]} eyebrow={`${exam.exam} preparation`} title={exam.h1} intro={<p>{exam.intro}</p>}>
      <ul className="grid gap-2 text-sm sm:grid-cols-2">
        {[`${QUESTIONS_HEADLINE} MCQs with explanations`, "All 19 MBBS subjects, chapter by chapter", "Quiz mode and timed Test mode", "Image-based question practice", "Mistake Vault, bookmarks and Beat the Clock", "Android app with offline practice"].map((f) => (
          <li key={f} className="flex gap-2"><Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />{f}</li>
        ))}
      </ul>
      <Section title={`About ${exam.exam}`}>
        {exam.about.map((p) => <p key={p}>{p}</p>)}
        <p>Official information: <a href={exam.officialSite.url} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">{exam.officialSite.label}</a></p>
      </Section>
      <Section title={`How to use Elixir for ${exam.exam}`}>
        <ol className="list-decimal space-y-2 pl-5">{exam.how.map((h) => <li key={h}>{h}</li>)}</ol>
      </Section>
      <Section title={`${exam.exam} subjects in Elixir`}>
        <ul className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {SUBJECTS.map((s) => (
            <li key={s.slug}><Link to="/subjects/$slug" params={{ slug: s.slug }} className="text-primary underline-offset-4 hover:underline">{s.name}</Link> <span className="text-xs">· {s.questions.toLocaleString("en-IN")} MCQs</span></li>
          ))}
        </ul>
      </Section>
      <Section title="Frequently asked questions">
        <dl className="space-y-4">{exam.faqs.map((f) => <div key={f.q}><dt className="font-semibold text-foreground">{f.q}</dt><dd className="mt-1">{f.a}</dd></div>)}</dl>
      </Section>
      <StartCta />
      <p className="mt-6 text-sm text-muted-foreground">
        Also preparing for:{" "}
        {EXAMS.filter((e) => e.slug !== exam.slug).map((e, i) => (
          <span key={e.slug}>{i > 0 && " · "}<Link to={`/${e.slug}` as "/"} className="text-primary underline-offset-4 hover:underline">{e.exam}</Link></span>
        ))}
        {" · "}<Link to="/blog" className="text-primary underline-offset-4 hover:underline">Study tips</Link>
      </p>
    </PublicPage>
  );
}
