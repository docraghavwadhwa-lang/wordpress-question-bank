import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouterState } from "@tanstack/react-router";
import { Clock, Gift, Share2, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/hooks/use-auth";
import { COURSES } from "@/lib/onboarding";
import { recommendedPlan } from "@/lib/sales/scoring";
import {
  claimAttribution,
  fetchMyReferral,
  fetchPricingContext,
  setMyYear,
  submitPriceSurvey,
  type PricingContext,
} from "@/lib/sales/api";

type ContextOffer = PricingContext["offers"][number];

/** Sales context for the plans page. Quietly empty when signed out or unavailable. */
export function usePricingContext() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["pricing-context", user?.id],
    queryFn: () => fetchPricingContext().catch(() => null),
    enabled: !!user,
    staleTime: 60_000,
  });
}

/** The offer that gives this plan the lowest price (a student's personal coupon usually wins). */
export function offerFor(
  offers: ContextOffer[] | undefined,
  plan: string,
  months: number,
  listPaise?: number,
) {
  const fits = (offers ?? []).filter(
    (o) =>
      (!o.plan_ids?.length || o.plan_ids.includes(plan)) &&
      (!o.months?.length || o.months.includes(months)) &&
      o.discount_type !== "extra_months",
  );
  if (!listPaise || fits.length < 2) return fits[0];
  return fits.reduce((best, o) =>
    offerPrice(o, listPaise) < offerPrice(best, listPaise) ? o : best,
  );
}

export const isPersonalOffer = (o: ContextOffer) =>
  /^(special offer for|your special offer)/i.test(o.name);

/** Price after an offer, matching how checkout calculates it (paise). */
export function offerPrice(o: ContextOffer, listPaise: number) {
  if (o.discount_type === "percent")
    return Math.max(100, Math.round(listPaise * (1 - Math.min(o.discount_value, 100) / 100)));
  if (o.discount_type === "amount") return Math.max(100, listPaise - o.discount_value);
  if (o.discount_type === "target_price")
    return Math.min(listPaise, Math.max(o.discount_value, 100));
  return listPaise;
}

export function recommendationFor(ctx: PricingContext | null | undefined) {
  if (!ctx || ctx.show_year === false) return null;
  return recommendedPlan(ctx.study_year);
}

function useCountdown(end: string | null | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!end) return;
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, [end]);
  if (!end) return null;
  return new Date(end).getTime() - now;
}

function left(ms: number) {
  const h = Math.floor(ms / 3_600_000);
  if (h >= 48) return `${Math.floor(h / 24)} days`;
  if (h >= 1) return `${h} hours`;
  return `${Math.max(1, Math.floor(ms / 60_000))} minutes`;
}

export function TrialBanner({ ctx }: { ctx: PricingContext }) {
  const ms = useCountdown(ctx.trial_ends_at);
  if (ctx.show_countdown === false || ms === null) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center gap-3 rounded-[8px] border border-accent/40 bg-accent/10 p-4 text-sm">
      <Clock className="h-5 w-5 text-accent" />
      <p className="flex-1">
        {ms > 0 ? (
          <>
            Your trial ends in <strong>{left(ms)}</strong>.
          </>
        ) : (
          <>Your trial has ended.</>
        )}{" "}
        {ctx.questions_done > 0 &&
          `You've solved ${ctx.questions_done.toLocaleString("en-IN")} questions so far; your progress stays when you upgrade.`}
      </p>
    </div>
  );
}

export function OfferBanner({ offers }: { offers: ContextOffer[] }) {
  const o = offers.find(isPersonalOffer) ?? offers[0];
  const ms = useCountdown(o?.ends_at ?? null);
  if (!o) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3 rounded-[8px] border border-success/40 bg-success/10 p-4 text-sm">
      <Sparkles className="h-5 w-5 text-success" />
      <p className="flex-1">
        <strong>{o.name}</strong> is applied to eligible plans below
        {ms !== null && ms > 0 ? ` · ends in ${left(ms)}` : ""}.
      </p>
    </div>
  );
}

export function YearPicker({ ctx }: { ctx: PricingContext }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  if (ctx.show_year === false || ctx.study_year) return null;
  return (
    <div className="mt-5 rounded-[8px] border p-4">
      <p className="text-sm font-medium">
        Which year are you in? We'll point you to the plan that fits.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {COURSES.map((c) => (
          <Button
            key={c}
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              setBusy(true);
              void setMyYear(c)
                .then(() => qc.invalidateQueries({ queryKey: ["pricing-context"] }))
                .catch((e: unknown) =>
                  toast.error(e instanceof Error ? e.message : "Couldn't save"),
                )
                .finally(() => setBusy(false));
            }}
          >
            {c.replace("MBBS - ", "")}
          </Button>
        ))}
      </div>
    </div>
  );
}

export function SocialProof({ ctx }: { ctx: PricingContext }) {
  if (!ctx.college_paying || !ctx.college) return null;
  return (
    <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
      <Users className="h-4 w-4 text-accent" />
      {ctx.college_paying} students from {ctx.college} study on Elixir Pro.
    </p>
  );
}

