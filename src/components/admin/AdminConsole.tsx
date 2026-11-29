import { useState, useDeferredValue } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Search, RefreshCw, ShieldCheck, Phone, Pencil, Plus, Check, X, Users, Route, SlidersHorizontal, Crown, Ticket, BookOpen, History, Bell, Trash2, AlertTriangle, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { allPlans, consoleUsers, studentDetail, allocateCustom, allocateTrial, stageLabel, type Plan, type Subscription } from "@/lib/admin";
import { fetchFeatures } from "@/lib/features";
import { fetchPayments, fetchCoupons, saveCoupon, money, dateLabel, allocationEnd, fetchPlanSubjects } from "@/lib/subscriptions";
import { fetchDecks } from "@/lib/qbank";
import { subjectLabel, compareSubjects } from "@/lib/subjects";
import { todayKey } from "@/lib/daily";

import { TRIAL_PRESETS, trialEnd, trialSchema } from "@/lib/trials";
import { Trials, TrialEngagement } from "./Trials";
import { AdminNotifications } from "./AdminNotifications";
import { ElixirAINotesAdmin } from "./ElixirAINotesAdmin";
import { AdminQuestionReports } from "./AdminQuestionReports";

type Target = { user: string; name: string; plan: string; amount: number; months: number; request?: string; subscription?: Subscription };
const TAB_ITEMS = [{ key: "journeys", label: "Purchase progress", icon: Route }, { key: "students", label: "Students", icon: Users }, { key: "notifications", label: "Notifications", icon: Bell }, { key: "trials", label: "Trials", icon: Crown }, { key: "payments", label: "Payments", icon: Check }, { key: "access", label: "Subscriptions", icon: Crown }, { key: "plans", label: "Plans & pricing", icon: Crown }, { key: "features", label: "Features", icon: SlidersHorizontal }, { key: "content", label: "Q-bank content", icon: BookOpen }, { key: "reports", label: "Question reports", icon: AlertTriangle }, { key: "coupons", label: "Coupons", icon: Ticket }, { key: "elixir_ai", label: "Elixir AI", icon: Sparkles }, { key: "audit", label: "Change history", icon: History }];
function useAdminAction() {
  const qc = useQueryClient(); const [busy, setBusy] = useState(false);
  return { busy, run: async (fn: () => Promise<unknown>, message: string) => { setBusy(true); try { await fn(); toast.success(message); await qc.invalidateQueries({ predicate: q => ["admin", "features", "plans", "plan-subjects", "access", "decks"].includes(String(q.queryKey[0])) }); return true; } catch (e) { toast.error(e instanceof Error ? e.message : "Couldn't save this change"); return false; } finally { setBusy(false); } } };
}
function LoadState({ pending, error, empty }: { pending: boolean; error: unknown; empty?: boolean }) { return pending ? <p className="py-6 text-muted-foreground">Loading…</p> : error ? <p role="alert" className="py-6 text-destructive">Couldn't load these records. Refresh to try again.</p> : empty ? <p className="py-6 text-muted-foreground">No records yet.</p> : null; }
function PageButtons({ offset, count, size, change }: { offset: number; count: number; size: number; change: (v: number) => void }) { return <div className="mt-5 flex items-center gap-3"><Button variant="outline" disabled={offset === 0} onClick={() => change(Math.max(0, offset - size))}>Previous</Button><span className="text-xs text-muted-foreground">{count ? `${offset + 1}–${offset + count}` : "0"}</span><Button variant="outline" disabled={count < size} onClick={() => change(offset + size)}>Next</Button></div>; }
export function AdminConsole() {
  const qc = useQueryClient(); const [tab, setTab] = useState("journeys"); const [target, setTarget] = useState<Target | null>(null); const [detail, setDetail] = useState<string | null>(null);
  const plans = useQuery({ queryKey: ["admin", "plans"], queryFn: allPlans });
  function allocate(user: string, name: string, plan = "panacea", amount = 0, months = 12, request?: string) { setTarget({ user, name, plan, amount, months, ...(request ? { request } : {}) }); }
  return <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6"><header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b pb-6"><div><p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase text-accent"><ShieldCheck className="h-4 w-4" />Administration</p><h1 className="text-4xl text-primary">Control centre</h1><p className="mt-2 text-sm text-muted-foreground">Students, subscriptions and product settings</p></div><Button variant="outline" onClick={() => void qc.invalidateQueries()}><RefreshCw className="h-4 w-4" />Refresh</Button></header>
    <Tabs value={tab} onValueChange={setTab}><TabsList className="mb-6 flex h-auto w-full flex-wrap justify-start gap-1 bg-secondary p-1">{TAB_ITEMS.map(t => <TabsTrigger className="gap-2 px-3 py-2" key={t.key} value={t.key}><t.icon className="h-4 w-4" />{t.label}</TabsTrigger>)}</TabsList>
      <TabsContent value="journeys"><Students journeys onDetail={setDetail} onAllocate={allocate} /></TabsContent>
      <TabsContent value="students"><Students onDetail={setDetail} onAllocate={allocate} /></TabsContent>
      <TabsContent value="notifications"><AdminNotifications onDetail={setDetail} /></TabsContent>
      <TabsContent value="trials"><Trials onDetail={setDetail} /></TabsContent>
      <TabsContent value="payments"><Payments onAllocate={allocate} onDetail={setDetail} /></TabsContent>
      <TabsContent value="access"><Access onEdit={s => setTarget({ user: s.user_id, name: s.user_id, plan: s.plan_id, amount: s.amount_paid_paise ?? 0, months: Math.max(1, Math.round((Date.parse(s.ends_at) - Date.parse(s.starts_at)) / (30.4375 * 86400000))), subscription: s })} onDetail={setDetail} /></TabsContent>
      <TabsContent value="plans"><Plans /></TabsContent>
      <TabsContent value="features"><Features /></TabsContent>
      <TabsContent value="content"><Content /></TabsContent>
      <TabsContent value="reports"><AdminQuestionReports /></TabsContent>
      <TabsContent value="coupons"><Coupons /></TabsContent>
      <TabsContent value="elixir_ai"><ElixirAINotesAdmin /></TabsContent>
      <TabsContent value="audit"><Audit /></TabsContent>
    </Tabs>
    {target && <Allocation target={target} plans={plans.data ?? []} onClose={() => setTarget(null)} />}
    {detail && <StudentDetail id={detail} onClose={() => setDetail(null)} onAllocate={(id, name) => { setDetail(null); allocate(id, name); }} />}
  </main>;
}
function Students({ journeys = false, onDetail, onAllocate }: { journeys?: boolean; onDetail: (id: string) => void; onAllocate: (id: string, name: string) => void }) {
  const [search, setSearch] = useState(""); const term = useDeferredValue(search); const [offset, setOffset] = useState(0);
  const rows = useQuery({ queryKey: ["admin", "users", term, offset, journeys], queryFn: () => consoleUsers(term, offset, journeys), refetchInterval: journeys ? 30000 : false });
  return <section><h2 className="text-2xl text-primary">{journeys ? "Purchase progress" : "Student directory"}</h2>{journeys && <p className="mt-2 text-sm text-muted-foreground">Page visits are not proof of payment. Contact students only with appropriate permission.</p>}<div className="my-5 flex max-w-xl items-center gap-2"><Search className="h-4 w-4 text-muted-foreground" /><Input aria-label="Search students" placeholder="Name, email, phone or college" value={search} onChange={e => { setSearch(e.target.value); setOffset(0); }} /></div>
    <LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} />
    {!!rows.data?.length && <div className="overflow-x-auto rounded-lg border"><table className="w-full min-w-[850px] text-left text-sm"><thead className="border-b bg-secondary"><tr>{["Student", "Course / college", ...(journeys ? ["Latest purchase stage", "Plan / status"] : ["Phone"]), "Actions"].map(x => <th className="px-4 py-3 font-semibold" key={x}>{x}</th>)}</tr></thead><tbody className="divide-y">{rows.data.map(s => <tr key={s.user_id}><td className="px-4 py-4"><p className="font-semibold text-primary">{s.full_name || "Student"}</p><p className="text-xs text-muted-foreground">{s.email}</p></td><td className="max-w-64 px-4"><p>{s.study_year || "Not supplied"}</p><p className="text-xs text-muted-foreground">{s.college || "—"}</p></td>{journeys ? <><td className="px-4"><p className="font-medium">{stageLabel(s.latest_stage)}</p><p className="mt-1 text-xs text-muted-foreground">{s.stage_at ? new Date(s.stage_at).toLocaleString() : "—"} · {s.platform}</p></td><td className="px-4 capitalize">{s.plan_id || "No plan selected"}{s.months ? ` · ${s.months} months` : ""}<p className="text-xs text-muted-foreground">Payment: {s.payment_status || "No request"}</p></td></> : <td className="px-4">{s.phone || "—"}</td>}<td className="px-4"><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => onDetail(s.user_id)}>View student</Button><Button size="icon" variant="outline" aria-label={`Allocate access to ${s.full_name || s.email}`} onClick={() => onAllocate(s.user_id, s.email)}><Plus className="h-4 w-4" /></Button>{s.phone && <Button size="icon" variant="outline" asChild><a aria-label={`Call ${s.full_name || s.email}`} href={`tel:${s.phone}`}><Phone className="h-4 w-4" /></a></Button>}</div></td></tr>)}</tbody></table></div>}
    <PageButtons offset={offset} count={rows.data?.length ?? 0} size={50} change={setOffset} />
  </section>;
}
function StudentDetail({ id, onClose, onAllocate }: { id: string; onClose: () => void; onAllocate: (id: string, name: string) => void }) {
  const row = useQuery({ queryKey: ["admin", "detail", id], queryFn: () => studentDetail(id) });
  const a = useAdminAction();
  const qc = useQueryClient();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const studentName = row.data?.profile.full_name || row.data?.email || "Student";

  async function handleDeleteAccount() {
    setDeleting(true);
    try {
      const { data, error } = await supabase.functions.invoke("delete-account", {
        body: { target_user_id: id },
      });
      if (error) throw new Error(error.message || "Failed to delete account");
      if (data?.error) throw new Error(data.error);

      toast.success(`Account for ${studentName} was permanently deleted`);
      setDeleteDialogOpen(false);
      onClose();
      await qc.invalidateQueries({ queryKey: ["admin", "users"] });
    } catch (err: any) {
      toast.error(err.message || "Could not delete user account");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <Dialog open onOpenChange={o => !o && onClose()}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle className="text-2xl text-primary">Student record</DialogTitle>
            <DialogDescription>{row.data?.email || "Contact and study history"}</DialogDescription>
          </DialogHeader>
          <LoadState pending={row.isPending} error={row.error} />
          {row.data && (
            <>
              <StudentForm
                data={row.data}
                busy={a.busy || deleting}
                save={d => void a.run(async () => {
                  const { error } = await supabase.rpc("admin_save_student", {
                    _user: id,
                    _name: d.name,
                    _phone: d.phone,
                    _year: d.year,
                    _college: d.college
                  });
                  if (error) throw error;
                }, "Student details saved")}
              />
              <dl className="grid grid-cols-3 gap-4 border-y py-4 text-sm">
                {[["Questions attempted", row.data.attempts], ["Correct answers", row.data.correct], ["Bookmarks", row.data.bookmarks]].map(([k, v]) => (
                  <div key={k}>
                    <dt className="text-xs text-muted-foreground">{k}</dt>
                    <dd className="mt-1 text-xl font-semibold text-primary">{v}</dd>
                  </div>
                ))}
              </dl>
              <p className="text-xs text-muted-foreground">
                Joined {dateLabel(row.data.profile.created_at)} · {row.data.profile.college_state || "State not supplied"} · Admission {row.data.profile.admission_year || "—"}
              </p>
              <Button onClick={() => onAllocate(id, row.data?.email ?? id)}>
                <Plus />Allocate subscription
              </Button>
              <h3 className="font-semibold text-primary">Subscriptions</h3>
              {row.data.subscriptions.length ? row.data.subscriptions.map(s => (
                <p className="text-sm" key={s.id}>
                  {s.plan_id} · {dateLabel(s.starts_at)} → {dateLabel(s.ends_at)} · {s.amount_paid_paise === null ? "Amount not recorded" : s.amount_paid_paise === 0 ? "Free allocation" : money(s.amount_paid_paise)}{s.revoked ? " · Revoked" : ""}
                </p>
              )) : <p className="text-sm text-muted-foreground">No subscriptions</p>}
              <TrialEngagement user={id} />
              <h3 className="font-semibold text-primary">Payments</h3>
              {row.data.payments.map(p => (
                <p key={p.id} className="text-sm">{p.plan_id} · {money(p.total_paise)} · {p.status} · {dateLabel(p.created_at)}</p>
              ))}
              <h3 className="font-semibold text-primary">Active devices</h3>
              {row.data.devices.map((d, i) => (
                <p key={i} className="text-sm">{d.device_name} · {new Date(d.updated_at).toLocaleString()}</p>
              ))}
              <h3 className="font-semibold text-primary">Purchase timeline</h3>
              <div className="divide-y">
                {row.data.journey.length ? row.data.journey.map(j => (
                  <div key={j.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
                    <span>{stageLabel(j.stage)} · {j.plan_id || "Plans"}</span>
                    <span className="text-xs text-muted-foreground">{new Date(j.created_at).toLocaleString()} · {j.platform}</span>
                  </div>
                )) : <p className="text-sm text-muted-foreground">No purchase activity recorded yet.</p>}
              </div>

              {/* Danger Zone: Admin-only Account Deletion */}
              <div className="mt-8 rounded-xl border border-destructive/40 bg-destructive/5 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h4 className="font-semibold text-destructive text-sm flex items-center gap-1.5">
                      <Trash2 className="h-4 w-4" /> Danger Zone: Delete Student Account
                    </h4>
                    <p className="mt-1 text-xs text-muted-foreground leading-relaxed">
                      Permanently delete this user from auth, profiles, test attempts, study sessions, and buddy connections.
                    </p>
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={a.busy || deleting}
                    onClick={() => setDeleteDialogOpen(true)}
                    className="shrink-0 gap-1.5"
                  >
                    <Trash2 className="h-4 w-4" /> Delete user account
                  </Button>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Confirmation Dialog for Permanent User Deletion */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-destructive flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Permanently Delete User Account?
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2 text-xs text-muted-foreground">
              <p>
                Are you sure you want to permanently delete the account for{" "}
                <strong className="text-foreground">{studentName}</strong> ({row.data?.email || id})?
              </p>
              <p className="text-destructive font-medium">
                This will delete their auth credentials, study history, subscriptions, and all related database records. This action cannot be reversed.
              </p>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90 font-semibold"
              disabled={deleting}
              onClick={(e) => {
                e.preventDefault();
                void handleDeleteAccount();
              }}
            >
              {deleting ? "Deleting…" : "Yes, permanently delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
function StudentForm({ data, busy, save }: { data: Awaited<ReturnType<typeof studentDetail>>; busy: boolean; save: (d: { name: string; phone: string; year: string; college: string }) => void }) {
  const [form, setForm] = useState({ name: data.profile.full_name ?? "", phone: data.profile.phone ?? "", year: data.profile.study_year ?? "", college: data.profile.college ?? "" });
  return <form className="grid gap-4 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); save(form); }}>{([['name','Name'],['phone','Phone (with country code)'],['college','College']] as const).map(([k, label]) => <div key={k}><Label htmlFor={`student-${k}`}>{label}</Label><Input id={`student-${k}`} className="mt-2" maxLength={150} value={form[k]} onChange={e => setForm({ ...form, [k]: e.target.value })} /></div>)}<div><Label htmlFor="student-year">Course / year</Label><select id="student-year" className="mt-2 h-10 w-full rounded-md border bg-background px-3 text-sm" value={form.year} onChange={e => setForm({ ...form, year: e.target.value })}>{["", "MBBS - First year", "MBBS - Second year", "MBBS - Third year", "MBBS - Fourth year", "Housemanship/Internship", "Post MBBS"].map(v => <option value={v} key={v}>{v || "Not supplied"}</option>)}</select></div><p className="text-xs text-muted-foreground sm:col-span-2">Student-locked details can be corrected here. Every change is recorded.</p><Button type="submit" className="sm:col-span-2" disabled={busy}><Check />Save student details</Button></form>;
}
function Payments({ onAllocate, onDetail }: { onAllocate: (user: string, name: string, plan: string, amount: number, months: number, request: string) => void; onDetail: (id: string) => void }) {
  const rows = useQuery({ queryKey: ["admin", "payments"], queryFn: fetchPayments, refetchInterval: 30000 }); const a = useAdminAction();
  return <section><h2 className="mb-4 text-2xl text-primary">Payment requests</h2><LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} /><div className="divide-y border-y">{rows.data?.map(p => <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-4"><div><Button className="h-auto p-0" variant="link" onClick={() => onDetail(p.user_id)}>View student · {p.user_id.slice(0, 8)}</Button><p className="font-semibold capitalize text-primary">{p.plan_id} · {p.months} months · {money(p.total_paise)}</p><p className="break-all text-xs text-muted-foreground">{p.payment_reference} · {dateLabel(p.created_at)} · {p.status}</p></div>{p.status === "pending" && <div className="flex gap-2"><Button disabled={a.busy} onClick={() => onAllocate(p.user_id, p.user_id, p.plan_id, p.total_paise, p.months, p.id)}><Check />Review & approve</Button><Button variant="outline" size="icon" disabled={a.busy} aria-label="Reject payment" onClick={() => void a.run(async () => { const { error } = await supabase.rpc("reject_payment", { _request: p.id }); if (error) throw error; }, "Payment rejected")}><X /></Button></div>}</div>)}</div><p className="mt-3 text-xs text-muted-foreground">Latest 100 requests. Full per-student records are available in Students.</p></section>;
}
function Access({ onEdit, onDetail }: { onEdit: (s: Subscription) => void; onDetail: (id: string) => void }) {
  const [offset, setOffset] = useState(0); const a = useAdminAction();
  const rows = useQuery({ queryKey: ["admin", "access", offset], queryFn: async () => { const { data, error } = await supabase.from("subscriptions").select("*").order("created_at", { ascending: false }).range(offset, offset + 49); if (error) throw error; return data ?? []; } });
  return <section><h2 className="mb-4 text-2xl text-primary">Subscription allocations</h2><LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} /><div className="divide-y border-y">{rows.data?.map(s => <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><Button variant="link" className="h-auto p-0" onClick={() => onDetail(s.user_id)}>View student · {s.user_id.slice(0, 8)}</Button><p className="font-semibold capitalize text-primary">{s.plan_id} · {s.amount_paid_paise === null ? "Amount not recorded" : s.amount_paid_paise === 0 ? "Free allocation" : money(s.amount_paid_paise)}</p><p className="text-sm text-muted-foreground">{dateLabel(s.starts_at)} → {dateLabel(s.ends_at)}{s.revoked ? " · Revoked" : Date.parse(s.ends_at) < Date.now() ? " · Expired" : ""}</p><p className="text-xs text-muted-foreground">{s.allocation_note}</p></div><div className="flex gap-2"><Button variant="outline" onClick={() => onEdit(s)}><Pencil />Edit</Button>{!s.revoked && <Button variant="outline" disabled={a.busy} onClick={() => void a.run(async () => { const { error } = await supabase.rpc("revoke_subscription", { _id: s.id }); if (error) throw error; }, "Access revoked")}>Revoke</Button>}</div></div>)}</div><PageButtons offset={offset} count={rows.data?.length ?? 0} size={50} change={setOffset} /></section>;
}
function Allocation({ target, plans, onClose }: { target: Target; plans: Plan[]; onClose: () => void }) {
  const [plan, setPlan] = useState(target.plan); const [months, setMonths] = useState(Math.min(36, target.months)); const [start, setStart] = useState(target.subscription?.starts_at.slice(0, 10) ?? todayKey()); const [amount, setAmount] = useState(String(target.amount / 100)); const [note, setNote] = useState(target.subscription?.allocation_note ?? ""); const [revoked, setRevoked] = useState(target.subscription?.revoked ?? false); const a = useAdminAction();
  const [trial, setTrial] = useState(target.subscription?.is_trial ?? false); const [days, setDays] = useState(target.subscription?.is_trial ? Math.round((Date.parse(target.subscription.ends_at) - Date.parse(target.subscription.starts_at)) / 86400000) : 14);
  async function save() { const paise = Math.round(Number(amount) * 100); const ok = await a.run(async () => { if (trial) { await allocateTrial({ user: target.user, plan, days, start, note: note.replace(/^Trial · /, "") }, target.subscription?.id); } else if (target.subscription) { const { error } = await supabase.rpc("admin_update_access", { _id: target.subscription.id, _start: start, _months: months, _amount: paise, _note: note, _revoked: revoked }); if (error) throw error; } else await allocateCustom({ user: target.user, plan, months, start, amount: paise, note }, target.request); }, target.subscription ? "Subscription updated" : "Subscription allocated"); if (ok) onClose(); }
  return <Dialog open onOpenChange={o => !o && onClose()}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-lg"><DialogHeader><DialogTitle className="text-2xl text-primary">{target.subscription ? "Edit subscription" : "Allocate subscription"}</DialogTitle><DialogDescription className="break-all">{target.name}</DialogDescription></DialogHeader><div><Label htmlFor="access-plan">Plan</Label><select id="access-plan" className="mt-2 h-10 w-full rounded-md border bg-background px-3" disabled={!!target.request || !!target.subscription} value={plan} onChange={e => setPlan(e.target.value)}>{plans.map(p => <option key={p.id} value={p.id}>{p.name}{!p.enabled ? " (hidden)" : ""}</option>)}</select></div>{!target.request && (!target.subscription || target.subscription.allocation_note.startsWith("Trial · ")) && <Tabs value={trial ? "trial" : "subscription"} onValueChange={v => setTrial(v === "trial")}><TabsList className="w-full"><TabsTrigger value="subscription" disabled={!!target.subscription}>Subscription</TabsTrigger><TabsTrigger value="trial">Free trial</TabsTrigger></TabsList></Tabs>}{trial ? <div><Label htmlFor="trial-days">Trial duration (days)</Label><div className="my-3 flex gap-2">{TRIAL_PRESETS.map(preset => <Button key={preset} variant={days === preset ? "default" : "outline"} onClick={() => setDays(preset)}>{preset} days</Button>)}</div><Input id="trial-days" type="number" min={1} max={3650} step={1} value={days} onChange={e => setDays(Number(e.target.value))} /></div> : <div><Label>Duration · {months} months</Label><Slider className="my-4" aria-label="Subscription months" min={1} max={36} step={1} value={[months]} onValueChange={v => setMonths(v[0] ?? 1)} /><Input aria-label="Months" min={1} max={36} type="number" value={months} onChange={e => setMonths(Math.min(36, Math.max(1, Number(e.target.value))))} /></div>}<div><Label htmlFor="access-start">Start date</Label><Input id="access-start" className="mt-2" type="date" value={start} onChange={e => setStart(e.target.value)} /></div>{!trial && <div><Label htmlFor="access-amount">Recorded payment amount (₹)</Label><Input id="access-amount" className="mt-2" type="number" min={0} step="0.01" disabled={!!target.request} value={amount} onChange={e => setAmount(e.target.value)} /><p className="mt-2 text-xs text-muted-foreground">{target.request ? "Amount matches the payment request. Verify receipt before approving." : "Set ₹0 for free access. This records an allocation; it does not collect a payment."}</p>{!target.request && <Button variant="link" className="h-auto px-0" onClick={() => setAmount("0")}>Make this free</Button>}</div>}<div><Label htmlFor="access-note">Internal note</Label><Textarea id="access-note" className="mt-2" maxLength={trial ? 480 : 500} value={note} onChange={e => setNote(e.target.value)} /></div>{target.subscription && !trial && <div className="flex items-center justify-between"><Label htmlFor="access-revoked">Access revoked</Label><Switch id="access-revoked" checked={revoked} onCheckedChange={setRevoked} /></div>}{start && <p className="text-sm font-medium text-primary">{dateLabel(start)} → {dateLabel(trial ? trialEnd(start, Number.isInteger(days) && days >= 1 && days <= 3650 ? days : 7) : allocationEnd(start, months))}</p>}<Button disabled={a.busy || !start || (trial ? !trialSchema.safeParse({ user: target.user, plan, days, start, note: note.replace(/^Trial · /, "") }).success : amount === "" || Number(amount) < 0)} onClick={() => void save()}><Check />{a.busy ? "Saving…" : target.request ? "Verify payment & approve" : trial ? "Save trial" : "Save allocation"}</Button></DialogContent></Dialog>;
}
function Features() {
  const rows = useQuery({ queryKey: ["features"], queryFn: fetchFeatures }); const a = useAdminAction();
  return <section><h2 className="text-2xl text-primary">Feature availability</h2><p className="mb-5 mt-2 text-sm text-muted-foreground">Changes apply to students on the app and website. Administrators retain access. Offline devices update on reconnect.</p><LoadState pending={rows.isPending} error={rows.error} /><div className="grid gap-x-8 sm:grid-cols-2">{rows.data?.map(f => <div key={f.key} className="flex items-center justify-between gap-4 border-b py-4"><div><Label htmlFor={`feature-${f.key}`} className="text-base text-primary">{f.label}</Label><p className="mt-1 text-xs text-muted-foreground">{f.enabled ? "Enabled for students" : "Disabled for students"}</p></div><Switch id={`feature-${f.key}`} checked={f.enabled} disabled={a.busy} onCheckedChange={enabled => void a.run(async () => { const { error } = await supabase.from("feature_settings").update({ enabled }).eq("key", f.key); if (error) throw error; }, `${f.label} ${enabled ? "enabled" : "disabled"}`)} /></div>)}</div><p className="mt-5 text-xs text-muted-foreground">Sign-in, account security, payment verification and the two-device limit cannot be switched off.</p></section>;
}
function Plans() {
  const rows = useQuery({ queryKey: ["admin", "plans"], queryFn: allPlans }); const [editing, setEditing] = useState<Plan | null>(null);
  return <section><h2 className="mb-4 text-2xl text-primary">Plans & pricing</h2><LoadState pending={rows.isPending} error={rows.error} /><div className="divide-y border-y">{rows.data?.map(p => <div key={p.id} className="flex flex-wrap items-center justify-between gap-4 py-5"><div><h3 className="font-semibold text-primary">{p.name} · {p.enabled ? "Visible" : "Hidden"}</h3><p className="text-sm text-muted-foreground">{money(p.price_year)} / year · {money(p.price_two_year)} / 2 years · {money(p.price_three_year ?? 0)} / 3 years</p><p className="mt-1 max-w-xl text-xs text-muted-foreground">{p.description}</p></div><Button variant="outline" onClick={() => setEditing(p)}><Pencil />Edit plan</Button></div>)}</div>{editing && <PlanEditor plan={editing} onClose={() => setEditing(null)} />}</section>;
}
function PlanEditor({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const coverage = useQuery({ queryKey: ["plan-subjects"], queryFn: fetchPlanSubjects }); const decks = useQuery({ queryKey: ["decks"], queryFn: fetchDecks });
  const [name, setName] = useState(plan.name); const [description, setDescription] = useState(plan.description); const [year, setYear] = useState(String(plan.price_year / 100)); const [two, setTwo] = useState(String(plan.price_two_year / 100)); const [original, setOriginal] = useState(String((plan.original_price_year ?? plan.price_year) / 100)); const [originalTwo, setOriginalTwo] = useState(String((plan.original_price_two_year ?? plan.price_two_year) / 100)); const [enabled, setEnabled] = useState(plan.enabled); const [subjects, setSubjects] = useState<string[] | null>(null); const a = useAdminAction();
  const [perks, setPerks] = useState(plan.perks.join("\n"));
  const [three, setThree] = useState(String((plan.price_three_year ?? 0) / 100));
  const [originalThree, setOriginalThree] = useState(plan.original_price_three_year === null ? "" : String(plan.original_price_three_year / 100));
  const selected = subjects ?? coverage.data?.filter(p => p.plan_id === plan.id).map(p => p.subject) ?? [];
  async function save() { const ok = await a.run(async () => { const { error } = await supabase.rpc("admin_save_plan_three_year", { _id: plan.id, _name: name, _description: description, _year: Math.round(Number(year) * 100), _two_year: Math.round(Number(two) * 100), _three_year: Math.round(Number(three) * 100), _original_year: Math.round(Number(original) * 100), _original_two_year: Math.round(Number(originalTwo) * 100), _original_three_year: Math.round(Number(originalThree === "" ? three : originalThree) * 100), _enabled: enabled, _subjects: selected, _perks: perks.split("\n").map(p => p.trim()).filter(Boolean) }); if (error) throw error; }, "Plan updated"); if (ok) onClose(); }
  return <Dialog open onOpenChange={o => !o && onClose()}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Edit {plan.name}</DialogTitle><DialogDescription>Coverage changes also affect existing subscribers to this plan.</DialogDescription></DialogHeader><Label htmlFor="plan-name">Plan name</Label><Input id="plan-name" value={name} maxLength={100} onChange={e => setName(e.target.value)} /><Label htmlFor="plan-description">Description</Label><Textarea id="plan-description" value={description} maxLength={1000} onChange={e => setDescription(e.target.value)} /><div className="grid grid-cols-2 gap-4">{[{ label: "1-year offer (₹)", value: year, set: setYear }, { label: "2-year offer (₹)", value: two, set: setTwo }, { label: "3-year offer (₹)", value: three, set: setThree }, { label: "1-year original (₹)", value: original, set: setOriginal }, { label: "2-year original (₹)", value: originalTwo, set: setOriginalTwo }, { label: "3-year original (₹), optional", value: originalThree, set: setOriginalThree }].map(f => <div key={f.label}><Label>{f.label}</Label><Input aria-label={f.label} className="mt-2" type="number" min={0} step="0.01" value={f.value} onChange={e => f.set(e.target.value)} /></div>)}</div><div className="flex justify-between"><Label htmlFor="plan-enabled">Available for purchase</Label><Switch id="plan-enabled" checked={enabled} onCheckedChange={setEnabled} /></div><div><Label htmlFor="plan-perks">Plan benefits (one per line)</Label><Textarea id="plan-perks" className="mt-2 min-h-40" value={perks} onChange={e => setPerks(e.target.value)} /></div><h3 className="font-semibold text-primary">Included subjects</h3><LoadState pending={decks.isPending || coverage.isPending} error={decks.error || coverage.error} /><div className="grid gap-3 sm:grid-cols-2">{decks.data?.filter(d => d.depth === 1).sort((a, b) => compareSubjects(a.subject, b.subject)).map(d => <label key={d.subject} className="flex items-center gap-2 text-sm"><Checkbox checked={selected.includes(d.subject)} onCheckedChange={v => setSubjects(v ? [...selected, d.subject] : selected.filter(s => s !== d.subject))} />{subjectLabel(d.subject)}</label>)}</div><Button disabled={a.busy || !selected.length || coverage.isPending} onClick={() => void save()}><Check />Save plan</Button></DialogContent></Dialog>;
}
function Coupons() {
  const rows = useQuery({ queryKey: ["admin", "coupons"], queryFn: fetchCoupons }); const a = useAdminAction(); const [code, setCode] = useState(""); const [percent, setPercent] = useState(10);
  return <section><h2 className="text-2xl text-primary">Coupons</h2><form className="my-5 flex flex-wrap items-end gap-3 border-b pb-6" onSubmit={e => { e.preventDefault(); void a.run(() => saveCoupon({ code, percent, enabled: true }), "Coupon saved"); }}><div><Label htmlFor="coupon-code">Code</Label><Input id="coupon-code" className="mt-2" value={code} maxLength={32} onChange={e => setCode(e.target.value.toUpperCase())} /></div><div><Label htmlFor="coupon-percent">Discount %</Label><Input id="coupon-percent" className="mt-2 w-28" type="number" min={1} max={100} value={percent} onChange={e => setPercent(Number(e.target.value))} /></div><Button type="submit" disabled={a.busy}><Plus />Create / update</Button></form><LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} /><div className="divide-y">{rows.data?.map(c => <div key={c.code} className="flex items-center justify-between gap-3 py-4"><div><p className="font-mono font-semibold text-primary">{c.code}</p><p className="text-sm text-muted-foreground">{c.percent}% off</p></div><div className="flex items-center gap-4"><Button variant="outline" size="icon" aria-label={`Edit ${c.code}`} onClick={() => { setCode(c.code); setPercent(c.percent); }}><Pencil /></Button><Switch aria-label={`Enable ${c.code}`} disabled={a.busy} checked={c.enabled} onCheckedChange={enabled => void a.run(() => saveCoupon({ ...c, enabled }), "Coupon updated")} /></div></div>)}</div></section>;
}
function Content() {
  const decks = useQuery({ queryKey: ["decks"], queryFn: fetchDecks }); const [subject, setSubject] = useState(""); const [search, setSearch] = useState(""); const term = useDeferredValue(search); const [offset, setOffset] = useState(0);
  const rows = useQuery({ queryKey: ["admin", "content", subject, term, offset], enabled: !!subject, queryFn: async () => { const { data, error } = await supabase.rpc("admin_bank_content", { _subject: subject, _search: term, _offset: offset }); if (error) throw error; return data ?? []; } });
  const [editing, setEditing] = useState<NonNullable<typeof rows.data>[number] | null>(null);
  return <section><h2 className="text-2xl text-primary">Q-bank content</h2><div className="my-5 flex flex-wrap gap-3"><select aria-label="Content subject" className="h-10 rounded-md border bg-background px-3 text-sm" value={subject} onChange={e => { setSubject(e.target.value); setOffset(0); }}><option value="">Choose a subject</option>{decks.data?.filter(d => d.depth === 1).sort((a, b) => compareSubjects(a.subject, b.subject)).map(d => <option key={d.subject} value={d.subject}>{subjectLabel(d.subject)}</option>)}</select><Input className="max-w-md" aria-label="Search question content" placeholder="Question ID, chapter or text" value={search} onChange={e => { setSearch(e.target.value); setOffset(0); }} /></div>{subject && <><LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} /><div className="divide-y border-y">{rows.data?.map(q => <div key={q.id} className="flex items-center justify-between gap-4 py-4"><div className="min-w-0"><p className="break-words text-sm font-medium text-primary">#{q.id} · {q.deck_path}</p><p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{q.stem.replace(/<[^>]*>/g, " ")}</p></div><Button variant="outline" className="shrink-0" onClick={() => setEditing(q)}><Pencil />Edit</Button></div>)}</div><PageButtons offset={offset} count={rows.data?.length ?? 0} size={20} change={setOffset} /></>}{editing && <QuestionEditor question={editing} onClose={() => setEditing(null)} />}</section>;
}
function QuestionEditor({ question, onClose }: { question: { id: number; stem: string; options: unknown; answer: string | null; explanation: string | null }; onClose: () => void }) {
  const [stem, setStem] = useState(question.stem); const [options, setOptions] = useState(JSON.stringify(question.options, null, 2)); const [answer, setAnswer] = useState(question.answer ?? ""); const [explanation, setExplanation] = useState(question.explanation ?? ""); const a = useAdminAction();
  async function save() { const ok = await a.run(async () => { const parsed: unknown = JSON.parse(options); if (!Array.isArray(parsed) || !parsed.every(o => typeof o === "string")) throw new Error("Options must be a JSON list of answer strings"); const { error } = await supabase.rpc("admin_save_question", { _id: question.id, _stem: stem, _options: parsed, _answer: answer, _explanation: explanation }); if (error) throw error; }, "Question updated"); if (ok) onClose(); }
  return <Dialog open onOpenChange={o => !o && onClose()}><DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-3xl"><DialogHeader><DialogTitle>Edit question #{question.id}</DialogTitle><DialogDescription>Existing image references and bank identifiers are preserved unless you edit the question text.</DialogDescription></DialogHeader>{[{ label: "Question (HTML)", value: stem, set: setStem }, { label: "Options (JSON list)", value: options, set: setOptions }, { label: "Correct answer letter (A–E)", value: answer, set: setAnswer }, { label: "Explanation (HTML)", value: explanation, set: setExplanation }].map(f => <div key={f.label}><Label>{f.label}</Label><Textarea aria-label={f.label} className="mt-2 min-h-24 font-mono text-xs" value={f.value} onChange={e => f.set(e.target.value)} /></div>)}<Button disabled={a.busy} onClick={() => void save()}><Check />Save question</Button></DialogContent></Dialog>;
}
function Audit() {
  const [offset, setOffset] = useState(0); const rows = useQuery({ queryKey: ["admin", "audit", offset], queryFn: async () => { const { data, error } = await supabase.from("admin_audit").select("*").order("created_at", { ascending: false }).range(offset, offset + 49); if (error) throw error; return data ?? []; } });
  return <section><h2 className="mb-4 text-2xl text-primary">Change history</h2><LoadState pending={rows.isPending} error={rows.error} empty={!rows.data?.length} /><div className="divide-y border-y">{rows.data?.map(r => <div key={r.id} className="flex flex-wrap justify-between gap-3 py-3 text-sm"><div><p className="font-medium text-primary">{r.action} · {r.entity.replaceAll("_", " ")}</p><p className="break-all text-xs text-muted-foreground">Record {r.record_key} · Admin {r.actor_id?.slice(0, 8) || "System"}</p><p className="text-xs text-muted-foreground">Changed: {Array.isArray(r.changed_fields) ? r.changed_fields.join(", ") : "—"}</p></div><time className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</time></div>)}</div><PageButtons offset={offset} count={rows.data?.length ?? 0} size={50} change={setOffset} /></section>;
}
