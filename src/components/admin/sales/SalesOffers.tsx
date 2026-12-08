import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Plus } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { Experiment, Offer, SalesRole } from "@/lib/sales/types";
import { planName } from "@/lib/sales/config";
import {
  applyPriceCard,
  archivePlan,
  campusPush,
  fetchExperiments,
  fetchOffers,
  fetchPlanStats,
  fetchPriceChanges,
  fetchSurvey,
  grantReferral,
  saveExperiment,
  saveOffer,
  salesKeys,
} from "@/lib/sales/api";
import {
  RECOMMENDED_CARD,
  bundleSaving,
  guardrailBreaches,
  priceOf,
  vanWestendorp,
} from "@/lib/sales/pricing";
import {
  Empty,
  Kpi,
  Loading,
  Section,
  Select,
  rupee,
  useSales,
  useSalesAction,
  when,
} from "./shared";

export function SalesOffers({ role }: { role: SalesRole | null }) {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">Offers & pricing</h1>
        <p className="text-sm text-muted-foreground">
          Price card, time-boxed offers, price research and experiments. Live prices change only
          when you press Apply.
        </p>
      </div>
      <Tabs defaultValue="card">
        <TabsList className="flex w-full flex-wrap justify-start">
          <TabsTrigger value="card">Price card</TabsTrigger>
          <TabsTrigger value="offers">Offers</TabsTrigger>
          <TabsTrigger value="research">Price research</TabsTrigger>
          <TabsTrigger value="experiments">Experiments</TabsTrigger>
          <TabsTrigger value="campus">Campus & referrals</TabsTrigger>
        </TabsList>
        <TabsContent value="card">
          <PriceCard role={role} />
        </TabsContent>
        <TabsContent value="offers">
          <Offers role={role} />
        </TabsContent>
        <TabsContent value="research">
          <Research />
        </TabsContent>
        <TabsContent value="experiments">
          <Experiments role={role} />
        </TabsContent>
        <TabsContent value="campus">
          <Campus role={role} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

const DUR = [12, 24, 36] as const;

function PriceCard({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const action = useSalesAction();
  const stats = useQuery({ queryKey: salesKeys.planStats, queryFn: fetchPlanStats });
  const changes = useQuery({ queryKey: ["sales", "price-changes"], queryFn: fetchPriceChanges });
  const plans = ctx.plans.data ?? [];
  const [draft, setDraft] = useState<Record<string, Record<number, string>>>(() =>
    Object.fromEntries(
      Object.entries(RECOMMENDED_CARD).map(([id, v]) => [
        id,
        Object.fromEntries(DUR.map((m) => [m, String(v[m] / 100)])),
      ]),
    ),
  );
  const [confirm, setConfirm] = useState<"apply" | string | null>(null);
  const card = Object.fromEntries(
    Object.entries(draft).map(([id, v]) => [
      id,
      Object.fromEntries(
        DUR.filter((m) => Number(v[m]) > 0).map((m) => [String(m), Math.round(Number(v[m]) * 100)]),
      ),
    ]),
  ) as Record<string, Record<string, number | null>>;
  const preview = plans.map((p) => ({
    ...p,
    price_year: card[p.id]?.["12"] ?? p.price_year,
    price_two_year: card[p.id]?.["24"] ?? p.price_two_year,
    price_three_year: card[p.id]?.["36"] ?? p.price_three_year,
  }));
  const breaches = preview.flatMap((p) =>
    DUR.map((m) => ({
      p,
      m,
      now: priceOf(
        plans.find((x) => x.id === p.id),
        m,
      ),
      next: priceOf(p, m),
    })).filter((x) => x.now && x.next && x.next < x.now * (ctx.cfg.pricing.minPercentOfList / 100)),
  );
  const saveNow = bundleSaving(plans, 12);
  const saveNext = bundleSaving(preview, 12);
  const base = plans.find((p) => p.id === "base");
  return (
    <div className="space-y-6 py-3">
      <Section title="Current vs proposed (₹)">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1">Plan</th>
                {DUR.map((m) => (
                  <th key={m}>{m / 12} year now</th>
                ))}
                {DUR.map((m) => (
                  <th key={`p${m}`}>{m / 12} year proposed</th>
                ))}
                <th>Sold</th>
              </tr>
            </thead>
            <tbody>
              {plans
                .filter((p) => p.enabled || draft[p.id])
                .map((p) => (
                  <tr key={p.id} className="border-t">
                    <td className="py-2 font-medium">
                      {p.name}
                      {!p.enabled && (
                        <span className="ml-1 text-xs text-muted-foreground">(off)</span>
                      )}
                    </td>
                    {DUR.map((m) => (
                      <td key={m} className="tabular-nums">
                        {rupee(priceOf(p, m))}
                      </td>
                    ))}
                    {DUR.map((m) => (
                      <td key={`p${m}`}>
                        {draft[p.id] ? (
                          <Input
                            className="h-8 w-24"
                            inputMode="numeric"
                            value={draft[p.id]![m] ?? ""}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                [p.id]: { ...draft[p.id]!, [m]: e.target.value.replace(/\D/g, "") },
                              })
                            }
                            disabled={role !== "admin"}
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground">unchanged</span>
                        )}
                      </td>
                    ))}
                    <td className="text-xs">
                      {(stats.data ?? [])
                        .filter((s) => s.plan_id === p.id)
                        .map((s) => `${s.months / 12}y: ${s.purchases}`)
                        .join(" · ") || "—"}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Proposed values start from the playbook's v1 card (a hypothesis to test). Panacea vs
          buying Reagent + Catalyst separately, 1 year: now{" "}
          {saveNow ? `saves ${rupee(saveNow.saving)} (${saveNow.percent}%)` : "no saving"}; proposed{" "}
          {saveNext ? `saves ${rupee(saveNext.saving)} (${saveNext.percent}%)` : "no saving"}.
        </p>
        {breaches.length > 0 && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5" />
            {breaches
              .map(
                (b) =>
                  `${b.p.name} ${b.m / 12}y drops more than ${100 - ctx.cfg.pricing.minPercentOfList}%`,
              )
              .join(" · ")}
          </p>
        )}
        {role === "admin" && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={() => setConfirm("apply")}>Apply proposed prices</Button>
            {base?.enabled && (
              <Button variant="outline" onClick={() => setConfirm("base")}>
                Archive Base plan
              </Button>
            )}
          </div>
        )}
      </Section>
      <Section title="Price change log">
        <Loading q={changes}>
          {(changes.data ?? []).length ? (
            <ul className="space-y-1 text-sm">
              {changes.data!.slice(0, 30).map((c) => (
                <li key={c.id} className="flex justify-between border-b py-1">
                  <span>
                    {planName(c.plan_id)} {c.months / 12}y: {rupee(c.old_paise)} →{" "}
                    {rupee(c.new_paise)}
                  </span>
                  <span className="text-xs text-muted-foreground">{when(c.changed_at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>
              No changes since the log started. Reports compare conversion before and after each
              change.
            </Empty>
          )}
        </Loading>
      </Section>
      <AlertDialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirm === "apply" ? "Change live prices?" : "Archive the Base plan?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "apply"
                ? "Students see the new prices on the plans page and at checkout immediately. Payments already in progress keep their price. The change is logged."
                : "Base disappears from the plans page. Existing Base subscribers keep their access until it ends."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                void action.run(
                  () => (confirm === "apply" ? applyPriceCard(card) : archivePlan("base")),
                  confirm === "apply" ? "Prices updated" : "Base archived",
                )
              }
            >
              Confirm
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const OFFER_KINDS: Record<Offer["kind"], string> = {
  founding: "Founding batch",
  trial_expiry: "Trial expiry",
  sprint: "Exam sprint",
  group: "Group / campus",
  referral: "Referral",
  custom: "Custom",
};
const blankOffer = (): Partial<Offer> => ({
  name: "",
  kind: "custom",
  code: "",
  plan_ids: [],
  months: [12],
  discount_type: "amount",
  discount_value: 30000,
  audience: "everyone",
  audience_value: null,
  starts_at: null,
  ends_at: null,
  seat_limit: null,
  one_per_student: true,
  combinable: false,
  group_min: null,
  enabled: false,
  notes: null,
});

function Offers({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const offers = useQuery({ queryKey: salesKeys.offers, queryFn: fetchOffers });
  const [edit, setEdit] = useState<Partial<Offer> | null>(null);
  const students = useMemo(
    () =>
      (ctx.leads.data ?? []).map((l) => ({
        id: l.id,
        label: l.full_name ? `${l.full_name} · ${l.email}` : l.email,
      })),
    [ctx.leads.data],
  );
  const studentName = (id: string | null) =>
    students.find((x) => x.id === id)?.label.split(" · ")[0] ?? id ?? "";
  const all = offers.data ?? [];
  const publicOffers = all.filter((o) => o.audience !== "student");
  const personal = all.filter((o) => o.audience === "student");
  const card = (o: Offer) => {
    const live =
      o.enabled &&
      (!o.starts_at || Date.parse(o.starts_at) <= Date.now()) &&
      (!o.ends_at || Date.parse(o.ends_at) > Date.now());
    return (
      <div key={o.id} className="rounded-xl border p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-semibold">{o.name}</p>
            <p className="font-mono text-xs">
              {o.code} · {OFFER_KINDS[o.kind]}
            </p>
          </div>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${live ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}
          >
            {live ? "Live" : o.enabled ? "Scheduled / ended" : "Off"}
          </span>
        </div>
        <p className="mt-2 text-sm">
          {o.discount_type === "percent"
            ? `${o.discount_value}% off`
            : o.discount_type === "amount"
              ? `${rupee(o.discount_value)} off`
              : o.discount_type === "target_price"
                ? `Pay ${rupee(o.discount_value)}`
                : `+${o.discount_value} months`}{" "}
          · {o.plan_ids.length ? o.plan_ids.map(planName).join(", ") : "All plans"} ·{" "}
          {o.months.length ? o.months.map((m) => `${m / 12}y`).join("/") : "any duration"}
        </p>
        <p className="text-xs text-muted-foreground">
          {o.audience === "student"
            ? `Only ${studentName(o.audience_value)}`
            : `${o.audience}${o.audience_value ? `: ${o.audience_value}` : ""}`}
          {o.ends_at ? ` · ends ${when(o.ends_at)}` : ""}
          {o.seat_limit ? ` · ${o.purchases ?? 0}/${o.seat_limit} seats` : ""}
        </p>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center text-xs">
          <div>
            <p className="font-semibold">{o.reached ?? 0}</p>
            <p className="text-muted-foreground">reached</p>
          </div>
          <div>
            <p className="font-semibold">{o.attempts ?? 0}</p>
            <p className="text-muted-foreground">tried</p>
          </div>
          <div>
            <p className="font-semibold">{o.purchases ?? 0}</p>
            <p className="text-muted-foreground">paid</p>
          </div>
          <div>
            <p className="font-semibold">{rupee(o.revenue_paise ?? 0)}</p>
            <p className="text-muted-foreground">revenue</p>
          </div>
        </div>
        {o.approved_reason && (
          <p className="mt-2 text-xs text-amber-800">Below floor, approved: {o.approved_reason}</p>
        )}
        {role === "admin" && (
          <Button size="sm" variant="outline" className="mt-3" onClick={() => setEdit(o)}>
            Edit
          </Button>
        )}
      </div>
    );
  };
  return (
    <div className="space-y-4 py-3">
      {role === "admin" && (
        <Button onClick={() => setEdit(blankOffer())}>
          <Plus className="mr-1.5 h-4 w-4" />
          New offer
        </Button>
      )}
      {edit && (
        <OfferForm
          offer={edit}
          plans={ctx.plans.data ?? []}
          cfg={ctx.cfg}
          students={students}
          onClose={() => setEdit(null)}
        />
      )}
      <Loading q={offers}>
        <div className="grid gap-3 md:grid-cols-2">{publicOffers.map(card)}</div>
        {!publicOffers.length && <Empty>No offers yet.</Empty>}
        {personal.length > 0 && (
          <>
            <p className="pt-2 text-sm font-semibold">
              Personal coupons ({personal.length}){" "}
              <span className="text-xs font-normal text-muted-foreground">
                · create them from a student's Coupon tab
              </span>
            </p>
            <div className="grid gap-3 md:grid-cols-2">{personal.map(card)}</div>
          </>
        )}
      </Loading>
      <p className="text-xs text-muted-foreground">
        Students enter the offer code at checkout. The server checks dates, plan, audience, seats
        and the price floor, so a code can't be misused. Extra-month offers are recorded but the
        months are granted by an admin after payment.
      </p>
    </div>
  );
}

function OfferForm({
  offer,
  plans,
  cfg,
  students,
  onClose,
}: {
  offer: Partial<Offer>;
  plans: {
    id: string;
    name: string;
    price_year: number;
    price_two_year: number | null;
    price_three_year: number | null;
    enabled: boolean;
  }[];
  cfg: ReturnType<typeof useSales>["cfg"];
  students: { id: string; label: string }[];
  onClose: () => void;
}) {
  const action = useSalesAction();
  const [studentQuery, setStudentQuery] = useState(
    () => students.find((x) => x.id === offer.audience_value)?.label ?? offer.audience_value ?? "",
  );
  const [o, setO] = useState<Partial<Offer>>(offer);
  const [reason, setReason] = useState(offer.approved_reason ?? "");
  const value =
    o.discount_type === "percent" || o.discount_type === "extra_months"
      ? String(o.discount_value ?? 0)
      : String((o.discount_value ?? 0) / 100);
  const breaches = guardrailBreaches(
    {
      discount_type: o.discount_type ?? "amount",
      discount_value: o.discount_value ?? 0,
      plan_ids: o.plan_ids ?? [],
      months: o.months ?? [],
    },
    plans,
    cfg,
  );
  const toggle = <T,>(arr: T[], v: T) =>
    arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  return (
    <Section
      title={o.id ? "Edit offer" : "New offer"}
      action={
        <Button size="sm" variant="ghost" onClick={onClose}>
          Close
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-xs">Name</Label>
          <Input value={o.name ?? ""} onChange={(e) => setO({ ...o, name: e.target.value })} />
        </div>
        <div>
          <Label className="text-xs">Code students type</Label>
          <Input
            value={o.code ?? ""}
            onChange={(e) =>
              setO({ ...o, code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, "") })
            }
          />
        </div>
        <div>
          <Label className="text-xs">Type</Label>
          <Select
            value={o.kind ?? "custom"}
            onChange={(v) => setO({ ...o, kind: v as Offer["kind"] })}
            className="w-full"
          >
            {Object.entries(OFFER_KINDS).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </Select>
        </div>
        <div className="flex gap-2">
          <div className="flex-1">
            <Label className="text-xs">Discount</Label>
            <Select
              value={o.discount_type ?? "amount"}
              onChange={(v) => setO({ ...o, discount_type: v as Offer["discount_type"] })}
              className="w-full"
            >
              <option value="amount">₹ off</option>
              <option value="percent">% off</option>
              <option value="target_price">Final price ₹</option>
              <option value="extra_months">Extra months</option>
            </Select>
          </div>
          <div className="w-28">
            <Label className="text-xs">Value</Label>
            <Input
              inputMode="numeric"
              value={value}
              onChange={(e) => {
                const n = Number(e.target.value.replace(/\D/g, "")) || 0;
                setO({
                  ...o,
                  discount_value:
                    o.discount_type === "percent" || o.discount_type === "extra_months"
                      ? n
                      : n * 100,
                });
              }}
            />
          </div>
        </div>
        <div>
          <Label className="text-xs">Plans (none = all)</Label>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {plans
              .filter((p) => p.enabled)
              .map((p) => (
                <button
                  type="button"
                  key={p.id}
                  onClick={() => setO({ ...o, plan_ids: toggle(o.plan_ids ?? [], p.id) })}
                  className={`rounded-full border px-2.5 py-1 text-xs ${(o.plan_ids ?? []).includes(p.id) ? "bg-primary text-primary-foreground" : ""}`}
                >
                  {p.name}
                </button>
              ))}
          </div>
        </div>
        <div>
          <Label className="text-xs">Durations (none = all)</Label>
          <div className="mt-1 flex gap-1.5">
            {DUR.map((m) => (
              <button
                type="button"
                key={m}
                onClick={() => setO({ ...o, months: toggle(o.months ?? [], m) })}
                className={`rounded-full border px-2.5 py-1 text-xs ${(o.months ?? []).includes(m) ? "bg-primary text-primary-foreground" : ""}`}
              >
                {m / 12} year
              </button>
            ))}
          </div>
        </div>
        <div>
          <Label className="text-xs">Who can use it</Label>
          <Select
            value={o.audience ?? "everyone"}
            onChange={(v) => setO({ ...o, audience: v as Offer["audience"] })}
            className="w-full"
          >
            <option value="everyone">Everyone</option>
            <option value="trial">Anyone who had a trial</option>
            <option value="trial_window">Trial ending ±48h</option>
            <option value="college">One college</option>
            <option value="year">Study year(s)</option>
            <option value="student">One student</option>
          </Select>
        </div>
        {o.audience === "student" && (
          <div>
            <Label className="text-xs">Student (search name or email)</Label>
            <Input
              list="sales-offer-students"
              value={studentQuery}
              onChange={(e) => {
                const q = e.target.value;
                setStudentQuery(q);
                const hit = students.find((x) => x.label === q || x.id === q);
                setO({ ...o, audience_value: hit ? hit.id : "" });
              }}
            />
            <datalist id="sales-offer-students">
              {students.map((x) => (
                <option key={x.id} value={x.label} />
              ))}
            </datalist>
            {!o.audience_value && studentQuery && (
              <p className="mt-1 text-[11px] text-destructive">Pick a student from the list</p>
            )}
          </div>
        )}
        {["college", "year"].includes(o.audience ?? "") && (
          <div>
            <Label className="text-xs">
              {o.audience === "college"
                ? "College name"
                : o.audience === "year"
                  ? "Years, comma separated (e.g. Fourth, Intern)"
                  : "Student ID"}
            </Label>
            <Input
              value={o.audience_value ?? ""}
              onChange={(e) => setO({ ...o, audience_value: e.target.value })}
            />
          </div>
        )}
        <div>
          <Label className="text-xs">Starts</Label>
          <Input
            type="datetime-local"
            value={o.starts_at ? o.starts_at.slice(0, 16) : ""}
            onChange={(e) =>
              setO({
                ...o,
                starts_at: e.target.value ? new Date(e.target.value).toISOString() : null,
              })
            }
          />
        </div>
        <div>
          <Label className="text-xs">Ends (offers should always end)</Label>
          <Input
            type="datetime-local"
            value={o.ends_at ? o.ends_at.slice(0, 16) : ""}
            onChange={(e) =>
              setO({
                ...o,
                ends_at: e.target.value ? new Date(e.target.value).toISOString() : null,
              })
            }
          />
        </div>
        <div>
          <Label className="text-xs">Seat limit</Label>
          <Input
            inputMode="numeric"
            value={o.seat_limit ?? ""}
            onChange={(e) =>
              setO({
                ...o,
                seat_limit: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null,
              })
            }
          />
        </div>
        {o.kind === "group" && (
          <div>
            <Label className="text-xs">Minimum group size</Label>
            <Input
              inputMode="numeric"
              value={o.group_min ?? ""}
              onChange={(e) =>
                setO({
                  ...o,
                  group_min: e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null,
                })
              }
            />
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={o.one_per_student ?? true}
            onCheckedChange={(v) => setO({ ...o, one_per_student: v })}
          />
          Once per student
        </label>
        <label className="flex items-center gap-2 text-sm">
          <Switch
            checked={o.enabled ?? false}
            onCheckedChange={(v) => setO({ ...o, enabled: v })}
          />
          Enabled
        </label>
        <div className="sm:col-span-2">
          <Label className="text-xs">Notes</Label>
          <Textarea
            rows={2}
            value={o.notes ?? ""}
            onChange={(e) => setO({ ...o, notes: e.target.value })}
          />
        </div>
      </div>
      {breaches.length > 0 && (
        <div className="mt-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <p className="font-semibold">Below the price floor</p>
          {breaches.map((b) => (
            <p key={`${b.plan}${b.months}`} className="text-xs">
              {b.plan} {b.months / 12}y: {rupee(b.list)} → {rupee(b.final)}
            </p>
          ))}
          <Input
            className="mt-2"
            placeholder="Written reason to approve (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <Button
          disabled={
            action.busy ||
            !o.name ||
            !o.code ||
            (o.audience === "student" && !o.audience_value) ||
            (breaches.length > 0 && !reason.trim())
          }
          onClick={() =>
            void action
              .run(() => saveOffer({ ...o, approved_reason: reason }), "Offer saved")
              .then((id) => {
                if (id) onClose();
              })
          }
        >
          Save offer
        </Button>
      </div>
    </Section>
  );
}

function Research() {
  const survey = useQuery({ queryKey: salesKeys.survey, queryFn: fetchSurvey });
  const [plan, setPlan] = useState("all");
  const rows = (survey.data ?? []).filter((r) => plan === "all" || r.plan_id === plan);
  const vw = useMemo(() => vanWestendorp(rows), [rows]);
  const parents = rows.filter((r) => r.parents_decide).length;
  return (
    <div className="space-y-4 py-3">
      <div className="flex items-center gap-2">
        <Select label="Plan" value={plan} onChange={setPlan}>
          <option value="all">All plans</option>
          <option value="reagent">Reagent</option>
          <option value="catalyst">Catalyst</option>
          <option value="panacea">Panacea</option>
        </Select>
        <span className="text-sm text-muted-foreground">
          {rows.length} answers from the in-app price survey
        </span>
      </div>
      <Loading q={survey}>
        {vw && vw.n >= 5 ? (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Kpi
                label="Acceptable from"
                value={vw.pmc ? `₹${vw.pmc.toLocaleString("en-IN")}` : "—"}
                hint="Point of marginal cheapness"
              />
              <Kpi
                label="Acceptable up to"
                value={vw.pme ? `₹${vw.pme.toLocaleString("en-IN")}` : "—"}
                hint="Point of marginal expensiveness"
              />
              <Kpi
                label="Optimal price"
                value={vw.opp ? `₹${vw.opp.toLocaleString("en-IN")}` : "—"}
              />
              <Kpi label="Parents decide" value={`${parents} of ${rows.length}`} />
            </div>
            <Section title="Van Westendorp curves">
              <div className="h-72">
                <ResponsiveContainer>
                  <LineChart
                    data={vw.points.map((p) => ({
                      ...p,
                      notCheap: 1 - p.cheap,
                      notExpensive: 1 - p.expensive,
                    }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" opacity={0.3} />
                    <XAxis dataKey="price" fontSize={10} tickFormatter={(v: number) => `₹${v}`} />
                    <YAxis
                      fontSize={10}
                      tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
                      width={36}
                    />
                    <Tooltip
                      formatter={(v: number) => `${Math.round(v * 100)}%`}
                      labelFormatter={(v) => `₹${v}`}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <Line dataKey="tooCheap" name="Too cheap" stroke="#64748b" dot={false} />
                    <Line
                      dataKey="notCheap"
                      name="Not a bargain"
                      stroke="#0e7490"
                      dot={false}
                      strokeDasharray="4 3"
                    />
                    <Line
                      dataKey="notExpensive"
                      name="Not expensive"
                      stroke="#f59e0b"
                      dot={false}
                      strokeDasharray="4 3"
                    />
                    <Line
                      dataKey="tooExpensive"
                      name="Too expensive"
                      stroke="#dc2626"
                      dot={false}
                    />
                    {vw.pmc && (
                      <ReferenceLine
                        x={
                          vw.points.reduce((a, b) =>
                            Math.abs(b.price - vw.pmc!) < Math.abs(a.price - vw.pmc!) ? b : a,
                          ).price
                        }
                        stroke="#16a34a"
                      />
                    )}
                    {vw.pme && (
                      <ReferenceLine
                        x={
                          vw.points.reduce((a, b) =>
                            Math.abs(b.price - vw.pme!) < Math.abs(a.price - vw.pme!) ? b : a,
                          ).price
                        }
                        stroke="#16a34a"
                      />
                    )}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Section>
          </>
        ) : (
          <Empty>
            Need at least 5 answers. Turn on the price survey in Sales settings; students who view
            plans are asked four quick price questions.
          </Empty>
        )}
      </Loading>
    </div>
  );
}

function Experiments({ role }: { role: SalesRole | null }) {
  const exps = useQuery({ queryKey: salesKeys.experiments, queryFn: fetchExperiments });
  const action = useSalesAction();
  const [draft, setDraft] = useState<Partial<Experiment>>({
    title: "",
    hypothesis: "",
    metric: "Purchases per 100 plan viewers",
    impact: 5,
    confidence: 5,
    ease: 5,
    status: "backlog",
  });
  const ice = (e: Partial<Experiment>) =>
    Math.round((((e.impact ?? 0) + (e.confidence ?? 0) + (e.ease ?? 0)) / 3) * 10) / 10;
  const sorted = [...(exps.data ?? [])].sort((a, b) =>
    a.status === "running" ? -1 : b.status === "running" ? 1 : ice(b) - ice(a),
  );
  return (
    <div className="space-y-4 py-3">
      {role === "admin" && (
        <Section title="Add an experiment">
          <div className="grid gap-2 sm:grid-cols-6">
            <Input
              className="sm:col-span-3"
              placeholder="What you'll try (e.g. Show ₹/day on the plans page)"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
            <Input
              className="sm:col-span-3"
              placeholder="Metric"
              value={draft.metric}
              onChange={(e) => setDraft({ ...draft, metric: e.target.value })}
            />
            <Input
              className="sm:col-span-6"
              placeholder="Hypothesis: we believe… because…"
              value={draft.hypothesis ?? ""}
              onChange={(e) => setDraft({ ...draft, hypothesis: e.target.value })}
            />
            {(["impact", "confidence", "ease"] as const).map((k) => (
              <label key={k} className="flex items-center gap-2 text-xs capitalize sm:col-span-2">
                {k}
                <Input
                  type="number"
                  min={1}
                  max={10}
                  className="h-8 w-16"
                  value={draft[k]}
                  onChange={(e) => setDraft({ ...draft, [k]: Number(e.target.value) })}
                />
              </label>
            ))}
          </div>
          <Button
            className="mt-3"
            disabled={!draft.title || action.busy}
            onClick={() =>
              void action
                .run(() => saveExperiment(draft as Record<string, unknown>), "Added")
                .then(() => setDraft({ ...draft, title: "", hypothesis: "" }))
            }
          >
            Add
          </Button>
        </Section>
      )}
      <Loading q={exps}>
        {sorted.length ? (
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1">Experiment</th>
                <th>ICE</th>
                <th>Status</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((e) => (
                <tr key={e.id} className="border-t align-top">
                  <td className="py-2">
                    <p className="font-medium">{e.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {e.hypothesis} · {e.metric}
                    </p>
                  </td>
                  <td className="py-2 tabular-nums">{ice(e)}</td>
                  <td className="py-2">
                    {role === "admin" ? (
                      <Select
                        label="Status"
                        value={e.status}
                        onChange={(v) =>
                          void action.run(
                            () =>
                              saveExperiment({
                                ...e,
                                status: v,
                                started_on:
                                  v === "running" && !e.started_on
                                    ? new Date().toISOString().slice(0, 10)
                                    : e.started_on,
                                ended_on: ["done", "dropped"].includes(v)
                                  ? new Date().toISOString().slice(0, 10)
                                  : e.ended_on,
                              }),
                            "Updated",
                          )
                        }
                        className="h-8 text-xs"
                      >
                        <option value="backlog">Backlog</option>
                        <option value="running">Running</option>
                        <option value="done">Done</option>
                        <option value="dropped">Dropped</option>
                      </Select>
                    ) : (
                      e.status
                    )}
                  </td>
                  <td className="py-2 text-xs">
                    {role === "admin" ? (
                      <Input
                        className="h-8 text-xs"
                        defaultValue={e.result ?? ""}
                        placeholder="What happened"
                        onBlur={(ev) => {
                          if (ev.target.value !== (e.result ?? ""))
                            void action.run(
                              () => saveExperiment({ ...e, result: ev.target.value }),
                              "Saved",
                            );
                        }}
                      />
                    ) : (
                      e.result
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Empty>No experiments yet. Run one change at a time for at least 2 weeks.</Empty>
        )}
      </Loading>
    </div>
  );
}

function Campus({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const action = useSalesAction();
  const [college, setCollege] = useState("");
  const [due, setDue] = useState(() => {
    const d = new Date(Date.now() + 86400_000);
    d.setHours(11, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const colleges = useMemo(() => {
    const m = new Map<
      string,
      { students: number; paying: number; trials: number; free: string[] }
    >();
    for (const s of ctx.scored) {
      if (!s.lead.college || s.lead.lead?.is_internal) continue;
      const k = s.lead.college.trim();
      const c = m.get(k) ?? { students: 0, paying: 0, trials: 0, free: [] };
      c.students++;
      if (s.lead.paid.active && s.lead.paid.ever_paid) c.paying++;
      else {
        if (s.lead.trial) c.trials++;
        if (!s.lead.lead?.do_not_contact) c.free.push(s.lead.id);
      }
      m.set(k, c);
    }
    return [...m.entries()].sort(
      (a, b) => b[1].paying - a[1].paying || b[1].students - a[1].students,
    );
  }, [ctx.scored]);
  const referred = ctx.scored.filter(
    (s) =>
      s.lead.lead?.referred_by && !s.lead.lead.referral_reward_granted_at && s.lead.paid.ever_paid,
  );
  const sel = colleges.find(([c]) => c === college);
  return (
    <div className="space-y-6 py-3">
      <Section title="Colleges (social proof and campus pushes)">
        <div className="max-h-96 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-card text-left text-xs text-muted-foreground">
              <tr>
                <th className="py-1">College</th>
                <th>Students</th>
                <th>Paying</th>
                <th>Trials</th>
                <th>Not paying</th>
              </tr>
            </thead>
            <tbody>
              {colleges.slice(0, 150).map(([c, v]) => (
                <tr
                  key={c}
                  className={`cursor-pointer border-t ${college === c ? "bg-primary/10" : "hover:bg-muted/40"}`}
                  onClick={() => setCollege(c)}
                >
                  <td className="py-1.5">{c}</td>
                  <td>{v.students}</td>
                  <td
                    className={
                      v.paying >= ctx.cfg.pricing.socialProofMin
                        ? "font-semibold text-emerald-700"
                        : ""
                    }
                  >
                    {v.paying}
                  </td>
                  <td>{v.trials}</td>
                  <td>{v.free.length}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          Colleges with {ctx.cfg.pricing.socialProofMin}+ paying students show “
          {ctx.cfg.pricing.socialProofMin}+ students from your college use Elixir” on the plans
          page.
        </p>
        {role === "admin" && sel && (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border p-3 text-sm">
            <span>
              Campus push to <b>{sel[1].free.length}</b> non-paying students at {college}:
            </span>
            <Input
              type="datetime-local"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              className="h-9 w-52"
            />
            <Button
              size="sm"
              disabled={!sel[1].free.length || action.busy}
              onClick={() =>
                void action.run(
                  () => campusPush(college, sel[1].free, new Date(due).toISOString()),
                  "Campus calls queued",
                )
              }
            >
              Queue calls
            </Button>
          </div>
        )}
      </Section>
      <Section title={`Referral rewards due (${referred.length})`}>
        {referred.length ? (
          <ul className="divide-y">
            {referred.map((s) => (
              <li key={s.lead.id} className="flex items-center justify-between py-2 text-sm">
                <span>
                  {s.lead.full_name ?? s.lead.email} paid · referred by{" "}
                  {ctx.scored.find((x) => x.lead.id === s.lead.lead?.referred_by)?.lead.full_name ??
                    "a student"}
                </span>
                {role === "admin" && (
                  <Button
                    size="sm"
                    disabled={action.busy}
                    onClick={() =>
                      void action.run(() => grantReferral(s.lead.id), "Reward granted")
                    }
                  >
                    Grant {ctx.cfg.referral.rewardMonths} month to both
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>No referral rewards waiting.</Empty>
        )}
      </Section>
    </div>
  );
}