export function ReferralCard() {
  const { user } = useAuth();
  const ref = useQuery({
    queryKey: ["my-referral", user?.id],
    queryFn: () => fetchMyReferral().catch(() => null),
    enabled: !!user,
    staleTime: 5 * 60_000,
  });
  const r = ref.data;
  if (!r?.eligible || !r.code) return null;
  const link = `${window.location.origin}/?ref=${encodeURIComponent(r.code)}`;
  const message = `I'm preparing on Elixir: 16,000+ MBBS questions with explanations. Join with my link: ${link}`;
  return (
    <section className="mt-8 rounded-[8px] border bg-card p-5">
      <h2 className="flex items-center gap-2 text-xl text-primary">
        <Gift className="h-5 w-5 text-accent" /> Bring a friend, get {r.reward_months ?? 1} month
        {(r.reward_months ?? 1) === 1 ? "" : "s"} free
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        When a friend joins with your link and buys a plan, we add free time to your subscription.
        {r.joined ? ` ${r.joined} joined · ${r.paid ?? 0} bought.` : ""}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Input
          readOnly
          value={link}
          className="max-w-sm"
          onFocus={(e) => e.currentTarget.select()}
        />
        <Button
          variant="outline"
          onClick={() =>
            void navigator.clipboard.writeText(link).then(() => toast.success("Link copied"))
          }
        >
          Copy link
        </Button>
        <Button asChild>
          <a
            href={`https://wa.me/?text=${encodeURIComponent(message)}`}
            target="_blank"
            rel="noreferrer"
          >
            <Share2 /> Share on WhatsApp
          </a>
        </Button>
      </div>
    </section>
  );
}

const Q = [
  ["tooCheap", "At what price would it feel so cheap you'd doubt the quality?"],
  ["bargain", "At what price would it feel like a great deal?"],
  ["expensive", "At what price would it start to feel expensive, but you'd still consider it?"],
  ["tooExpensive", "At what price would it be too expensive to consider?"],
] as const;

export function PriceSurvey({ ctx, planId }: { ctx: PricingContext; planId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [a, setA] = useState<Record<string, string>>({});
  const [parents, setParents] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!ctx.survey) return null;
  const vals = Q.map(([k]) => Number(a[k]));
  const valid = vals.every((v) => v > 0 && v <= 100000);
  return (
    <section className="mt-8 rounded-[8px] border p-5">
      {!open ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">
            Help us price Elixir fairly: 4 quick questions about the 1-year Panacea plan.
          </p>
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
            Answer
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {Q.map(([k, label]) => (
            <label key={k} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span className="max-w-md">{label}</span>
              <span className="flex items-center gap-1">
                ₹
                <Input
                  className="h-9 w-28"
                  inputMode="numeric"
                  value={a[k] ?? ""}
                  onChange={(e) => setA({ ...a, [k]: e.target.value.replace(/\D/g, "") })}
                />
              </span>
            </label>
          ))}
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={parents}
              onChange={(e) => setParents(e.target.checked)}
            />{" "}
            My parents decide or pay for this
          </label>
          <Button
            disabled={!valid || busy}
            onClick={() => {
              setBusy(true);
              void submitPriceSurvey({
                plan: planId,
                tooCheap: vals[0] ?? 0,
                bargain: vals[1] ?? 0,
                expensive: vals[2] ?? 0,
                tooExpensive: vals[3] ?? 0,
                year: ctx.study_year ?? "",
                parents,
                link: false,
              })
                .then(() => {
                  toast.success("Thank you, that helps a lot");
                  void qc.invalidateQueries({ queryKey: ["pricing-context"] });
                })
                .catch((e: unknown) =>
                  toast.error(e instanceof Error ? e.message : "Couldn't send"),
                )
                .finally(() => setBusy(false));
            }}
          >
            Send answers
          </Button>
        </div>
      )}
    </section>
  );
}

const ATTR_KEY = "elixir_attribution";

/** Remembers where a visitor came from (utm_*, ?ref=) and records it once they sign in. */
export function AttributionCapture() {
  const { user } = useAuth();
  const pathname = useRouterState({ select: (st) => st.location.pathname });
  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const utm: Record<string, string> = {};
      for (const [k, v] of q) if (k.startsWith("utm_") && v) utm[k] = v.slice(0, 120);
      const ref = q.get("ref")?.slice(0, 40) ?? null;
      if ((Object.keys(utm).length || ref) && !localStorage.getItem(ATTR_KEY)) {
        localStorage.setItem(
          ATTR_KEY,
          JSON.stringify({ utm, ref, source: utm["utm_source"] ?? (ref ? "referral" : null) }),
        );
      }
    } catch {
      /* storage unavailable */
    }
  }, []);
  useEffect(() => {
    if (!user) return;
    const done = `${ATTR_KEY}_claimed_${user.id}`;
    try {
      const raw = localStorage.getItem(ATTR_KEY);
      if (!raw || localStorage.getItem(done)) return;
      const a = JSON.parse(raw) as {
        utm?: Record<string, string>;
        ref?: string | null;
        source?: string | null;
      };
      void claimAttribution(
        a.source ?? null,
        a.utm && Object.keys(a.utm).length ? a.utm : null,
        a.ref ?? null,
      )
        .then((ok) => {
          if (ok) localStorage.setItem(done, "1");
        })
        .catch(() => {});
    } catch {
      /* ignore */
    }
  }, [user?.id, pathname]);
  return null;
}
