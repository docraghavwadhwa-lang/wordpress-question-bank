import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SalesRole } from "@/lib/sales/types";
import { QUEUES, LOST_REASONS, BUCKETS, type QueueKey } from "@/lib/sales/config";
import { trialState, yearShort } from "@/lib/sales/scoring";
import { moveBucket, saveTask } from "@/lib/sales/api";
import { LeadPanel, LeadDrawer } from "./LeadDrawer";
import { FavoriteStar } from "./FavoriteStar";
import {
  Empty,
  Loading,
  Select,
  TierBadge,
  ago,
  canWrite,
  useMe,
  useSales,
  useSalesAction,
  when,
  type Scored,
} from "./shared";

export function SalesDesk({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const me = useMe(ctx.team.data);
  const [mineOnly, setMineOnly] = useState(role === "caller");
  const pool = ctx.scored.filter(
    (s) => s.queue && (!mineOnly || s.lead.lead?.owner_id === me.id || !s.lead.lead?.owner_id),
  );
  const counts = useMemo(
    () => new Map(QUEUES.map((q) => [q.key, pool.filter((s) => s.queue === q.key).length])),
    [pool],
  );
  const firstNonEmpty = QUEUES.find((q) => (counts.get(q.key) ?? 0) > 0)?.key ?? "recovery";
  const [queue, setQueue] = useState<QueueKey | null>(null);
  const active = queue ?? firstNonEmpty;
  const [done, setDone] = useState<Set<string>>(new Set());
  const all = pool.filter((s) => s.queue === active);
  const items = all.filter((s) => !done.has(s.lead.id));
  const [idx, setIdx] = useState<number | null>(null);
  const current = idx !== null ? (items[Math.min(idx, items.length - 1)] ?? null) : null;

  return (
    <Loading q={ctx.leads}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Call Desk</h1>
            <p className="text-sm text-muted-foreground">
              Pick a queue and work it top to bottom. Logging an outcome books the next step for
              you.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(e) => setMineOnly(e.target.checked)}
            />
            My leads and unassigned only
          </label>
        </div>
        <div className="grid gap-4 lg:grid-cols-[230px_1fr]">
          <nav className="flex gap-1.5 overflow-x-auto lg:flex-col">
            {QUEUES.map((q) => (
              <button
                type="button"
                key={q.key}
                onClick={() => {
                  setQueue(q.key);
                  setIdx(null);
                  setDone(new Set());
                }}
                className={cn(
                  "flex shrink-0 items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left text-sm",
                  active === q.key
                    ? "border-primary bg-primary text-primary-foreground"
                    : "hover:bg-muted",
                  (counts.get(q.key) ?? 0) === 0 && active !== q.key && "opacity-50",
                )}
              >
                <span>{q.label}</span>
                <span className="font-mono text-xs">{counts.get(q.key) ?? 0}</span>
              </button>
            ))}
          </nav>
          <div className="min-w-0">
            {current ? (
              <div className="rounded-xl border p-4">
                <div className="mb-3 flex items-center justify-between">
                  <Button variant="ghost" size="sm" onClick={() => setIdx(null)}>
                    <ChevronLeft className="mr-1 h-4 w-4" />
                    Back to list
                  </Button>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="text-muted-foreground">
                      {(idx ?? 0) + 1} of {items.length}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={(idx ?? 0) === 0}
                      onClick={() => setIdx(Math.max(0, (idx ?? 0) - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setIdx(Math.min(items.length - 1, (idx ?? 0) + 1))}
                    >
                      Skip
                      <ChevronRight className="ml-1 h-4 w-4" />
                    </Button>
                  </div>
                </div>
                <LeadPanel
                  key={current.lead.id}
                  item={current}
                  ctx={ctx}
                  role={role}
                  queue={active}
                  taskId={current.lead.tasks.next?.id ?? null}
                  embedded
                  onDone={() => {
                    setDone(new Set(done).add(current.lead.id));
                    if (items.length <= 1) setIdx(null);
                  }}
                />
              </div>
            ) : all.length === 0 || items.length === 0 ? (
              <Empty>
                {done.size
                  ? "Queue finished. Nice work."
                  : `Nothing in “${QUEUES.find((q) => q.key === active)?.label}”. Pick another queue.`}
              </Empty>
            ) : (
              <div className="space-y-3">
                {canWrite(role) && (
                  <Button onClick={() => setIdx(0)}>
                    <Phone className="mr-1.5 h-4 w-4" />
                    Start this queue ({items.length})
                  </Button>
                )}
                <ul className="divide-y rounded-xl border">
                  {items.map((s, i) => (
                    <QueueRow key={s.lead.id} s={s} onOpen={() => setIdx(i)} />
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>
    </Loading>
  );
}

function QueueRow({ s, onOpen }: { s: Scored; onOpen: () => void }) {
  const t = trialState(s.lead);
  return (
    <li>
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-muted/40"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <TierBadge p={s.p} />
            <span className="truncate font-medium">{s.lead.full_name || s.lead.email}</span>
            <span className="text-xs text-muted-foreground">{yearShort(s.lead.study_year)}</span>
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {s.p.hardRule ?? s.p.reasons.find((r) => (r.points ?? 0) > 0)?.label ?? ""}
            {t?.active ? ` · ${Math.max(0, t.daysLeft)}d left · ${s.lead.usage.in_trial} q` : ""}
          </p>
        </div>
        <div className="shrink-0 text-right text-xs text-muted-foreground">
          {s.lead.tasks.next ? (
            <p
              className={
                Date.parse(s.lead.tasks.next.due_at) < Date.now()
                  ? "font-semibold text-rose-700"
                  : ""
              }
            >
              {when(s.lead.tasks.next.due_at)}
            </p>
          ) : null}
          <p>
            {s.lead.contact.calls30
              ? `${s.lead.contact.calls30} calls · last ${ago(s.lead.contact.last_call_at)}`
              : "Not called"}
          </p>
        </div>
      </button>
    </li>
  );
}

/** Kanban: drag a card to move it. Callback columns open a time picker; Paid is automatic. */
export function SalesBoard({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const me = useMe(ctx.team.data);
  const action = useSalesAction();
  const [open, setOpen] = useState<Scored | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [pending, setPending] = useState<{ id: string; to: string } | null>(null);
  const [lost, setLost] = useState("");
  const [cb, setCb] = useState(() => {
    const d = new Date(Date.now() + 86400_000);
    d.setHours(11, 0, 0, 0);
    return d.toISOString().slice(0, 16);
  });
  const [mineOnly, setMineOnly] = useState(role === "caller");
  const today = new Date();
  today.setHours(23, 59, 59, 999);
  const columnOf = (s: Scored) => {
    if (s.lead.paid.active && s.lead.paid.ever_paid) return "paid";
    const n = s.lead.tasks.next;
    if (n && ["callback", "update"].includes(n.kind))
      return Date.parse(n.due_at) <= today.getTime() ? "callback_today" : "callback_scheduled";
    return s.lead.lead?.board_bucket ?? "new";
  };
  const cols = ["new", ...ctx.cfg.board.columns.filter((c) => c !== "new")]
    .map((k) => BUCKETS.find((b) => b.key === k))
    .filter((b): b is (typeof BUCKETS)[number] => !!b);
  const board = ctx.scored
    .filter(
      (s) => s.p.tier !== "Hold" || columnOf(s) === "paid" || s.lead.lead?.board_bucket === "lost",
    )
    .filter((s) => !mineOnly || s.lead.lead?.owner_id === me.id);
  const recentPaid = (s: Scored) =>
    !s.lead.paid.first_paid_at ||
    Date.now() - Date.parse(s.lead.paid.first_paid_at) < 30 * 86400_000;

  function drop(to: string) {
    if (!drag || !canWrite(role)) return;
    const s = ctx.scored.find((x) => x.lead.id === drag);
    setDrag(null);
    if (!s || columnOf(s) === to) return;
    if (to === "paid") return;
    if (to === "lost" || to.startsWith("callback")) {
      setPending({ id: drag, to });
      return;
    }
    void action.run(() => moveBucket([drag], to), "Moved");
  }

  return (
    <Loading q={ctx.leads}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Call board</h1>
            <p className="text-sm text-muted-foreground">
              Drag cards between columns. Paid moves by itself when a verified payment arrives.
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={mineOnly}
              onChange={(e) => setMineOnly(e.target.checked)}
            />
            Only my leads
          </label>
        </div>
        {pending && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
            <span className="font-semibold">
              {ctx.scored.find((s) => s.lead.id === pending.id)?.lead.full_name}:
            </span>
            {pending.to === "lost" ? (
              <>
                <Select label="Lost reason" value={lost} onChange={setLost}>
                  <option value="">Why lost?</option>
                  {LOST_REASONS.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </Select>
                <Button
                  size="sm"
                  disabled={!lost || action.busy}
                  onClick={() =>
                    void action
                      .run(() => moveBucket([pending.id], "lost", lost), "Moved to Lost")
                      .then(() => setPending(null))
                  }
                >
                  Confirm
                </Button>
              </>
            ) : (
              <>
                <input
                  type="datetime-local"
                  value={cb}
                  onChange={(e) => setCb(e.target.value)}
                  className="h-9 rounded-md border px-2"
                />
                <Button
                  size="sm"
                  disabled={action.busy}
                  onClick={() =>
                    void action
                      .run(
                        () =>
                          saveTask({
                            user_id: pending.id,
                            kind: "callback",
                            title: "Call back",
                            purpose: "Update",
                            channel: "call",
                            due_at: new Date(cb).toISOString(),
                          }),
                        "Callback booked",
                      )
                      .then(() => setPending(null))
                  }
                >
                  Book callback
                </Button>
              </>
            )}
            <Button size="sm" variant="ghost" onClick={() => setPending(null)}>
              Cancel
            </Button>
          </div>
        )}
        <div className="flex gap-3 overflow-x-auto pb-4">
          {cols.map((c) => {
            const cards = board.filter(
              (s) => columnOf(s) === c.key && (c.key !== "paid" || recentPaid(s)),
            );
            return (
              <div
                key={c.key}
                onDragOver={(e) => {
                  if (c.droppable) e.preventDefault();
                }}
                onDrop={() => drop(c.key)}
                className={cn(
                  "flex w-64 shrink-0 flex-col rounded-xl border bg-muted/30",
                  drag && c.droppable && "ring-2 ring-primary/30",
                )}
              >
                <div className="flex items-center justify-between border-b px-3 py-2 text-sm font-semibold">
                  <span>{c.label}</span>
                  <span className="font-mono text-xs text-muted-foreground">{cards.length}</span>
                </div>
                <div className="max-h-[70vh] space-y-2 overflow-y-auto p-2">
                  {cards.slice(0, 80).map((s) => (
                    <div
                      key={s.lead.id}
                      draggable={canWrite(role) && c.key !== "paid"}
                      onDragStart={() => setDrag(s.lead.id)}
                      onDragEnd={() => setDrag(null)}
                      onClick={() => setOpen(s)}
                      className="cursor-pointer rounded-lg border bg-card p-2.5 text-xs shadow-xs hover:border-primary/50"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate font-semibold">
                          {s.lead.full_name || s.lead.email}
                        </span>
                        <span className="flex shrink-0 items-center">
                          <FavoriteStar studentId={s.lead.id} className="h-6 w-6" />
                          <TierBadge p={s.p} />
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-muted-foreground">
                        {yearShort(s.lead.study_year)} · {s.lead.college ?? "—"}
                      </p>
                      {s.lead.tasks.next && (
                        <p className="mt-1 text-[11px]">
                          {s.lead.tasks.next.title} · {when(s.lead.tasks.next.due_at)}
                        </p>
                      )}
                      {c.key === "lost" && s.lead.lead?.lost_reason && (
                        <p className="mt-1 text-[11px] text-rose-700">{s.lead.lead.lost_reason}</p>
                      )}
                    </div>
                  ))}
                  {cards.length > 80 && (
                    <p className="text-center text-[11px] text-muted-foreground">
                      +{cards.length - 80} more in Leads
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      <LeadDrawer
        item={open ? (ctx.scored.find((s) => s.lead.id === open.lead.id) ?? open) : null}
        ctx={ctx}
        role={role}
        onClose={() => setOpen(null)}
      />
    </Loading>
  );
}
