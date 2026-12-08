import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Copy, Pause, Play, RefreshCw, Ticket, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { planName } from "@/lib/sales/config";
import { guardrailBreaches } from "@/lib/sales/pricing";
import { paymentLink, whatsappLink } from "@/lib/sales/templates";
import { deleteOffer, fetchOffers, logInteraction, saveOffer, salesKeys } from "@/lib/sales/api";
import {
  STATUS_LABEL,
  cleanCode,
  dateInDaysIST,
  discountLabel,
  draftProblem,
  isPersonalFor,
  personalCode,
  personalPayload,
  personalStatus,
  togglePayload,
  type PersonalDiscount,
  type PersonalStatus,
} from "@/lib/sales/personal-coupons";
import type { Offer } from "@/lib/sales/types";
import { Section, rupee, useSalesAction, when, type Scored, type useSales } from "./shared";

type SalesCtx = ReturnType<typeof useSales>;
const DUR = [12, 24, 36];

const STATUS_CLASS: Record<PersonalStatus, string> = {
  active: "bg-emerald-100 text-emerald-800",
  scheduled: "bg-sky-100 text-sky-800",
  used: "bg-violet-100 text-violet-800",
  expired: "bg-slate-100 text-slate-600",
  paused: "bg-amber-100 text-amber-900",
};

