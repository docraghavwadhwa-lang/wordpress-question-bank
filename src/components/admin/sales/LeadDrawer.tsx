import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarPlus, Check, Copy, Link2, Mail, MessageSquare, Clock, X } from "lucide-react";
import { toast } from "sonner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { SalesRole, Task } from "@/lib/sales/types";
import {
  CALLBACK_PURPOSES,
  COMPETITORS,
  DISPOSITIONS,
  FEEDBACK_TAGS,
  LOST_REASONS,
  OBJECTION_TAGS,
  QUEUES,
  dispositionLabel,
  planName,
  type Disposition,
  type QueueKey,
} from "@/lib/sales/config";
import {
  accuracy,
  activationStatus,
  recommendedPlan,
  scriptFor,
  trialState,
  yearShort,
} from "@/lib/sales/scoring";
import { planOutcome } from "@/lib/sales/outcomes";
import {
  fillTemplate,
  googleCalendarLink,
  mailLink,
  paymentLink,
  smsLink,
  templateVars,
  whatsappLink,
} from "@/lib/sales/templates";
import {
  extendTrial,
  fetchLeadDetail,
  fetchOffers,
  logInteraction,
  saveTask,
  salesKeys,
  updateLead,
  assignLeads,
} from "@/lib/sales/api";
import {
  ContactButtons,
  Section,
  Select,
  TierBadge,
  WhyPanel,
  ago,
  canWrite,
  fromLocalInput,
  rupee,
  toLocalInput,
  useMe,
  useSalesAction,
  useTeamName,
  when,
  type Scored,
} from "./shared";
import type { useSales } from "./shared";
import { FavoriteStar } from "./FavoriteStar";
import { PersonalCoupons } from "./PersonalCoupons";
import { isPersonalFor, usableBy } from "@/lib/sales/personal-coupons";

type SalesCtx = ReturnType<typeof useSales>;

