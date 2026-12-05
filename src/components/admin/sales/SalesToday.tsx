import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, Download, Flame, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { SalesRole } from "@/lib/sales/types";
import { fetchCallLog, salesKeys } from "@/lib/sales/api";
import { QUEUES, dispositionLabel } from "@/lib/sales/config";
import { trialState } from "@/lib/sales/scoring";
import { callbacksIcs } from "@/lib/sales/templates";
import { LeadDrawer } from "./LeadDrawer";
import {
  ContactButtons,
  Empty,
  Kpi,
  Loading,
  Section,
  TierBadge,
  ago,
  useMe,
  useSales,
  useTeamName,
  when,
  type Scored,
} from "./shared";

const startOfIstDay = () => {
  const n = new Date(Date.now() + 330 * 60_000);
  n.setUTCHours(0, 0, 0, 0);
  return new Date(n.getTime() - 330 * 60_000).toISOString();
};

export function SalesToday({
  role,
  onOpenDesk,
}: {
  role: SalesRole | null;
  onOpenDesk: () => void;
}) {
  const ctx = useSales();
  const me = useMe(ctx.team.data);
  const name = useTeamName(ctx.team.data);
  const from = startOfIstDay();
  const to = new Date(Date.now() + 60_000).toISOString();
  const log = useQuery({
    queryKey: salesKeys.log(from.slice(0, 13), "today"),
    queryFn: () => fetchCallLog(from, to),
    refetchInterval: 60_000,
  });
  const [open, setOpen] = useState<Scored | null>(null);
  const now = Date.now();
  const mine = (s: Scored) =>
    role !== "caller" || s.lead.lead?.owner_id === me.id || !s.lead.lead?.owner_id;
  const live = ctx.scored.filter((s) => s.p.tier !== "Hold" && mine(s));
  const dueNow = live
    .filter((s) => s.lead.tasks.next && Date.parse(s.lead.tasks.next.due_at) <= now + 30 * 60_000)
    .sort((a, b) => Date.parse(a.lead.tasks.next!.due_at) - Date.parse(b.lead.tasks.next!.due_at));
  const hot = live.filter((s) => s.p.tier === "P0");
  const expiring = live.filter((s) => {
    const t = trialState(s.lead, now);
    return t?.active && t.daysLeft <= 2;
  });
  const checkouts = live.filter(
    (s) =>
      s.lead.journey.checkout_at &&
      now - Date.parse(s.lead.journey.checkout_at) < 86400_000 &&
      !s.lead.paid.active,
  );
  const calls = (log.data ?? []).filter((i) => i.channel === "call");
  const myCalls = calls.filter((c) => c.actor_id === me.id);
  const connected = calls.filter((c) => (c.disposition ?? "").startsWith("spoke")).length;
  const queueCounts = useMemo(
    () =>
      QUEUES.map((q) => ({ ...q, n: live.filter((s) => s.queue === q.key).length })).filter(
        (q) => q.n > 0,
      ),
    [live],
  );
  const callbacks = live.filter(
    (s) => s.lead.tasks.next && ["callback", "update"].includes(s.lead.tasks.next.kind),
  );

  function downloadIcs() {
    const ics = callbacksIcs(
      callbacks.map((s) => ({
        id: s.lead.tasks.next!.id,
        title: `${s.lead.tasks.next!.title}: ${s.lead.full_name ?? ""}`,
        start: s.lead.tasks.next!.due_at,
        details: `${s.lead.phone ?? ""} · ${s.p.reasons[0]?.label ?? ""}`,
      })),
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = "elixir-callbacks.ics";
    a.click();
  }

  const byOutcome = new Map<string, number>();
  calls.forEach((c) =>
    byOutcome.set(c.disposition ?? "—", (byOutcome.get(c.disposition ?? "—") ?? 0) + 1),
  );
  const byCaller = new Map<string, number>();
  calls.forEach((c) => byCaller.set(c.actor_id ?? "", (byCaller.get(c.actor_id ?? "") ?? 0) + 1));

  return (
    <Loading q={ctx.leads}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">
              Good{" "}
              {new Date().getHours() < 12
                ? "morning"
                : new Date().getHours() < 17
                  ? "afternoon"
                  : "evening"}
              , {me.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              Calls due first, then hot leads. Everything here updates every minute.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={downloadIcs} disabled={!callbacks.length}>
              <CalendarDays className="mr-1.5 h-4 w-4" />
              Callbacks to calendar
            </Button>
            <Button size="sm" onClick={onOpenDesk}>
              <Play className="mr-1.5 h-4 w-4" />
              Start calling
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Kpi
            label="My calls today"
            value={`${myCalls.length} / ${me.target}`}
            hint={`${calls.length} by the team · ${connected} connected`}
            tone={myCalls.length >= me.target ? "good" : undefined}
          />
          <Kpi
            label="Due now"
            value={dueNow.length}
            hint="Callbacks and retries due"
            tone={dueNow.length ? "hot" : undefined}
          />
          <Kpi
            label="P0 hot leads"
            value={hot.length}
            hint="Hard rule or score ≥ threshold"
            tone={hot.length ? "hot" : undefined}
          />
          <Kpi
            label="Trials ending ≤ 48h"
            value={expiring.length}
            tone={expiring.length ? "warn" : undefined}
          />
          <Kpi
            label="Checkouts in 24h"
            value={checkouts.length}
            hint="Opened payment, not paid"
            tone={checkouts.length ? "warn" : undefined}
          />
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Section title={`Due now (${dueNow.length})`}>
            {dueNow.length ? (
              <LeadList
                items={dueNow.slice(0, 25)}
                onOpen={setOpen}
                detail={(s) => `${s.lead.tasks.next!.title} · ${when(s.lead.tasks.next!.due_at)}`}
              />
            ) : (
              <Empty>No calls due right now.</Empty>
            )}
          </Section>
          <Section
            title={`Hot leads (${hot.length})`}
            action={<Flame className="h-4 w-4 text-rose-600" />}
          >
            {hot.length ? (
              <LeadList
                items={hot.slice(0, 25)}
                onOpen={setOpen}
                detail={(s) => s.p.hardRule ?? s.p.reasons[0]?.label ?? ""}
              />
            ) : (
              <Empty>No P0 leads. Work the P1 queues.</Empty>
            )}
          </Section>
        </div>
        <Section title="Queues">
          <div className="flex flex-wrap gap-2">
            {queueCounts.map((q) => (
              <button
                type="button"
                key={q.key}
                onClick={onOpenDesk}
                className="rounded-lg border px-3 py-2 text-left text-sm hover:bg-muted"
              >
                <span className="font-semibold tabular-nums">{q.n}</span>{" "}
                <span className="text-muted-foreground">{q.label}</span>
              </button>
            ))}
            {!queueCounts.length && <Empty>All queues are empty.</Empty>}
          </div>
        </Section>
        <Section
          title="Daily report"
          action={<span className="text-xs text-muted-foreground">Since midnight IST</span>}
        >
          <Loading q={log}>
            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <p className="mb-1 text-xs font-semibold">Outcomes</p>
                {[...byOutcome.entries()]
                  .sort((a, b) => b[1] - a[1])
                  .map(([k, n]) => (
                    <p key={k} className="flex justify-between text-sm">
                      <span>{dispositionLabel(k)}</span>
                      <span className="tabular-nums">{n}</span>
                    </p>
                  ))}
                {!calls.length && (
                  <p className="text-sm text-muted-foreground">No calls logged yet.</p>
                )}
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold">By caller</p>
                {[...byCaller.entries()].map(([k, n]) => (
                  <p key={k} className="flex justify-between text-sm">
                    <span>{name(k)}</span>
                    <span className="tabular-nums">{n}</span>
                  </p>
                ))}
              </div>
              <div>
                <p className="mb-1 text-xs font-semibold">Latest</p>
                {(log.data ?? []).slice(0, 6).map((i) => (
                  <p key={i.id} className="truncate text-sm">
                    {ago(i.created_at)} ·{" "}
                    {ctx.scored.find((s) => s.lead.id === i.user_id)?.lead.full_name ?? "Student"} ·{" "}
                    {i.channel === "call" ? dispositionLabel(i.disposition) : i.channel}
                  </p>
                ))}
              </div>
            </div>
          </Loading>
        </Section>
      </div>
      <LeadDrawer item={open} ctx={ctx} role={role} onClose={() => setOpen(null)} />
    </Loading>
  );
}

export function LeadList({
  items,
  onOpen,
  detail,
}: {
  items: Scored[];
  onOpen: (s: Scored) => void;
  detail: (s: Scored) => string;
}) {
  return (
    <ul className="divide-y">
      {items.map((s) => (
        <li key={s.lead.id} className="flex items-center justify-between gap-2 py-2">
          <button type="button" onClick={() => onOpen(s)} className="min-w-0 flex-1 text-left">
            <div className="flex items-center gap-2">
              <TierBadge p={s.p} />
              <span className="truncate text-sm font-medium">
                {s.lead.full_name || s.lead.email}
              </span>
            </div>
            <p className="truncate text-xs text-muted-foreground">{detail(s)}</p>
          </button>
          <ContactButtons lead={s.lead} text="" compact />
        </li>
      ))}
    </ul>
  );
}
