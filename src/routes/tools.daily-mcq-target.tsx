import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { PublicPage, Section, StartCta } from "@/components/seo/PublicPage";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { breadcrumbs, seoHead, SITE_URL } from "@/lib/seo";
import { dailyMcqTarget } from "@/lib/mcq-target";

export const Route = createFileRoute("/tools/daily-mcq-target")({
  head: () =>
    seoHead({
      title: "Daily MCQ Target Calculator for NEET PG & FMGE | Elixir",
      description: "Free calculator: enter the questions you have left, days until your exam, revision rounds and rest days to get a realistic daily MCQ target.",
      path: "/tools/daily-mcq-target",
      jsonLd: [
        breadcrumbs([{ name: "Daily MCQ target calculator", path: "/tools/daily-mcq-target" }]),
        { "@type": "WebApplication", name: "Daily MCQ target calculator", url: `${SITE_URL}/tools/daily-mcq-target`, applicationCategory: "EducationalApplication", operatingSystem: "Web", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "INR" } },
      ],
    }),
  component: Calculator,
});

function Field({ id, label, value, onChange, min = 0, max, hint }: { id: string; label: string; value: number; onChange: (n: number) => void; min?: number; max?: number; hint?: string }) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="number" inputMode="numeric" min={min} max={max} value={Number.isFinite(value) ? value : ""} onChange={(e) => onChange(e.target.valueAsNumber)} className="mt-1.5" />
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Calculator() {
  const [questions, setQuestions] = useState(12000);
  const [days, setDays] = useState(150);
  const [revision, setRevision] = useState(30);
  const [rest, setRest] = useState(1);
  const r = dailyMcqTarget({ questions, days, revisionPercent: revision, restDaysPerWeek: rest });
  return (
    <PublicPage crumbs={[{ name: "Daily MCQ target calculator", to: "/tools/daily-mcq-target" }]} eyebrow="Free tool" title="Daily MCQ target calculator" intro={<p>Find out how many questions a day you need to finish your question bank, with time for revision and rest.</p>}>
      <div className="grid gap-4 rounded-[8px] border bg-card p-5 sm:grid-cols-2">
        <Field id="q" label="Questions left to attempt" value={questions} onChange={setQuestions} hint="Elixir has 16,000+ in total" />
        <Field id="d" label="Days until your exam" value={days} onChange={setDays} min={1} />
        <Field id="r" label="Revision of mistakes (%)" value={revision} onChange={setRevision} max={300} hint="Extra questions to redo, as a % of the above" />
        <Field id="x" label="Rest days per week" value={rest} onChange={setRest} max={6} />
      </div>
      <div role="status" aria-live="polite" className="mt-6 rounded-[8px] border border-accent p-5">
        {r ? (
          <>
            <p className="text-sm text-muted-foreground">Your daily target</p>
            <p className="text-4xl font-semibold text-primary">{r.perDay.toLocaleString("en-IN")} MCQs a day</p>
            <p className="mt-2 text-sm text-muted-foreground">{r.total.toLocaleString("en-IN")} questions in total over {r.studyDays.toLocaleString("en-IN")} study days.</p>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Enter the questions left and at least one day to see your target.</p>
        )}
      </div>
      <Section title="How it works">
        <p>Total questions = questions left + the revision share. Study days = days until the exam minus your rest days. The daily target is the total divided by study days, rounded up.</p>
        <p>Keep the number you can meet on a bad day as your streak goal and treat the rest as a bonus. Read more in <Link to="/blog/$slug" params={{ slug: "daily-mcq-target-for-neet-pg" }} className="text-primary underline underline-offset-4">How many MCQs a day should you solve?</Link></p>
      </Section>
      <StartCta />
    </PublicPage>
  );
}
