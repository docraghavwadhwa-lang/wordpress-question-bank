import { createFileRoute } from "@tanstack/react-router";
import { PublicPage, StartCta } from "@/components/seo/PublicPage";
import { breadcrumbs, faqPage, seoHead } from "@/lib/seo";
import { FAQS } from "@/seo/content";

export const Route = createFileRoute("/faq")({
  head: () =>
    seoHead({
      title: "Elixir FAQ: Plans, Free Access, App and Payments",
      description: "Answers to common questions about Elixir: free questions, Pro plans, trials, payments, refunds, the Android app, devices and reporting a question.",
      path: "/faq",
      jsonLd: [breadcrumbs([{ name: "FAQ", path: "/faq" }]), faqPage(FAQS)],
    }),
  component: Faq,
});

function Faq() {
  return (
    <PublicPage crumbs={[{ name: "FAQ", to: "/faq" }]} eyebrow="Help" title="Frequently asked questions">
      <dl className="space-y-6">
        {FAQS.map((f) => (
          <div key={f.q} className="border-b pb-5">
            <dt className="text-lg text-primary">{f.q}</dt>
            <dd className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.a}</dd>
          </div>
        ))}
      </dl>
      <StartCta />
    </PublicPage>
  );
}