export function LeadDrawer({
  item,
  ctx,
  role,
  queue,
  taskId,
  onClose,
  onNext,
}: {
  item: Scored | null;
  ctx: SalesCtx;
  role: SalesRole | null;
  queue?: QueueKey | null;
  taskId?: string | null;
  onClose: () => void;
  onNext?: () => void;
}) {
  return (
    <Sheet open={!!item} onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="w-full overflow-y-auto p-0 sm:max-w-2xl">
        {item && (
          <LeadPanel
            key={item.lead.id}
            item={item}
            ctx={ctx}
            role={role}
            queue={queue ?? item.queue}
            taskId={taskId ?? item.lead.tasks.next?.id ?? null}
            onDone={onNext}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

export function LeadPanel({
  item,
  ctx,
  role,
  queue,
  taskId,
  onDone,
  embedded = false,
}: {
  item: Scored;
  ctx: SalesCtx;
  role: SalesRole | null;
  queue: QueueKey | null;
  taskId: string | null;
  onDone?: (() => void) | undefined;
  embedded?: boolean;
}) {
  const { lead, p } = item;
  const me = useMe(ctx.team.data);
  const plans = useMemo(() => ctx.plans.data ?? [], [ctx.plans.data]);
  const vars = useMemo(
    () =>
      templateVars(lead, { caller: me.name, plans, rewardMonths: ctx.cfg.referral.rewardMonths }),
    [lead, me.name, plans, ctx.cfg.referral.rewardMonths],
  );
  const scriptKey = scriptFor(lead, p, queue);
  const t = trialState(lead);
  const firstTemplate = ctx.library.templates.find(
    (x) =>
      x.key ===
      (t?.active && t.daysLeft <= 2
        ? "expiry_48h"
        : lead.contact.unanswered_streak >= 2
          ? "missed_you"
          : "welcome"),
  );
  const opener = firstTemplate
    ? fillTemplate(firstTemplate.body.text, vars)
    : `Hi ${vars["first_name"]}, ${me.name} from Elixir here.`;
  const Header = embedded ? "div" : SheetHeader;
  const Title = embedded ? "h2" : SheetTitle;
  const Desc = embedded ? "p" : SheetDescription;
  return (
    <div className={cn(!embedded && "p-5")}>
      <Header className="space-y-1 text-left">
        <div className="flex flex-wrap items-center gap-2">
          <Title className="text-xl font-semibold">{lead.full_name || lead.email}</Title>
          <FavoriteStar studentId={lead.id} />
          <TierBadge p={p} long />
          {p.flags.activationRisk && (
            <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
              Activation risk
            </span>
          )}
          {lead.lead?.is_internal && (
            <span className="rounded-full bg-slate-700 px-2 py-0.5 text-[10px] font-bold text-white">
              Internal
            </span>
          )}
        </div>
        <Desc className="text-sm text-muted-foreground">
          {yearShort(lead.study_year)} · {lead.college ?? "College unknown"}
          {lead.college_state ? `, ${lead.college_state}` : ""} · {lead.phone ?? "No phone"} ·
          Owner: {useTeamName(ctx.team.data)(lead.lead?.owner_id)}
        </Desc>
      </Header>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <ContactButtons lead={lead} text={opener} />
        {queue && (
          <span className="rounded bg-muted px-2 py-1 text-xs">
            Queue: {QUEUES.find((q) => q.key === queue)?.label}
          </span>
        )}
        {lead.tasks.next && (
          <span className="rounded bg-muted px-2 py-1 text-xs">
            Next: {lead.tasks.next.title} · {when(lead.tasks.next.due_at)}
          </span>
        )}
      </div>
      <Tabs defaultValue={canWrite(role) ? "log" : "360"} className="mt-4">
        <TabsList className="flex w-full flex-wrap justify-start">
          {canWrite(role) && <TabsTrigger value="log">Log call</TabsTrigger>}
          <TabsTrigger value="script">Script</TabsTrigger>
          <TabsTrigger value="360">Student 360</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          {canWrite(role) && <TabsTrigger value="details">Details</TabsTrigger>}
          {role === "admin" && <TabsTrigger value="coupon">Coupon</TabsTrigger>}
        </TabsList>
        {canWrite(role) && (
          <TabsContent value="log">
            <LogCall
              item={item}
              ctx={ctx}
              queue={queue}
              taskId={taskId}
              scriptKey={scriptKey}
              vars={vars}
              onDone={onDone}
            />
          </TabsContent>
        )}
        <TabsContent value="script">
          <ScriptPanel item={item} ctx={ctx} scriptKey={scriptKey} vars={vars} role={role} />
        </TabsContent>
        <TabsContent value="360">
          <Student360 item={item} ctx={ctx} />
        </TabsContent>
        <TabsContent value="history">
          <History item={item} ctx={ctx} role={role} />
        </TabsContent>
        {canWrite(role) && (
          <TabsContent value="details">
            <Details item={item} ctx={ctx} role={role} />
          </TabsContent>
        )}
        {role === "admin" && (
          <TabsContent value="coupon" className="space-y-4">
            <PersonalCoupons item={item} ctx={ctx} />
            <PaymentLinkBuilder item={item} ctx={ctx} vars={vars} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  );
}

function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly T[];
  value: T[];
  onChange: (v: T[]) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            type="button"
            key={o}
            onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
            className={cn(
              "rounded-full border px-2.5 py-1 text-xs",
              on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

function LogCall({
  item,
  ctx,
  queue,
  taskId,
  scriptKey,
  vars,
  onDone,
}: {
  item: Scored;
  ctx: SalesCtx;
  queue: QueueKey | null;
  taskId: string | null;
  scriptKey: string;
  vars: Record<string, string>;
  onDone?: (() => void) | undefined;
}) {
  const { lead } = item;
  const action = useSalesAction();
  const [disp, setDisp] = useState<Disposition | null>(null);
  const [intent, setIntent] = useState<number | null>(null);
  const [objections, setObjections] = useState<string[]>([]);
  const [feedback, setFeedback] = useState<string[]>([]);
  const [notes, setNotes] = useState("");
  const [duration, setDuration] = useState("");
  const defaultCb = new Date(Date.now() + 24 * 3600_000);
  defaultCb.setMinutes(0, 0, 0);
  const [callback, setCallback] = useState(toLocalInput(defaultCb.toISOString()));
  const [purpose, setPurpose] = useState<string>("Update");
  const [cbChannel, setCbChannel] = useState<"call" | "whatsapp">("call");
  const [lost, setLost] = useState<string>("");
  const [competitor, setCompetitor] = useState("");
  const [tolerance, setTolerance] = useState("");
  const [decision, setDecision] = useState(lead.lead?.decision_maker ?? "");
  const [saved, setSaved] = useState<string | null>(null);
  const script = ctx.library.scripts.find((s) => s.key === scriptKey);
  const plan = disp
    ? planOutcome({
        disposition: disp,
        lead,
        cfg: ctx.cfg,
        callbackAt: callback ? fromLocalInput(callback) : null,
        callbackPurpose: purpose,
        callbackChannel: cbChannel,
        lostReason: lost || null,
      })
    : null;
  const wantsCallback =
    disp === "spoke_needs_time" ||
    disp === "spoke_wrong_time" ||
    disp === "parent_answered" ||
    disp === "spoke_interested";
  const missing =
    plan?.needs.callback && !callback
      ? "Pick a callback time"
      : plan?.needs.lostReason && !lost
        ? "Choose a lost reason"
        : null;

  async function save() {
    if (!disp || !plan) return;
    const id = await action.run(
      () =>
        logInteraction({
          user_id: lead.id,
          channel: "call",
          disposition: disp,
          intent,
          objections,
          feedback_tags: feedback,
          notes,
          duration_seconds: duration ? Number(duration) * 60 : null,
          script_key: script?.key ?? null,
          script_version: script?.version ?? 0,
          queue,
          task_id: taskId,
          tasks: plan.tasks,
          next_action: plan.tasks[0]?.title ?? null,
          next_action_at: plan.tasks[0]?.due_at ?? null,
          lead_patch: {
            ...plan.lead_patch,
            ...(competitor ? { competitor } : {}),
            ...(tolerance ? { price_tolerance_paise: Math.round(Number(tolerance) * 100) } : {}),
            ...(decision ? { decision_maker: decision } : {}),
          },
        }),
      `Logged: ${dispositionLabel(disp)}`,
    );
    if (id) setSaved(plan.summary);
  }

  if (saved) {
    const cb = plan?.tasks.find((x) => x.kind === "callback" || x.kind === "update");
    return (
      <div className="space-y-3 py-3">
        <p className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
          <Check className="h-4 w-4" />
          {saved}
        </p>
        {plan?.suggest === "payment_link" && (
          <PaymentLinkBuilder item={item} ctx={ctx} vars={vars} />
        )}
        {plan?.suggest === "missed_you" && (
          <TemplateSend item={item} ctx={ctx} vars={vars} templateKey="missed_you" />
        )}
        {cb && (
          <a
            className="inline-flex items-center gap-1.5 text-sm text-primary underline"
            target="_blank"
            rel="noreferrer"
            href={googleCalendarLink(
              `${cb.title}: ${lead.full_name ?? ""}`,
              cb.due_at,
              `${lead.phone ?? ""}\n${notes}`,
            )}
          >
            <CalendarPlus className="h-4 w-4" />
            Add callback to Google Calendar
          </a>
        )}
        <div className="flex gap-2">
          {onDone && <Button onClick={onDone}>Next lead</Button>}
          <Button
            variant="outline"
            onClick={() => {
              setSaved(null);
              setDisp(null);
              setNotes("");
              setObjections([]);
            }}
          >
            Log another
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 py-3">
      <div>
        <Label className="text-xs">Outcome</Label>
        <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
          {DISPOSITIONS.map((d) => (
            <button
              type="button"
              key={d.key}
              onClick={() => setDisp(d.key)}
              title={d.hint}
              className={cn(
                "rounded-lg border px-2 py-2 text-left text-xs font-medium",
                disp === d.key
                  ? "border-primary bg-primary text-primary-foreground"
                  : d.connected
                    ? "hover:bg-emerald-50"
                    : "hover:bg-muted",
              )}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>
      {disp && (
        <>
          {DISPOSITIONS.find((d) => d.key === disp)?.connected && (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <Label className="text-xs">Intent</Label>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    type="button"
                    key={n}
                    onClick={() => setIntent(n)}
                    className={cn(
                      "h-8 w-8 rounded-full border text-sm",
                      intent === n ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                  >
                    {n}
                  </button>
                ))}
                <Label className="ml-3 text-xs">Decides</Label>
                <Select
                  label="Decision maker"
                  value={decision}
                  onChange={setDecision}
                  className="h-8"
                >
                  <option value="">—</option>
                  <option value="self">Student</option>
                  <option value="parents">Parents</option>
                  <option value="shared">Shared</option>
                </Select>
                <Label className="ml-3 text-xs">Minutes</Label>
                <Input
                  value={duration}
                  onChange={(e) => setDuration(e.target.value.replace(/\D/g, ""))}
                  className="h-8 w-16"
                  inputMode="numeric"
                />
              </div>
              <div>
                <Label className="text-xs">Objections heard</Label>
                <div className="mt-1.5">
                  <Chips options={OBJECTION_TAGS} value={objections} onChange={setObjections} />
                </div>
              </div>
              <div>
                <Label className="text-xs">Product feedback</Label>
                <div className="mt-1.5">
                  <Chips options={FEEDBACK_TAGS} value={feedback} onChange={setFeedback} />
                </div>
              </div>
            </>
          )}
          {(wantsCallback || plan?.needs.callback) && (
            <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-3">
              <div className="sm:col-span-3 text-xs font-semibold">
                Callback {plan?.needs.callback ? "(required)" : "(optional)"}
              </div>
              <Input
                type="datetime-local"
                value={callback}
                onChange={(e) => setCallback(e.target.value)}
              />
              <Select label="Purpose" value={purpose} onChange={setPurpose}>
                {CALLBACK_PURPOSES.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
              <Select
                label="Channel"
                value={cbChannel}
                onChange={(v) => setCbChannel(v as "call" | "whatsapp")}
              >
                <option value="call">Call</option>
                <option value="whatsapp">WhatsApp</option>
              </Select>
            </div>
          )}
          {(plan?.needs.lostReason ||
            objections.includes("Price") ||
            objections.includes("Competitor")) && (
            <div className="grid gap-2 rounded-lg border p-3 sm:grid-cols-3">
              {plan?.needs.lostReason && (
                <Select label="Lost reason" value={lost} onChange={setLost}>
                  <option value="">Lost reason…</option>
                  {LOST_REASONS.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </Select>
              )}
              <Select label="Competitor" value={competitor} onChange={setCompetitor}>
                <option value="">Competitor (if any)</option>
                {COMPETITORS.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
              <Input
                placeholder="Price they'd pay (₹)"
                value={tolerance}
                onChange={(e) => setTolerance(e.target.value.replace(/\D/g, ""))}
                inputMode="numeric"
              />
            </div>
          )}
          <Textarea
            placeholder="Notes: what they said, in their words"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
          />
          {plan && (
            <div className="rounded-lg bg-muted/50 p-3 text-xs">
              <p className="font-semibold">What happens next</p>
              <p className="mt-0.5">{plan.summary}</p>
              {plan.tasks.map((x, i) => (
                <p key={i} className="mt-0.5 text-muted-foreground">
                  • {x.title} · {x.channel} · {when(x.due_at)}
                </p>
              ))}
            </div>
          )}
          {missing && <p className="text-xs text-destructive">{missing}</p>}
          <Button disabled={action.busy || !!missing} onClick={() => void save()}>
            Save outcome
          </Button>
        </>
      )}
    </div>
  );
}

export function PaymentLinkBuilder({
  item,
  ctx,
  vars,
}: {
  item: Scored;
  ctx: SalesCtx;
  vars: Record<string, string>;
}) {
  const { lead } = item;
  const action = useSalesAction();
  const offers = useQuery({ queryKey: salesKeys.offers, queryFn: fetchOffers, staleTime: 60_000 });
  const reco = recommendedPlan(lead.study_year);
  const [plan, setPlan] = useState(lead.journey.last_plan ?? reco?.plan ?? "panacea");
  const [months, setMonths] = useState(String(lead.journey.last_months ?? 12));
  const [coupon, setCoupon] = useState("");
  const link = paymentLink(plan, Number(months), coupon || null);
  const plans = (ctx.plans.data ?? []).filter((x) => x.enabled);
  const tpl = ctx.library.templates.find((x) => x.key === "payment_help");
  const text = tpl
    ? fillTemplate(tpl.body.text, {
        ...vars,
        ...templateVars(lead, {
          caller: vars["caller"] ?? "",
          plans: ctx.plans.data ?? [],
          plan,
          months: Number(months),
          coupon: coupon || null,
        }),
      })
    : link;
  const wa = whatsappLink(lead, text.includes(link) ? text : `${text}\n${link}`);
  const log = () =>
    void action.run(
      () =>
        logInteraction({
          user_id: lead.id,
          channel: "payment_link",
          notes: link,
          meta: { plan, months: Number(months), coupon: coupon || null },
          lead_patch: { board_bucket: "offer_sent" },
        }),
      "Payment link logged",
    );
  return (
    <div className="space-y-2 rounded-lg border p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold">
        <Link2 className="h-4 w-4" />
        Payment link
      </p>
      <div className="grid gap-2 sm:grid-cols-3">
        <Select label="Plan" value={plan} onChange={setPlan}>
          {plans.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </Select>
        <Select label="Duration" value={months} onChange={setMonths}>
          <option value="12">1 year</option>
          <option value="24">2 years</option>
          <option value="36">3 years</option>
        </Select>
        <Select label="Offer" value={coupon} onChange={setCoupon}>
          <option value="">No offer</option>
          {(offers.data ?? [])
            .filter(
              (o) =>
                o.enabled &&
                usableBy(o, lead.id) &&
                (!o.ends_at || Date.parse(o.ends_at) > Date.now()) &&
                !(o.one_per_student && isPersonalFor(o, lead.id) && (o.purchases ?? 0) > 0),
            )
            .map((o) => (
              <option key={o.id} value={o.code}>
                {isPersonalFor(o, lead.id) ? "★ Personal · " : ""}
                {o.code} · {o.name}
              </option>
            ))}
        </Select>
      </div>
      <p className="break-all rounded bg-muted px-2 py-1 font-mono text-[11px]">{link}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            void navigator.clipboard.writeText(link);
            toast.success("Link copied");
            log();
          }}
        >
          <Copy className="mr-1 h-3.5 w-3.5" />
          Copy
        </Button>
        {wa && (
          <a
            href={wa}
            target="_blank"
            rel="noreferrer"
            onClick={log}
            className="inline-flex items-center rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
          >
            Send on WhatsApp
          </a>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Payment is only marked paid when the gateway verifies it.
      </p>
    </div>
  );
}

function TemplateSend({
  item,
  ctx,
  vars,
  templateKey,
}: {
  item: Scored;
  ctx: SalesCtx;
  vars: Record<string, string>;
  templateKey: string;
}) {
  const tpl = ctx.library.templates.find((x) => x.key === templateKey);
  const action = useSalesAction();
  if (!tpl) return null;
  const text = fillTemplate(tpl.body.text, vars);
  const href =
    tpl.channel === "email"
      ? mailLink(item.lead, fillTemplate(tpl.body.subject ?? tpl.title, vars), text)
      : tpl.channel === "sms"
        ? smsLink(item.lead, text)
        : whatsappLink(item.lead, text);
  const log = () =>
    void action.run(() =>
      logInteraction({
        user_id: item.lead.id,
        channel: tpl.channel,
        notes: text,
        meta: { template: tpl.key, version: tpl.version },
      }),
    );
  const Icon = tpl.channel === "email" ? Mail : MessageSquare;
  return (
    <div className="rounded-lg border p-3 text-sm">
      <div className="flex items-center justify-between gap-2">
        <p className="font-semibold">
          {tpl.title}{" "}
          <span className="text-xs font-normal text-muted-foreground">· {tpl.body.when}</span>
        </p>
        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              void navigator.clipboard.writeText(text);
              toast.success("Copied");
            }}
          >
            <Copy className="h-3.5 w-3.5" />
          </Button>
          {href && !item.lead.lead?.do_not_contact && (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              onClick={log}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white"
            >
              <Icon className="h-3.5 w-3.5" />
              Send
            </a>
          )}
        </div>
      </div>
      <p className="mt-1 whitespace-pre-wrap text-muted-foreground">{text}</p>
    </div>
  );
}

function ScriptPanel({
  item,
  ctx,
  scriptKey,
  vars,
  role,
}: {
  item: Scored;
  ctx: SalesCtx;
  scriptKey: string;
  vars: Record<string, string>;
  role: SalesRole | null;
}) {
  const [key, setKey] = useState(scriptKey);
  const script = ctx.library.scripts.find((s) => s.key === key) ?? ctx.library.scripts[0];
  const [obj, setObj] = useState<string | null>(null);
  return (
    <div className="space-y-4 py-3">
      <div className="flex items-center gap-2">
        <Select label="Script" value={script?.key ?? ""} onChange={setKey} className="flex-1">
          {ctx.library.scripts.map((s) => (
            <option key={s.key} value={s.key}>
              {s.title}
              {s.key === scriptKey ? " (suggested)" : ""}
            </option>
          ))}
        </Select>
        {script && <span className="text-xs text-muted-foreground">v{script.version}</span>}
      </div>
      {script && (
        <div className="space-y-3">
          {script.body.goal && (
            <p className="rounded bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
              Goal: {script.body.goal}
            </p>
          )}
          {script.body.sections.map((s) => (
            <div key={s.title}>
              <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                {s.title}
              </p>
              {s.lines.map((l, i) => (
                <p key={i} className="mt-1 text-sm leading-relaxed">
                  {fillTemplate(l, vars)}
                </p>
              ))}
            </div>
          ))}
        </div>
      )}
      <Section title="Objections">
        <div className="flex flex-wrap gap-1.5">
          {ctx.library.objections.map((o) => (
            <button
              type="button"
              key={o.key}
              onClick={() => setObj(obj === o.key ? null : o.key)}
              className={cn(
                "rounded-full border px-2.5 py-1 text-xs",
                obj === o.key ? "bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {o.title}
            </button>
          ))}
        </div>
        {obj &&
          (() => {
            const o = ctx.library.objections.find((x) => x.key === obj)!;
            return (
              <div className="mt-3 space-y-1.5 text-sm">
                <p>
                  <span className="font-semibold">Clarify: </span>
                  {fillTemplate(o.body.clarify, vars)}
                </p>
                <p>
                  <span className="font-semibold">Say: </span>
                  {fillTemplate(o.body.response, vars)}
                </p>
                <p>
                  <span className="font-semibold">Next: </span>
                  {fillTemplate(o.body.next, vars)}
                </p>
              </div>
            );
          })()}
      </Section>
      {canWrite(role) && <PaymentLinkBuilder item={item} ctx={ctx} vars={vars} />}
      <Section title="Message templates">
        <div className="space-y-2">
          {ctx.library.templates.map((tpl) => (
            <TemplateSend key={tpl.key} item={item} ctx={ctx} vars={vars} templateKey={tpl.key} />
          ))}
        </div>
      </Section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-lg border p-2">
      <p className="text-[11px] text-muted-foreground">{label}</p>
      <p className="text-sm font-semibold">{value}</p>
    </div>
  );
}

function Student360({ item, ctx }: { item: Scored; ctx: SalesCtx }) {
  const { lead, p } = item;
  const detail = useQuery({
    queryKey: salesKeys.detail(lead.id),
    queryFn: () => fetchLeadDetail(lead.id),
  });
  const t = trialState(lead);
  const reco = recommendedPlan(lead.study_year);
  const daily = detail.data?.daily ?? [];
  const max = Math.max(1, ...daily.map((d) => d.n));
  return (
    <div className="space-y-4 py-3">
      <WhyPanel p={p} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat
          label="Trial"
          value={
            t
              ? t.active
                ? `Day ${t.day} of ${t.length} · ${Math.max(0, t.daysLeft)}d left`
                : "Ended"
              : lead.trial_request
                ? `Request ${lead.trial_request.status}`
                : "None"
          }
        />
        <Stat
          label="Questions"
          value={`${t ? lead.usage.in_trial : lead.usage.total}${t ? " in trial" : ""}`}
        />
        <Stat label="Accuracy" value={accuracy(lead) != null ? `${accuracy(lead)}%` : "—"} />
        <Stat label="Activation" value={activationStatus(lead)} />
        <Stat label="Active days (14d)" value={lead.usage.days14} />
        <Stat label="Last seen" value={ago(lead.usage.last_seen_at)} />
        <Stat
          label="Plan views"
          value={`${lead.journey.plan_views} on ${lead.journey.plan_days} days`}
        />
        <Stat
          label="Payment attempts"
          value={`${lead.payments.attempts}${lead.payments.last_status ? ` · ${lead.payments.last_status}` : ""}`}
        />
        <Stat
          label="Best / weak"
          value={`${lead.usage.best_subject ?? "—"} / ${lead.usage.weak_subject ?? "—"}`}
        />
        <Stat
          label="Recommended"
          value={
            reco
              ? `${planName(reco.plan)}${reco.alt ? ` or ${planName(reco.alt)}` : ""}`
              : "Ask year"
          }
        />
        <Stat label="Classmates paying" value={lead.college_paying} />
        <Stat label="Calls" value={`${lead.contact.calls} (${lead.contact.connected} connected)`} />
      </div>
      {daily.length > 0 && (
        <div>
          <p className="mb-1 text-xs font-semibold">Questions per day (last 30 days)</p>
          <div className="flex h-16 items-end gap-0.5">
            {daily.map((d) => (
              <div
                key={d.day}
                title={`${d.day}: ${d.n}`}
                className="flex-1 rounded-t bg-primary/70"
                style={{ height: `${(d.n / max) * 100}%` }}
              />
            ))}
          </div>
        </div>
      )}
      <Section title="Purchase journey">
        {detail.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (detail.data?.journey ?? []).length === 0 ? (
          <p className="text-sm text-muted-foreground">No plan or checkout activity yet.</p>
        ) : (
          <ol className="max-h-56 space-y-1 overflow-y-auto text-xs">
            {detail.data!.journey.map((j) => (
              <li key={j.id} className="flex justify-between border-b py-1">
                <span>
                  {j.stage.replace(/_/g, " ")}
                  {j.plan_id ? ` · ${planName(j.plan_id)}${j.months ? ` ${j.months}m` : ""}` : ""}
                  {j.platform ? ` · ${j.platform}` : ""}
                </span>
                <span className="text-muted-foreground">{when(j.created_at)}</span>
              </li>
            ))}
          </ol>
        )}
      </Section>
      <Section title="Payments and subscriptions">
        <ul className="space-y-1 text-xs">
          {(detail.data?.payments ?? []).map((pm, i) => (
            <li key={i} className="flex justify-between border-b py-1">
              <span>
                {planName(String(pm["plan_id"] ?? ""))} · {String(pm["months"] ?? "")}m ·{" "}
                {rupee(Number(pm["total_paise"] ?? 0))} · {String(pm["status"] ?? "")}
                {pm["coupon_code"] ? ` · ${String(pm["coupon_code"])}` : ""}
              </span>
              <span className="text-muted-foreground">{when(String(pm["created_at"] ?? ""))}</span>
            </li>
          ))}
          {(detail.data?.subscriptions ?? []).map((s, i) => (
            <li key={`s${i}`} className="flex justify-between border-b py-1">
              <span>
                {s["is_trial"] ? "Trial" : "Subscription"} · {planName(String(s["plan_id"] ?? ""))}
                {s["revoked"] ? " · revoked" : ""}
              </span>
              <span className="text-muted-foreground">
                {when(String(s["starts_at"] ?? ""))} → {when(String(s["ends_at"] ?? ""))}
              </span>
            </li>
          ))}
          {!detail.isPending &&
            !(detail.data?.payments ?? []).length &&
            !(detail.data?.subscriptions ?? []).length && (
              <li className="text-muted-foreground">None yet.</li>
            )}
        </ul>
      </Section>
      {detail.data?.utm && (
        <p className="text-xs text-muted-foreground">
          Came from:{" "}
          {Object.entries(detail.data.utm)
            .map(([k, v]) => `${k}=${v}`)
            .join(" · ")}
        </p>
      )}
      {(detail.data?.duplicates_of ?? []).length > 0 && (
        <p className="rounded bg-amber-50 p-2 text-xs text-amber-900">
          Possible duplicate: another account uses the same phone number. Merge it in Details.
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">
        Exam: {lead.lead?.exam_target ?? lead.target_exam ?? "—"}
        {lead.lead?.exam_date
          ? ` on ${new Date(lead.lead.exam_date).toLocaleDateString("en-IN")}`
          : ""}{" "}
        · Joined {new Date(lead.created_at).toLocaleDateString("en-IN")} · Source{" "}
        {lead.lead?.source ?? "unknown"}
        {ctx.cfg ? "" : ""}
      </p>
    </div>
  );
}

function TaskRow({ task, role, name }: { task: Task; role: SalesRole | null; name: string }) {
  const action = useSalesAction();
  const [due, setDue] = useState(toLocalInput(task.due_at));
  const overdue = Date.parse(task.due_at) < Date.now();
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 border-b py-2 text-sm">
      <div>
        <p className="font-medium">
          {task.title}
          {task.purpose ? ` · ${task.purpose}` : ""}
        </p>
        <p className={cn("text-xs", overdue ? "text-rose-700" : "text-muted-foreground")}>
          {task.channel} · {when(task.due_at)} · {name} ·{" "}
          {task.source === "rule" ? "auto" : "manual"}
        </p>
      </div>
      {canWrite(role) && (
        <div className="flex items-center gap-1.5">
          <Input
            type="datetime-local"
            value={due}
            onChange={(e) => setDue(e.target.value)}
            className="h-8 w-48 text-xs"
          />
          <Button
            size="sm"
            variant="outline"
            disabled={action.busy}
            onClick={() =>
              void action.run(
                () => saveTask({ id: task.id, due_at: fromLocalInput(due) }),
                "Rescheduled",
              )
            }
          >
            <Clock className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={action.busy}
            onClick={() => void action.run(() => saveTask({ id: task.id, status: "done" }), "Done")}
          >
            <Check className="h-3.5 w-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            disabled={action.busy}
            onClick={() =>
              void action.run(() => saveTask({ id: task.id, status: "cancelled" }), "Cancelled")
            }
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </li>
  );
}

function History({ item, ctx, role }: { item: Scored; ctx: SalesCtx; role: SalesRole | null }) {
  const detail = useQuery({
    queryKey: salesKeys.detail(item.lead.id),
    queryFn: () => fetchLeadDetail(item.lead.id),
  });
  const name = useTeamName(ctx.team.data);
  const action = useSalesAction();
  const [note, setNote] = useState("");
  const open = (detail.data?.tasks ?? []).filter((t) => t.status === "open");
  return (
    <div className="space-y-4 py-3">
      <Section title={`Open tasks (${open.length})`}>
        {open.length ? (
          <ul>
            {open.map((t) => (
              <TaskRow key={t.id} task={t} role={role} name={name(t.owner_id)} />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nothing scheduled.</p>
        )}
        {canWrite(role) && <NewTask userId={item.lead.id} />}
      </Section>
      {canWrite(role) && (
        <div className="flex gap-2">
          <Input placeholder="Add a note" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button
            disabled={!note.trim() || action.busy}
            onClick={() =>
              void action
                .run(
                  () => logInteraction({ user_id: item.lead.id, channel: "note", notes: note }),
                  "Note added",
                )
                .then(() => setNote(""))
            }
          >
            Add
          </Button>
        </div>
      )}
      <Section title="Timeline">
        {detail.isPending ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <ol className="space-y-2">
            {(detail.data?.interactions ?? []).map((i) => (
              <li key={i.id} className="border-l-2 border-primary/30 pl-3 text-sm">
                <p className="font-medium">
                  {i.channel === "call"
                    ? `Call · ${dispositionLabel(i.disposition)}`
                    : i.channel === "stage"
                      ? `Moved to ${String(i.meta["to"] ?? "")}`
                      : i.channel === "extension"
                        ? `Trial extended ${String(i.meta["days"] ?? "")} days`
                        : i.channel.replace(/_/g, " ")}
                  {i.intent ? ` · intent ${i.intent}` : ""}
                </p>
                {i.notes && <p className="whitespace-pre-wrap text-muted-foreground">{i.notes}</p>}
                {i.objections.length > 0 && (
                  <p className="text-xs text-amber-800">Objections: {i.objections.join(", ")}</p>
                )}
                <p className="text-[11px] text-muted-foreground">
                  {when(i.created_at)} · {i.actor_id ? name(i.actor_id) : "System"}
                  {i.script_key ? ` · ${i.script_key} v${i.script_version ?? 0}` : ""}
                </p>
              </li>
            ))}
            {!(detail.data?.interactions ?? []).length && (
              <li className="text-sm text-muted-foreground">No contact yet.</li>
            )}
          </ol>
        )}
      </Section>
    </div>
  );
}

function NewTask({ userId }: { userId: string }) {
  const action = useSalesAction();
  const d = new Date(Date.now() + 3 * 3600_000);
  d.setMinutes(0, 0, 0);
  const [due, setDue] = useState(toLocalInput(d.toISOString()));
  const [purpose, setPurpose] = useState<string>("Update");
  const [channel, setChannel] = useState("call");
  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Input
        type="datetime-local"
        value={due}
        onChange={(e) => setDue(e.target.value)}
        className="h-9 w-52"
      />
      <Select label="Purpose" value={purpose} onChange={setPurpose}>
        {CALLBACK_PURPOSES.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </Select>
      <Select label="Channel" value={channel} onChange={setChannel}>
        <option value="call">Call</option>
        <option value="whatsapp">WhatsApp</option>
      </Select>
      <Button
        size="sm"
        disabled={action.busy}
        onClick={() =>
          void action.run(
            () =>
              saveTask({
                user_id: userId,
                kind: purpose === "Update" ? "update" : "callback",
                title: purpose === "Update" ? "Update call" : "Call back",
                purpose,
                channel,
                due_at: fromLocalInput(due),
              }),
            "Callback scheduled",
          )
        }
      >
        Schedule
      </Button>
    </div>
  );
}

function Details({ item, ctx, role }: { item: Scored; ctx: SalesCtx; role: SalesRole | null }) {
  const { lead } = item;
  const l = lead.lead;
  const action = useSalesAction();
  const [f, setF] = useState({
    whatsapp: l?.whatsapp ?? "",
    preferred_call_time: l?.preferred_call_time ?? "",
    exam_target: l?.exam_target ?? lead.target_exam ?? "",
    exam_date: l?.exam_date ?? "",
    language: l?.language ?? "",
    source: l?.source ?? "",
    tags: (l?.tags ?? []).join(", "),
    notes: l?.notes ?? "",
  });
  const t = trialState(lead);
  const [ext, setExt] = useState({
    days: String(ctx.cfg.trial.extensionMinDays),
    reason: "",
    target: "15",
  });
  const snoozeDefault = new Date(Date.now() + 7 * 86400_000);
  snoozeDefault.setHours(10, 0, 0, 0);
  const [snooze, setSnooze] = useState(toLocalInput(snoozeDefault.toISOString()));
  const [snoozeReason, setSnoozeReason] = useState("");
  const [merge, setMerge] = useState("");
  const toggle = (k: string, v: boolean, msg: string) =>
    void action.run(() => updateLead(lead.id, { [k]: v }), msg);
  const field = (k: keyof typeof f, label: string, type = "text") => (
    <div>
      <Label className="text-xs">{label}</Label>
      <Input type={type} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
    </div>
  );
  return (
    <div className="space-y-5 py-3">
      <div className="grid gap-3 sm:grid-cols-2">
        {field("whatsapp", "WhatsApp number (if different)")}
        {field("preferred_call_time", "Best time to call")}
        {field("exam_target", "Exam target")}
        {field("exam_date", "Exam date", "date")}
        {field("language", "Language")}
        {field("source", "Source")}
        {field("tags", "Tags (comma separated)")}
        <div className="sm:col-span-2">
          <Label className="text-xs">Notes</Label>
          <Textarea
            value={f.notes}
            onChange={(e) => setF({ ...f, notes: e.target.value })}
            rows={2}
          />
        </div>
        <Button
          className="sm:col-span-2"
          disabled={action.busy}
          onClick={() =>
            void action.run(
              () =>
                updateLead(lead.id, {
                  ...f,
                  tags: f.tags
                    .split(",")
                    .map((x) => x.trim())
                    .filter(Boolean),
                }),
              "Saved",
            )
          }
        >
          Save details
        </Button>
      </div>
      <Section title="Consent and data hygiene">
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <label className="flex items-center justify-between gap-2">
            Calls allowed{" "}
            <Switch
              checked={l?.consent_call ?? false}
              onCheckedChange={(v) =>
                void action.run(
                  () =>
                    updateLead(lead.id, { consent_call: v, consent_source: "Recorded on call" }),
                  "Consent updated",
                )
              }
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            WhatsApp allowed{" "}
            <Switch
              checked={l?.consent_whatsapp ?? false}
              onCheckedChange={(v) =>
                void action.run(
                  () =>
                    updateLead(lead.id, {
                      consent_whatsapp: v,
                      consent_source: "Recorded on call",
                    }),
                  "Consent updated",
                )
              }
            />
          </label>
          <label className="flex items-center justify-between gap-2 text-rose-800">
            Do not contact{" "}
            <Switch
              checked={l?.do_not_contact ?? false}
              onCheckedChange={(v) =>
                toggle("do_not_contact", v, v ? "Stopped all contact" : "Contact allowed")
              }
            />
          </label>
          <label className="flex items-center justify-between gap-2">
            Phone is wrong{" "}
            <Switch
              checked={l?.phone_invalid ?? false}
              onCheckedChange={(v) => toggle("phone_invalid", v, "Updated")}
            />
          </label>
          {role === "admin" && (
            <label className="flex items-center justify-between gap-2">
              Internal / test account{" "}
              <Switch
                checked={l?.is_internal ?? false}
                onCheckedChange={(v) =>
                  toggle("is_internal", v, v ? "Excluded from sales and reports" : "Included again")
                }
              />
            </label>
          )}
        </div>
        {role === "admin" && (
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <Select
              label="Owner"
              value={l?.owner_id ?? ""}
              onChange={(v) =>
                void action.run(() => assignLeads([lead.id], v || null), "Owner changed")
              }
            >
              <option value="">Unassigned</option>
              {(ctx.team.data ?? [])
                .filter((m) => m.active)
                .map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.name} · {m.role}
                  </option>
                ))}
            </Select>
            <div className="flex gap-2">
              <Input
                placeholder="Merge into student ID"
                value={merge}
                onChange={(e) => setMerge(e.target.value.trim())}
              />
              <Button
                variant="outline"
                disabled={!/^[0-9a-f-]{36}$/i.test(merge) || action.busy}
                onClick={() =>
                  void action.run(
                    () => updateLead(lead.id, { merged_into: merge }),
                    "Marked as duplicate",
                  )
                }
              >
                Merge
              </Button>
            </div>
          </div>
        )}
      </Section>
      <Section title="Snooze">
        {l?.snoozed_until && Date.parse(l.snoozed_until) > Date.now() ? (
          <div className="flex items-center justify-between text-sm">
            <span>
              Snoozed until {when(l.snoozed_until)}
              {l.snooze_reason ? ` · ${l.snooze_reason}` : ""}
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={() =>
                void action.run(
                  () => updateLead(lead.id, { snoozed_until: "", snooze_reason: "" }),
                  "Back in the queues",
                )
              }
            >
              Wake now
            </Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Input
              type="datetime-local"
              value={snooze}
              onChange={(e) => setSnooze(e.target.value)}
              className="w-52"
            />
            <Input
              placeholder="Why (e.g. exams till 20 Dec)"
              value={snoozeReason}
              onChange={(e) => setSnoozeReason(e.target.value)}
              className="flex-1"
            />
            <Button
              variant="outline"
              disabled={action.busy}
              onClick={() =>
                void action.run(
                  () =>
                    updateLead(lead.id, {
                      snoozed_until: fromLocalInput(snooze),
                      snooze_reason: snoozeReason,
                    }),
                  "Snoozed",
                )
              }
            >
              Snooze
            </Button>
          </div>
        )}
      </Section>
      {t && (
        <Section title="Trial extension (one per student)">
          {(l?.extensions_used ?? 0) >= ctx.cfg.trial.maxExtensions ? (
            <p className="text-sm text-muted-foreground">Extension already used.</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-4">
              <Select label="Days" value={ext.days} onChange={(v) => setExt({ ...ext, days: v })}>
                {Array.from(
                  { length: ctx.cfg.trial.extensionMaxDays - ctx.cfg.trial.extensionMinDays + 1 },
                  (_, i) => ctx.cfg.trial.extensionMinDays + i,
                ).map((d) => (
                  <option key={d} value={d}>
                    {d} days
                  </option>
                ))}
              </Select>
              <Input
                placeholder="Daily questions agreed"
                value={ext.target}
                onChange={(e) => setExt({ ...ext, target: e.target.value.replace(/\D/g, "") })}
              />
              <Input
                className="sm:col-span-2"
                placeholder="Why they need it"
                value={ext.reason}
                onChange={(e) => setExt({ ...ext, reason: e.target.value })}
              />
              <Button
                className="sm:col-span-4"
                disabled={action.busy || !ext.reason.trim() || !Number(ext.target)}
                onClick={() =>
                  void action.run(
                    () => extendTrial(lead.id, Number(ext.days), ext.reason, Number(ext.target)),
                    "Trial extended",
                  )
                }
              >
                Extend trial
              </Button>
            </div>
          )}
        </Section>
      )}
    </div>
  );
}
