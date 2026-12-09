import { useDeferredValue, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Download, Save, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import type { SalesRole, Tier } from "@/lib/sales/types";
import { BUCKETS, LOST_REASONS, QUEUES, dispositionLabel } from "@/lib/sales/config";
import { trialState, yearShort } from "@/lib/sales/scoring";
import {
  assignLeads,
  fetchCallLog,
  fetchPaymentsData,
  fetchReport,
  fetchSavedQueues,
  moveBucket,
  saveQueue,
  salesKeys,
  updateLead,
} from "@/lib/sales/api";
import { buildSalesPack, buildWorkbook, downloadWorkbook, packFilename } from "@/lib/sales/export";
import { computeReport } from "@/lib/sales/reports";
import { LeadDrawer } from "./LeadDrawer";
import { FavoriteStar } from "./FavoriteStar";
import {
  Loading,
  Select,
  TierBadge,
  ago,
  canWrite,
  useMe,
  useSales,
  useSalesAction,
  useTeamName,
  type Scored,
} from "./shared";

export interface LeadFilters {
  q: string;
  tier: string;
  queue: string;
  owner: string;
  year: string;
  bucket: string;
  showHold: boolean;
}
const EMPTY: LeadFilters = {
  q: "",
  tier: "",
  queue: "",
  owner: "",
  year: "",
  bucket: "",
  showHold: false,
};

export function applyFilters(rows: Scored[], f: LeadFilters, meId: string | null) {
  const q = f.q.trim().toLowerCase();
  return rows.filter((s) => {
    if (!f.showHold && s.p.tier === "Hold" && f.tier !== "Hold") return false;
    if (f.tier && s.p.tier !== f.tier) return false;
    if (f.queue && s.queue !== f.queue) return false;
    if (f.owner === "me" && s.lead.lead?.owner_id !== meId) return false;
    if (f.owner === "none" && s.lead.lead?.owner_id) return false;
    if (f.owner && !["me", "none"].includes(f.owner) && s.lead.lead?.owner_id !== f.owner)
      return false;
    if (f.year && yearShort(s.lead.study_year) !== f.year) return false;
    if (f.bucket && (s.lead.lead?.board_bucket ?? "new") !== f.bucket) return false;
    if (
      q &&
      ![s.lead.full_name, s.lead.email, s.lead.phone, s.lead.college].some((v) =>
        (v ?? "").toLowerCase().includes(q),
      )
    )
      return false;
    return true;
  });
}

export function SalesLeads({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const me = useMe(ctx.team.data);
  const name = useTeamName(ctx.team.data);
  const action = useSalesAction();
  const [f, setF] = useState<LeadFilters>(role === "caller" ? { ...EMPTY, owner: "me" } : EMPTY);
  const dq = useDeferredValue(f.q);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<Scored | null>(null);
  const [limit, setLimit] = useState(100);
  const [exporting, setExporting] = useState(false);
  const saved = useQuery({ queryKey: salesKeys.queues, queryFn: fetchSavedQueues });
  const rows = useMemo(
    () => applyFilters(ctx.scored, { ...f, q: dq }, me.id),
    [ctx.scored, f, dq, me.id],
  );
  const years = useMemo(
    () => Array.from(new Set(ctx.scored.map((s) => yearShort(s.lead.study_year)))).sort(),
    [ctx.scored],
  );
  const tierCounts = (["P0", "P1", "P2", "P3", "Hold"] as Tier[]).map((t) => ({
    t,
    n: ctx.scored.filter((s) => s.p.tier === t).length,
  }));
  const ids = Array.from(sel);

  async function exportPack() {
    setExporting(true);
    try {
      const to = new Date().toISOString();
      const from = new Date(Date.now() - 30 * 86400_000).toISOString();
      const [log, payments, report] = await Promise.all([
        fetchCallLog(from, to),
        role === "admin" ? fetchPaymentsData() : Promise.resolve(null),
        fetchReport(from, to)
          .then((r) => computeReport(r, from, to))
          .catch(() => null),
      ]);
      const label =
        [
          f.tier && `Tier ${f.tier}`,
          f.queue && QUEUES.find((q) => q.key === f.queue)?.label,
          f.owner &&
            (f.owner === "me" ? "My leads" : f.owner === "none" ? "Unassigned" : name(f.owner)),
          f.year,
          f.q && `“${f.q}”`,
        ]
          .filter(Boolean)
          .join(" · ") || "All leads";
      const sheets = buildSalesPack({
        leads: rows,
        log,
        payments,
        team: ctx.team.data ?? [],
        report,
        cfg: ctx.cfg,
        role,
        filterLabel: `${label} · call log and traffic: last 30 days`,
      });
      downloadWorkbook(packFilename("sales-pack", role), buildWorkbook(sheets, label));
    } finally {
      setExporting(false);
    }
  }

  return (
    <Loading q={ctx.leads}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Leads</h1>
            <p className="text-sm text-muted-foreground">
              Every student, ranked by priority. Click a row for the full picture.
            </p>
          </div>
          <Button onClick={() => void exportPack()} disabled={exporting}>
            <Download className="mr-1.5 h-4 w-4" />
            {exporting ? "Preparing…" : `Export Sales Pack (${rows.length})`}
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {tierCounts.map(({ t, n }) => (
            <button
              type="button"
              key={t}
              onClick={() =>
                setF({ ...f, tier: f.tier === t ? "" : t, showHold: t === "Hold" || f.showHold })
              }
              className={`rounded-full border px-3 py-1 text-xs font-semibold ${f.tier === t ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}
            >
              {t} · {n}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Name, phone, email or college"
              value={f.q}
              onChange={(e) => setF({ ...f, q: e.target.value })}
            />
          </div>
          <Select label="Queue" value={f.queue} onChange={(v) => setF({ ...f, queue: v })}>
            <option value="">All queues</option>
            {QUEUES.map((q) => (
              <option key={q.key} value={q.key}>
                {q.label}
              </option>
            ))}
          </Select>
          <Select label="Owner" value={f.owner} onChange={(v) => setF({ ...f, owner: v })}>
            <option value="">Any owner</option>
            <option value="me">Mine</option>
            <option value="none">Unassigned</option>
            {(ctx.team.data ?? []).map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.name}
              </option>
            ))}
          </Select>
          <Select label="Year" value={f.year} onChange={(v) => setF({ ...f, year: v })}>
            <option value="">Any year</option>
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </Select>
          <Select label="Stage" value={f.bucket} onChange={(v) => setF({ ...f, bucket: v })}>
            <option value="">Any stage</option>
            {BUCKETS.filter((b) => b.droppable && !b.key.startsWith("callback")).map((b) => (
              <option key={b.key} value={b.key}>
                {b.label}
              </option>
            ))}
          </Select>
          <label className="flex items-center gap-1.5 text-xs">
            <Checkbox checked={f.showHold} onCheckedChange={(v) => setF({ ...f, showHold: !!v })} />
            Show Hold
          </label>
          {canWrite(role) && <SavedQueues saved={saved.data ?? []} f={f} setF={setF} />}
        </div>
        {sel.size > 0 && canWrite(role) && (
          <BulkBar
            ids={ids}
            ctx={ctx}
            role={role}
            clear={() => setSel(new Set())}
            action={action}
          />
        )}
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[960px] text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th className="w-8 p-2">
                  <Checkbox
                    checked={
                      rows.length > 0 && rows.slice(0, limit).every((r) => sel.has(r.lead.id))
                    }
                    onCheckedChange={(v) =>
                      setSel(v ? new Set(rows.slice(0, limit).map((r) => r.lead.id)) : new Set())
                    }
                    aria-label="Select all"
                  />
                </th>
                <th className="p-2">Priority</th>
                <th className="p-2">Student</th>
                <th className="p-2">Why now</th>
                <th className="p-2">Trial</th>
                <th className="p-2">Usage</th>
                <th className="p-2">Last call</th>
                <th className="p-2">Next</th>
                <th className="p-2">Owner</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {rows.slice(0, limit).map((s) => {
                const t = trialState(s.lead);
                return (
                  <tr
                    key={s.lead.id}
                    className="cursor-pointer hover:bg-muted/40"
                    onClick={() => setOpen(s)}
                  >
                    <td className="p-2" onClick={(e) => e.stopPropagation()}>
                      <Checkbox
                        checked={sel.has(s.lead.id)}
                        onCheckedChange={(v) => {
                          const n = new Set(sel);
                          if (v) n.add(s.lead.id);
                          else n.delete(s.lead.id);
                          setSel(n);
                        }}
                        aria-label="Select"
                      />
                    </td>
                    <td className="p-2">
                      <TierBadge p={s.p} />
                    </td>
                    <td className="p-2">
                      <p className="flex items-center gap-1 font-medium">{s.lead.full_name || s.lead.email}<FavoriteStar studentId={s.lead.id} className="h-6 w-6" /></p>
                      <p className="text-xs text-muted-foreground">
                        {yearShort(s.lead.study_year)} · {s.lead.college ?? "—"}
                      </p>
                    </td>
                    <td className="max-w-[260px] p-2 text-xs">
                      {s.p.hold ??
                        s.p.hardRule ??
                        s.p.reasons
                          .filter((r) => (r.points ?? 0) > 0)
                          .slice(0, 2)
                          .map((r) => r.label)
                          .join(" · ")}
                    </td>
                    <td className="p-2 text-xs">
                      {t
                        ? t.active
                          ? `${Math.max(0, t.daysLeft)}d left`
                          : "Ended"
                        : s.lead.paid.active
                          ? "Paying"
                          : "—"}
                      {s.p.flags.activationRisk && (
                        <span className="ml-1 rounded bg-rose-100 px-1 text-[10px] font-bold text-rose-800">
                          risk
                        </span>
                      )}
                    </td>
                    <td className="p-2 text-xs tabular-nums">
                      {t ? s.lead.usage.in_trial : s.lead.usage.total} q ·{" "}
                      {ago(s.lead.usage.last_seen_at)}
                    </td>
                    <td className="p-2 text-xs">
                      {s.lead.contact.last_call_at
                        ? `${dispositionLabel(s.lead.contact.last_call_outcome)} · ${ago(s.lead.contact.last_call_at)}`
                        : "Never"}
                    </td>
                    <td className="p-2 text-xs">
                      {s.lead.tasks.next
                        ? `${s.lead.tasks.next.title} · ${ago(s.lead.tasks.next.due_at)}`
                        : "—"}
                    </td>
                    <td className="p-2 text-xs">{name(s.lead.lead?.owner_id)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {rows.length === 0 && (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No leads match these filters.
            </p>
          )}
        </div>
        {rows.length > limit && (
          <Button variant="outline" onClick={() => setLimit(limit + 200)}>
            Show more ({rows.length - limit} left)
          </Button>
        )}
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

function SavedQueues({
  saved,
  f,
  setF,
}: {
  saved: { id: string; name: string; filters: Record<string, unknown> }[];
  f: LeadFilters;
  setF: (f: LeadFilters) => void;
}) {
  const action = useSalesAction();
  return (
    <div className="flex items-center gap-1">
      <Select
        label="Saved queues"
        value=""
        onChange={(id) => {
          const s = saved.find((x) => x.id === id);
          if (s) setF({ ...EMPTY, ...(s.filters as Partial<LeadFilters>) });
        }}
      >
        <option value="">Saved views…</option>
        {saved.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </Select>
      <Button
        size="icon"
        variant="ghost"
        title="Save this view"
        onClick={() => {
          const n = window.prompt("Name this view");
          if (n)
            void action.run(
              () => saveQueue(n, f as unknown as Record<string, unknown>),
              "View saved",
            );
        }}
      >
        <Save className="h-4 w-4" />
      </Button>
      {saved.length > 0 && (
        <Button
          size="icon"
          variant="ghost"
          title="Delete a saved view"
          onClick={() => {
            const n = window.prompt(`Delete which view? ${saved.map((s) => s.name).join(", ")}`);
            const s = saved.find((x) => x.name === n);
            if (s) void action.run(() => saveQueue(s.name, {}, s.id), "View deleted");
          }}
        >
          <Trash2 className="h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

function BulkBar({
  ids,
  ctx,
  role,
  clear,
  action,
}: {
  ids: string[];
  ctx: ReturnType<typeof useSales>;
  role: SalesRole | null;
  clear: () => void;
  action: ReturnType<typeof useSalesAction>;
}) {
  const [bucket, setBucket] = useState("");
  const [lost, setLost] = useState("");
  const done = (p: Promise<unknown>) => void p.then(clear);
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm">
      <span className="font-semibold">{ids.length} selected</span>
      {role === "admin" && (
        <Select
          label="Assign"
          value=""
          onChange={(v) =>
            done(action.run(() => assignLeads(ids, v === "none" ? null : v), "Assigned"))
          }
        >
          <option value="">Assign to…</option>
          <option value="none">Unassigned</option>
          {(ctx.team.data ?? [])
            .filter((m) => m.active && m.role !== "viewer")
            .map((m) => (
              <option key={m.user_id} value={m.user_id}>
                {m.name}
              </option>
            ))}
        </Select>
      )}
      <Select label="Move" value={bucket} onChange={setBucket}>
        <option value="">Move to…</option>
        {BUCKETS.filter((b) => b.droppable && !b.key.startsWith("callback")).map((b) => (
          <option key={b.key} value={b.key}>
            {b.label}
          </option>
        ))}
      </Select>
      {bucket === "lost" && (
        <Select label="Lost reason" value={lost} onChange={setLost}>
          <option value="">Reason…</option>
          {LOST_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </Select>
      )}
      {bucket && (
        <Button
          size="sm"
          disabled={action.busy || (bucket === "lost" && !lost)}
          onClick={() => done(action.run(() => moveBucket(ids, bucket, lost || null), "Moved"))}
        >
          Move
        </Button>
      )}
      {role === "admin" && (
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            done(
              action.run(
                () => Promise.all(ids.map((id) => updateLead(id, { is_internal: true }))),
                "Marked internal",
              ),
            )
          }
        >
          Mark internal
        </Button>
      )}
      <Button size="sm" variant="ghost" onClick={clear}>
        Clear
      </Button>
    </div>
  );
}
