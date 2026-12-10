import { createFileRoute, Link } from "@tanstack/react-router";
import { PublicPage, Section, StartCta } from "@/components/seo/PublicPage";
import { CONTACT_EMAIL, CONTACT_PHONE, CONTACT_PHONE_HREF, LEGAL_NAME } from "@/components/legal/Legal";
import { breadcrumbs, seoHead, SITE_URL } from "@/lib/seo";
import { QUESTIONS_HEADLINE } from "@/seo/content";

export const Route = createFileRoute("/about")({
  head: () =>
    seoHead({
      title: "About Elixir | Medical MCQ Question Bank by Nirmaya Care",
      description: `Elixir by Nirmaya Care is a question bank for NEET PG, INI-CET, FMGE and MBBS students with ${QUESTIONS_HEADLINE} MCQs across 19 subjects. Operated by ${LEGAL_NAME}.`,
      path: "/about",
      jsonLd: [breadcrumbs([{ name: "About", path: "/about" }]), { "@type": "AboutPage", url: `${SITE_URL}/about`, about: { "@id": `${SITE_URL}/#org` } }],
    }),
  component: About,
});

function About() {
  return (
    <PublicPage crumbs={[{ name: "About", to: "/about" }]} eyebrow="About us" title="About Elixir" intro={<p>Elixir by Nirmaya Care is a medical MCQ question bank built for NEET PG, INI-CET and FMGE aspirants and MBBS students.</p>}>
      <Section title="What Elixir does">
        <p>Elixir brings together {QUESTIONS_HEADLINE} MCQs across all 19 MBBS subjects, organised chapter by chapter, each with a detailed explanation. Students practise in Quiz or Test mode, revise their mistakes, bookmark questions, take the Daily Blitz and track their accuracy and streaks.</p>
        <p>Beyond questions, Elixir includes focus sessions, Study Rooms with batchmates, ambient sounds for study and an Android app that works offline.</p>
      </Section>
      <Section title="How we keep questions accurate">
        <p>Every question can be reported from inside the app. The Elixir team reviews each report and corrects the question, its answer or its explanation. Elixir is for exam preparation and learning; always confirm clinical decisions against current guidelines and standard textbooks.</p>
      </Section>
      <Section title="Who runs Elixir">
        <p>Elixir by Nirmaya Care is operated by {LEGAL_NAME}.</p>
        <p>Email: <a className="text-primary underline underline-offset-4" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a> · Phone: <a className="text-primary underline underline-offset-4" href={CONTACT_PHONE_HREF}>{CONTACT_PHONE}</a></p>
        <p>See also: <Link to="/contact" className="text-primary underline underline-offset-4">Contact us</Link> · <Link to="/guide" className="text-primary underline underline-offset-4">How to use Elixir</Link> · <Link to="/faq" className="text-primary underline underline-offset-4">FAQ</Link></p>
      </Section>
      <StartCta />
    </PublicPage>
  );
}