/** Admin-only: create and manage discount codes that only this student's account can use. */
export function PersonalCoupons({ item, ctx }: { item: Scored; ctx: SalesCtx }) {
  const { lead } = item;
  const action = useSalesAction();
  const offers = useQuery({ queryKey: salesKeys.offers, queryFn: fetchOffers, staleTime: 30_000 });
  const plans = useMemo(() => (ctx.plans.data ?? []).filter((p) => p.enabled), [ctx.plans.data]);
  const mine = useMemo(
    () =>
      (offers.data ?? [])
        .filter((o) => isPersonalFor(o, lead.id))
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)),
    [offers.data, lead.id],
  );

  const [type, setType] = useState<PersonalDiscount>("percent");
  const [raw, setRaw] = useState("10");
  const value = (Number(raw.replace(/\D/g, "")) || 0) * (type === "amount" ? 100 : 1);
  const [planIds, setPlanIds] = useState<string[]>([]);
  const [months, setMonths] = useState<number[]>([]);
  const [validUntil, setValidUntil] = useState(dateInDaysIST(7));
  const [code, setCode] = useState(() => personalCode(lead.full_name, "percent", 10));
  const [codeTouched, setCodeTouched] = useState(false);
  const [note, setNote] = useState("");
  const [reason, setReason] = useState("");

  const refreshCode = (t = type, v = value) => setCode(personalCode(lead.full_name, t, v));
  const toggle = <T,>(arr: T[], v: T) =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];

  const draft = {
    userId: lead.id,
    studentName: lead.full_name,
    code,
    type,
    value,
    planIds,
    months,
    validUntil: validUntil || null,
    note,
    reason: reason.trim(),
  };
  const problem = draftProblem(draft);
  const breaches = guardrailBreaches(
    { discount_type: type, discount_value: value, plan_ids: planIds, months },
    plans,
    ctx.cfg,
  );
  const needsReason = breaches.length > 0 && !reason.trim();

  // Example price so the admin sees what the student will pay.
  const examplePlan =
    plans.find((p) =>
      planIds.length ? planIds.includes(p.id) : p.id === (lead.journey.last_plan ?? "panacea"),
    ) ?? plans[0];
  const exampleMonths = months[0] ?? 12;
  const list = examplePlan
    ? exampleMonths === 12
      ? examplePlan.price_year
      : exampleMonths === 24
        ? examplePlan.price_two_year
        : examplePlan.price_three_year
    : null;
  const final =
    list && list > 0
      ? type === "percent"
        ? Math.max(100, Math.round((list * (100 - Math.min(value, 100))) / 100))
        : Math.max(100, list - value)
      : null;

  const linkFor = (o: Offer) =>
    paymentLink(
      o.plan_ids[0] ?? lead.journey.last_plan ?? "panacea",
      o.months[0] ?? lead.journey.last_months ?? 12,
      o.code,
    );
  const messageFor = (o: Offer) => {
    const first = (lead.full_name ?? "").trim().split(/\s+/)[0] || "there";
    const scope = `${o.plan_ids.length ? o.plan_ids.map(planName).join(" / ") : "any plan"}${o.months.length ? ` (${o.months.map((m) => `${m / 12} year`).join(" / ")})` : ""}`;
    return `Hi ${first}, here's a special Elixir offer just for you: ${discountLabel(o)} on ${scope}. Use code ${o.code} at checkout${o.ends_at ? ` before ${new Date(o.ends_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}` : ""}. It works only on your account.\n${linkFor(o)}`;
  };
  const logSent = (o: Offer) =>
    void logInteraction({
      user_id: lead.id,
      channel: "payment_link",
      notes: linkFor(o),
      meta: { coupon: o.code, personal: true },
      lead_patch: { board_bucket: "offer_sent" },
    }).catch(() => {});

  const create = () =>
    void action
      .run(
        async () => {
          const id = await saveOffer(personalPayload(draft));
          await logInteraction({
            user_id: lead.id,
            channel: "offer",
            notes: `Personal coupon ${code}: ${type === "percent" ? `${value}% off` : `${rupee(value)} off`}`,
            meta: { coupon: code, personal: true, offer_id: id },
          }).catch(() => {});
          return id;
        },
        `Coupon ${code} created for ${lead.full_name || lead.email}`,
      )
      .then((id) => {
        if (!id) return;
        setNote("");
        setReason("");
        setCodeTouched(false);
        refreshCode();
      });

  return (
    <Section
      title="Personal coupon"
      action={
        <span className="text-xs text-muted-foreground">
          Only this student's account can use it
        </span>
      }
    >
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <Label className="text-xs">Discount</Label>
            <div className="mt-1 flex gap-2">
              <div className="inline-flex overflow-hidden rounded-md border">
                {(["percent", "amount"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setType(t);
                      const v = Number(raw.replace(/\D/g, "")) || 0;
                      if (t === "percent" && v > 100) setRaw("10");
                      if (!codeTouched) refreshCode(t, t === "amount" ? v * 100 : Math.min(v, 100));
                    }}
                    className={cn(
                      "px-3 py-1.5 text-xs font-semibold",
                      type === t ? "bg-primary text-primary-foreground" : "bg-background",
                    )}
                  >
                    {t === "percent" ? "% off" : "₹ off"}
                  </button>
                ))}
              </div>
              <div className="relative flex-1">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  {type === "amount" ? "₹" : ""}
                </span>
                <Input
                  inputMode="numeric"
                  aria-label={type === "percent" ? "Percent off" : "Rupees off"}
                  className={cn("h-9", type === "amount" && "pl-6")}
                  value={raw}
                  onChange={(e) => {
                    const v = e.target.value
                      .replace(/\D/g, "")
                      .slice(0, type === "percent" ? 3 : 6);
                    setRaw(v);
                    if (!codeTouched)
                      refreshCode(type, (Number(v) || 0) * (type === "amount" ? 100 : 1));
                  }}
                />
                <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  {type === "percent" ? "%" : ""}
                </span>
              </div>
            </div>
          </div>
          <div>
            <Label className="text-xs">Coupon code</Label>
            <div className="mt-1 flex gap-2">
              <Input
                className="h-9 font-mono"
                value={code}
                onChange={(e) => {
                  setCode(cleanCode(e.target.value));
                  setCodeTouched(true);
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label="New code"
                onClick={() => {
                  setCodeTouched(false);
                  refreshCode();
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <div>
            <Label className="text-xs">Plans (none = all)</Label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {plans.map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setPlanIds(toggle(planIds, p.id))}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs",
                    planIds.includes(p.id) && "bg-primary text-primary-foreground",
                  )}
                >
                  {p.name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label className="text-xs">Durations (none = all)</Label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {DUR.map((m) => (
                <button
                  type="button"
                  key={m}
                  onClick={() => setMonths(toggle(months, m))}
                  className={cn(
                    "rounded-full border px-2.5 py-1 text-xs",
                    months.includes(m) && "bg-primary text-primary-foreground",
                  )}
                >
                  {m / 12} year
                </button>
              ))}
            </div>
          </div>
          <div>
            <Label className="text-xs">Valid until (end of day, IST)</Label>
            <Input
              type="date"
              className="mt-1 h-9"
              min={dateInDaysIST(0)}
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
            />
          </div>
          <div>
            <Label className="text-xs">Internal note (optional)</Label>
            <Input
              className="mt-1 h-9"
              placeholder="Why this student gets it"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        {examplePlan && list && final !== null && value > 0 && (
          <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs">
            {examplePlan.name} · {exampleMonths / 12} year:{" "}
            <s className="text-muted-foreground">{rupee(list)}</s> <b>{rupee(final)}</b> · single
            use, works only when {lead.full_name || lead.email} is signed in
          </p>
        )}

        {breaches.length > 0 && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">Below the price floor</p>
            {breaches.map((b) => (
              <p key={`${b.plan}${b.months}`} className="text-xs">
                {b.plan} {b.months / 12}y: {rupee(b.list)} → {rupee(b.final)}
              </p>
            ))}
            <Input
              className="mt-2 bg-white"
              placeholder="Written reason to approve (required)"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>
        )}

        {problem && value > 0 && <p className="text-xs text-destructive">{problem}</p>}
        <Button disabled={action.busy || !!problem || needsReason} onClick={create}>
          <Ticket className="mr-1.5 h-4 w-4" />
          Create coupon
        </Button>

        {mine.length > 0 && (
          <div className="space-y-2 border-t pt-3">
            <p className="text-xs font-semibold text-muted-foreground">
              {lead.full_name?.split(/\s+/)[0] || "This student"}'s coupons
            </p>
            {mine.map((o) => {
              const status = personalStatus(o);
              const wa = whatsappLink(lead, messageFor(o));
              const canSend = status === "active" || status === "scheduled";
              return (
                <div key={o.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-semibold">{o.code}</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-bold",
                          STATUS_CLASS[status],
                        )}
                      >
                        {STATUS_LABEL[status]}
                      </span>
                    </div>
                    <span className="text-sm font-semibold">{discountLabel(o)}</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {o.plan_ids.length ? o.plan_ids.map(planName).join(", ") : "All plans"} ·{" "}
                    {o.months.length ? o.months.map((m) => `${m / 12}y`).join("/") : "any duration"}{" "}
                    · {o.ends_at ? `until ${when(o.ends_at)}` : "no end date"}
                    {(o.attempts ?? 0) > 0 ? ` · tried ${o.attempts}×` : ""}
                    {o.notes ? ` · ${o.notes}` : ""}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        void navigator.clipboard.writeText(o.code);
                        toast.success("Code copied");
                      }}
                    >
                      <Copy className="mr-1 h-3.5 w-3.5" />
                      Code
                    </Button>
                    {canSend && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void navigator.clipboard.writeText(messageFor(o));
                          toast.success("Message with checkout link copied");
                          logSent(o);
                        }}
                      >
                        <Copy className="mr-1 h-3.5 w-3.5" />
                        Message + link
                      </Button>
                    )}
                    {canSend && wa && !lead.lead?.do_not_contact && (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => logSent(o)}
                        className="inline-flex items-center rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                      >
                        Send on WhatsApp
                      </a>
                    )}
                    {(status === "active" || status === "scheduled" || status === "paused") && (
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={action.busy}
                        onClick={() =>
                          void action.run(
                            () => saveOffer(togglePayload(o, !o.enabled)),
                            o.enabled ? `${o.code} paused` : `${o.code} is active again`,
                          )
                        }
                      >
                        {o.enabled ? (
                          <Pause className="mr-1 h-3.5 w-3.5" />
                        ) : (
                          <Play className="mr-1 h-3.5 w-3.5" />
                        )}
                        {o.enabled ? "Pause" : "Resume"}
                      </Button>
                    )}
                    {(o.attempts ?? 0) === 0 && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-destructive hover:text-destructive"
                        disabled={action.busy}
                        onClick={() => {
                          if (
                            !window.confirm(
                              `Delete coupon ${o.code}? The student won't be able to use it.`,
                            )
                          )
                            return;
                          void action.run(() => deleteOffer(o.id), `${o.code} deleted`);
                        }}
                      >
                        <Trash2 className="mr-1 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Section>
  );
}
