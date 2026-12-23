import { breadcrumbs, seoHead, LOGO_IMAGE, SITE_URL } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Crown, Check, ArrowLeft, Ticket } from "lucide-react";
import { AppHeader } from "@/components/qbank/AppHeader";
import { TrialRequestButton } from "@/components/qbank/TrialRequest";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/hooks/use-auth";
import { trackPurchase } from "@/lib/admin";
import { subjectLabel } from "@/lib/subjects";
import {
  OfferBanner,
  PriceSurvey,
  ReferralCard,
  SocialProof,
  TrialBanner,
  YearPicker,
  offerFor,
  offerPrice,
  recommendationFor,
  usePricingContext,
} from "@/components/sales/PlansExtras";
import {
  fetchPlans,
  fetchPlanSubjects,
  money,
  DEFAULT_COUPON,
  planPrice,
  planOriginalPrice,
  planMonths,
  planName,
  type PlanMonths,
} from "@/lib/subscriptions";

type PlanRow = Awaited<ReturnType<typeof fetchPlans>>[number];

/** Plans are read during server rendering so prices are in the page and its Product data; failures fall back to loading in the browser. */
async function loadPlans(): Promise<PlanRow[] | null> {
  try {
    return await Promise.race([
      fetchPlans(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000)),
    ]);
  } catch {
    return null;
  }
}

function plansJsonLd(plans: PlanRow[] | null) {
  const live = (plans ?? []).filter((p) => p.enabled && planPrice(p, 12) > 0);
  return [
    breadcrumbs([{ name: "Plans", path: "/plans" }]),
    ...live.map((p) => ({
      "@type": "Product",
      name: planName(p.id),
      description: p.description || "Elixir Pro question-bank subscription",
      brand: { "@type": "Brand", name: "Elixir" },
      image: LOGO_IMAGE,
      offers: ([12, 24, 36] as PlanMonths[])
        .filter((m) => planPrice(p, m) > 0)
        .map((m) => ({
          "@type": "Offer",
          name: `${m / 12} year${m > 12 ? "s" : ""}`,
          price: String(planPrice(p, m)),
          priceCurrency: "INR",
          availability: "https://schema.org/InStock",
          url: `${SITE_URL}/plans`,
          seller: { "@id": `${SITE_URL}/#org` },
        })),
    })),
  ];
}

