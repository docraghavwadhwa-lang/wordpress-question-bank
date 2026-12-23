import { NOINDEX } from "@/lib/seo";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, Check, Crown, Ticket } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { AppHeader } from "@/components/qbank/AppHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { trackPurchase } from "@/lib/admin";
import { startCashfreeCheckout, confirmCashfreeCheckout } from "@/lib/cashfree.functions";
import { cashfreeCheckoutMode } from "@/lib/cashfree";
import {
  fetchPlans,
  fetchPayments,
  quotePlan,
  money,
  DEFAULT_COUPON,
  checkoutCoupon,
  planMonths,
  planPrice,
} from "@/lib/subscriptions";

export const Route = createFileRoute("/checkout")({
  validateSearch: (search) =>
    z
      .object({
        plan: z.string().catch("panacea"),
        months: z.coerce
          .number()
          .refine((n) => n === 12 || n === 24 || n === 36)
          .catch(12),
        coupon: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z0-9_-]{3,32}$/)
          .optional()
          .catch(undefined),
      })
      .parse(search),
  head: () => ({
    meta: [
      { title: "Checkout | Elixir Pro" },
      NOINDEX,
      {
        name: "description",
        content: "Apply your Elixir offer and securely pay for your chosen Pro plan.",
      },
      { property: "og:title", content: "Elixir Pro checkout" },
      {
        property: "og:description",
        content: "Your chosen plan, included AIR-PG offer and secure payment.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CheckoutPage,
});
type CheckoutWindow = Window & {
  Cashfree?: (options: { mode: "sandbox" | "production" }) => {
    checkout: (options: {
      paymentSessionId: string;
      redirectTarget: "_modal";
    }) => Promise<{ error?: { message?: string }; paymentDetails?: unknown }>;
  };
};
async function loadCheckout() {
  if ((window as CheckoutWindow).Cashfree) return;
  await new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://sdk.cashfree.com/js/v3/cashfree.js";
    script.onload = () => resolve();
    script.onerror = () => {
      script.remove();
      reject(new Error("Couldn't load payment. Please try again."));
    };
    document.body.appendChild(script);
  });
}
function CheckoutPage() {
  const { plan: planId, months, coupon: linkCoupon } = Route.useSearch();
  const { user } = useAuth();
  const qc = useQueryClient();
  const plans = useQuery({ queryKey: ["plans"], queryFn: fetchPlans });
  const plan = plans.data?.find((row) => row.id === planId);
  const [coupon, setCoupon] = useState(linkCoupon ?? DEFAULT_COUPON);
  const [step, setStep] = useState<"coupon" | "payment" | "received" | "complete">("coupon");
  const [quote, setQuote] = useState<{
    total_paise: number;
    discount_percent: number;
    discount_amount_paise: number;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [couponError, setCouponError] = useState("");
  useEffect(() => {
    if (user && step !== "complete")
      void trackPurchase(
        step === "received"
          ? "verification_pending"
          : step === "coupon"
            ? "coupon_page"
            : "payment_page",
        planId,
        months,
      ).catch(() => {});
  }, [user?.id, step, planId, months]);
  const startFn = useServerFn(startCashfreeCheckout);
  const confirmFn = useServerFn(confirmCashfreeCheckout);
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    async function checkPending() {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      const rows = await fetchPayments();
      for (const row of rows.filter(
        (row) =>
          row.user_id === session.user.id &&
          row.status === "pending" &&
          row.cashfree_order_id &&
          row.plan_id === planId,
      )) {
        const result = await confirmFn({
          data: { token: session.access_token, requestId: row.id },
        });
        if (result.status === "approved" && !cancelled) {
          setStep("complete");
          await qc.invalidateQueries({ queryKey: ["access"] });
        } else if (result.status === "received" && !cancelled) setStep("received");
      }
    }
    void checkPending().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [user?.id, planId]);
  async function next() {
    if (!user || !plan) return;
    setBusy(true);
    setCouponError("");
    try {
      setQuote(await quotePlan(plan.id, months, checkoutCoupon(coupon)));
      setStep("payment");
    } catch (e) {
      const message = e instanceof Error ? e.message : "";
      if (/coupon/i.test(message)) setCouponError("The coupon you have applied is invalid");
      else if (/offer/i.test(message)) setCouponError(message);
      else toast.error(message || "Couldn't check your offer");
    } finally {
      setBusy(false);
    }
  }
  async function pay() {
    if (!plan || !quote) return;
    setBusy(true);
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw new Error("Please sign in again");
      const token = session.access_token;
      const order = await startFn({
        data: { token, plan: plan.id, months: planMonths(months), coupon: checkoutCoupon(coupon) },
      });
      if (order.received) {
        setStep("received");
        return;
      }
      await loadCheckout();
      const Cashfree = (window as CheckoutWindow).Cashfree;
      if (!Cashfree) throw new Error("Payment couldn't open");
      void trackPurchase("payment_opened", plan.id, months).catch(() => {});
      const response = await Cashfree({ mode: cashfreeCheckoutMode(order.environment) }).checkout({
        paymentSessionId: order.paymentSessionId,
        redirectTarget: "_modal",
      });
      // A browser callback is never proof of payment. Always check the order server-side.
      const result = await confirmFn({ data: { token, requestId: order.requestId } });
      if (result.status === "approved") {
        setStep("complete");
        toast.success("Your subscription is active");
      } else if (result.status === "received") {
        setStep("received");
        toast.success("Payment received — awaiting approval");
      } else if (response.error) {
        void trackPurchase("payment_failed", plan.id, months).catch(() => {});
        toast.error(response.error.message ?? "Payment failed. You can try again.");
      } else {
        void trackPurchase("payment_cancelled", plan.id, months).catch(() => {});
        toast.info("Payment not completed yet. You can try again.");
      }
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["access"] }),
        qc.invalidateQueries({ queryKey: ["admin", "payments"] }),
      ]);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't start payment");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-screen">
      <AppHeader />
      <main className="mx-auto max-w-lg px-6 py-8 sm:py-12">
        <Button variant="ghost" asChild className="mb-8 -ml-3">
          <Link to="/plans">
            <ArrowLeft />
            Plans
          </Link>
        </Button>
        {plans.isPending ? (
          <p>Loading plan…</p>
        ) : !plan ? (
          <p role="alert" className="text-destructive">
            This plan is unavailable. Please choose another plan.
          </p>
        ) : (
          <>
            <div className="mb-8 flex items-center gap-2 text-xs font-semibold uppercase text-accent">
              <Crown className="h-4 w-4" />
              {plan.name} · {months / 12} {months === 12 ? "year" : "years"}
            </div>
            {step === "complete" || step === "received" ? (
              <>
                <Check className="mb-4 h-12 w-12 text-success" />
                <h1 className="text-4xl text-primary">
                  {step === "complete" ? "You're Pro" : "Payment received"}
                </h1>
                <p className="mt-3 text-muted-foreground">
                  {step === "complete"
                    ? "Your subscription is active."
                    : "Your payment is verified. Your plan is being activated — refresh in a moment."}
                </p>
                <Button asChild className="mt-8 w-full">
                  <Link to="/" hash="qbanks">
                    Back to quizzes
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <h1 className="text-4xl text-primary">
                  {step === "coupon" ? "Your Elixir offer" : "Your next chapter"}
                </h1>
                <p className="mt-3 text-sm text-muted-foreground">
                  {step === "coupon"
                    ? `The ${DEFAULT_COUPON} offer is already included. Have another code?`
                    : "Questions, answers and explanations for your chosen plan."}
                </p>
                {!user ? (
                  <Button asChild className="mt-8 w-full">
                    <Link to="/auth">Continue with Google</Link>
                  </Button>
                ) : step === "coupon" ? (
                  <div className="mt-10">
                    <Label htmlFor="checkout-coupon" className="flex items-center gap-2">
                      <Ticket className="h-4 w-4 text-accent" />
                      Coupon code
                    </Label>
                    <Input
                      id="checkout-coupon"
                      className="mt-3 h-12"
                      value={coupon}
                      onChange={(event) => {
                        setCoupon(event.target.value.toUpperCase());
                        setCouponError("");
                      }}
                      maxLength={32}
                      placeholder={DEFAULT_COUPON}
                    />
                    <p className="mt-3 flex items-center gap-2 text-xs text-success">
                      <Check className="h-4 w-4" />
                      {checkoutCoupon(coupon) === DEFAULT_COUPON
                        ? `${DEFAULT_COUPON} applied to all accounts`
                        : "Your code will be checked before payment"}
                    </p>
                    {couponError && (
                      <p role="alert" className="mt-8 text-sm font-medium text-destructive">
                        {couponError}
                      </p>
                    )}
                    <Button
                      className={`${couponError ? "mt-3" : "mt-10"} h-12 w-full`}
                      disabled={busy}
                      onClick={() => void next()}
                    >
                      {busy ? "Checking…" : "Next"}
                      <ArrowRight />
                    </Button>
                  </div>
                ) : (
                  <div className="mt-8">
                    <dl className="space-y-4 border-y py-6 text-sm">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Plan</dt>
                        <dd>
                          {plan.name} · {months} months
                        </dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">Offer</dt>
                        <dd className="text-success">{checkoutCoupon(coupon)}</dd>
                      </div>
                      <div className="flex items-center justify-between gap-3 pt-2">
                        <dt className="font-semibold">Total to pay</dt>
                        <dd className="text-3xl font-semibold text-primary">
                          {money(quote?.total_paise ?? planPrice(plan, planMonths(months)))}
                        </dd>
                      </div>
                    </dl>
                    <Button
                      className="mt-6 h-12 w-full"
                      disabled={busy || !quote}
                      onClick={() => void pay()}
                    >
                      {busy ? "Please wait…" : "Pay"}
                    </Button>
                    <Button
                      variant="ghost"
                      className="mt-2 w-full"
                      disabled={busy}
                      onClick={() => setStep("coupon")}
                    >
                      Change coupon
                    </Button>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </main>
    </div>
  );
}