export const Route = createFileRoute("/plans")({
  loader: () => loadPlans(),
  head: ({ loaderData }) => {
    const h = seoHead({
      title: "Elixir Pro Plans | NEET PG & FMGE Question Bank Pricing",
      description:
        "Compare Elixir Pro plans for NEET PG, INI-CET and FMGE preparation: foundation, clinical or complete access to 16,000+ medical MCQs across 19 subjects.",
      path: "/plans",
      jsonLd: plansJsonLd(loaderData ?? null),
    });
    return h;
  },
  component: PlansPage,
});
function PlansPage() {
  const { user } = useAuth();
  useEffect(() => {
    if (user) void trackPurchase("plans_viewed").catch(() => {});
  }, [user?.id]);
  const initialPlans = Route.useLoaderData();
  const plans = useQuery({
    queryKey: ["plans"],
    queryFn: fetchPlans,
    ...(initialPlans ? { initialData: initialPlans } : {}),
  });
  const coverage = useQuery({ queryKey: ["plan-subjects"], queryFn: fetchPlanSubjects });
  const [months, setMonths] = useState<PlanMonths>(12);
  const ctx = usePricingContext().data ?? null;
  const rec = recommendationFor(ctx);
  // Savings for multi-year plans versus renewing the 1-year plan each year.
  const saving = (plan: Parameters<typeof planPrice>[0]) => {
    const yearly = planPrice(plan, 12);
    const total = planPrice(plan, months);
    return months > 12 && yearly > 0 && total > 0 ? yearly * (months / 12) - total : 0;
  };
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-5xl px-4 py-8 sm:py-12">
        <Button asChild variant="ghost" className="mb-5">
          <Link to="/">
            <ArrowLeft />
            Home
          </Link>
        </Button>
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-accent">
          <Crown className="h-5 w-5" />
          ELIXIR PRO
        </p>
        <h1 className="text-4xl text-primary sm:text-5xl">Your next chapter</h1>
        <p className="mt-3 text-muted-foreground">Unlock the rest with your chosen plan.</p>
        <p className="mt-5 flex flex-wrap items-center gap-2 text-sm text-success">
          <Ticket className="h-4 w-4" />
          Coupon code <strong>{DEFAULT_COUPON}</strong> applied to all
        </p>
        {ctx && (
          <>
            <TrialBanner ctx={ctx} />
            <OfferBanner offers={ctx.offers ?? []} />
            <YearPicker ctx={ctx} />
            <SocialProof ctx={ctx} />
          </>
        )}
        <Tabs
          value={String(months)}
          onValueChange={(value) => setMonths(planMonths(Number(value)))}
          className="my-6"
        >
          <TabsList>
            <TabsTrigger value="12">1 year</TabsTrigger>
            <TabsTrigger value="24">2 years</TabsTrigger>
            <TabsTrigger value="36">3 years</TabsTrigger>
          </TabsList>
        </Tabs>
        {plans.error && (
          <p role="alert" className="text-destructive">
            Couldn't load plans. Please reconnect.
          </p>
        )}
        {plans.isPending && <p>Loading plans…</p>}
        <div className="grid gap-4 md:grid-cols-3">
          {plans.data
            ?.filter((plan) => plan.enabled && planPrice(plan, months) > 0)
            .map((plan) => {
              const list = planPrice(plan, months);
              const offer = offerFor(ctx?.offers, plan.id, months, list);
              const price = offer ? offerPrice(offer, list) : list;
              const recommended = rec?.plan === plan.id;
              return (
                <article
                  key={plan.id}
                  className={`relative flex flex-col rounded-[8px] border bg-card p-6 ${recommended ? "border-accent ring-1 ring-accent" : ""}`}
                >
                  {recommended && (
                    <span className="absolute -top-3 left-6 rounded-full bg-accent px-3 py-0.5 text-xs font-semibold text-accent-foreground">
                      Recommended for your year
                    </span>
                  )}
                  <h2 className="text-2xl text-primary">{plan.name}</h2>
                  <p className="mt-2 min-h-12 text-sm text-muted-foreground">{plan.description}</p>
                  <p className="mt-5 min-h-5 text-sm text-muted-foreground">
                    {Math.max(planOriginalPrice(plan, months), list) > price && (
                      <s>{money(Math.max(planOriginalPrice(plan, months), list))}</s>
                    )}
                  </p>
                  <p className="text-3xl font-semibold text-primary">{money(price)}</p>
                  <p className="text-xs text-muted-foreground">
                    {months} months
                    {saving(plan) > 0 && (
                      <span className="ml-2 font-semibold text-success">
                        Save {money(saving(plan))} vs yearly
                      </span>
                    )}
                  </p>
                  {offer && (
                    <p className="mt-1 text-xs font-medium text-success">
                      {offer.name} applied at checkout
                    </p>
                  )}
                  {recommended && rec?.note && (
                    <p className="mt-2 text-xs text-muted-foreground">{rec.note}</p>
                  )}
                  <ul className="my-5 flex-1 space-y-2.5 text-sm">
                    {[
                      coverage.data
                        ?.filter((p) => p.plan_id === plan.id)
                        .map((p) => subjectLabel(p.subject))
                        .join(", ") || "Included subjects",
                      ...plan.perks,
                    ].map((perk) => (
                      <li key={perk} className="flex gap-2">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                        {perk}
                      </li>
                    ))}
                  </ul>
                  <Button asChild>
                    <Link
                      to="/checkout"
                      search={
                        offer
                          ? { plan: plan.id, months, coupon: offer.code }
                          : { plan: plan.id, months }
                      }
                    >
                      Choose plan
                    </Link>
                  </Button>
                </article>
              );
            })}
        </div>
        <section className="mt-8 flex flex-wrap items-center justify-between gap-4 border-y py-6">
          <div>
            <h2 className="text-2xl text-primary">Try every quiz</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Request a 14-day trial · approval may take up to 24 hours
            </p>
          </div>
          <div className="w-full sm:w-52">
            <TrialRequestButton />
          </div>
        </section>
        <ReferralCard />
        {ctx && <PriceSurvey ctx={ctx} planId="panacea" />}
      </main>
    </div>
  );
}
