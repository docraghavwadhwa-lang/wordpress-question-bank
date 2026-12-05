import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import type { SalesRole } from "@/lib/sales/types";
import {
  DEFAULT_CONFIG,
  WEIGHT_LABELS,
  type SalesConfig,
  type ScoringWeights,
} from "@/lib/sales/config";
import { runRulesNow, saveConfig, saveTeamMember } from "@/lib/sales/api";
import { Loading, Section, Select, useSales, useSalesAction } from "./shared";

const CADENCE_LABELS: Record<string, string> = {
  welcome: "Welcome call within 24h of a trial",
  activation: "Activation rescue (low usage by day 3–5)",
  expiry: "Expiry calls (5 days, 48h, last day)",
  recovery: "Checkout recovery within 60 min",
  winback: "Win-back after trial ends",
  post_purchase: "Thank-you and referral ask after purchase",
  renewal: "Renewal 60/30/7 days before end",
  nurture: "Nurture messages for P3 and Lost",
};

export function SalesSettings({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const action = useSalesAction();
  const [cfg, setCfg] = useState<SalesConfig>(ctx.cfg);
  useEffect(() => setCfg(ctx.cfg), [ctx.cfg]);
  const num = (v: string) => Number(v.replace(/[^\d-]/g, "")) || 0;
  const set = <K extends keyof SalesConfig>(k: K, v: Partial<SalesConfig[K]>) =>
    setCfg({ ...cfg, [k]: { ...cfg[k], ...v } });
  const families = Array.from(new Set(Object.values(WEIGHT_LABELS).map((w) => w.family)));
  if (role !== "admin")
    return (
      <p className="p-6 text-sm text-muted-foreground">Only admins can change sales settings.</p>
    );
  const NumField = ({
    label,
    value,
    onChange,
    suffix,
  }: {
    label: string;
    value: number;
    onChange: (n: number) => void;
    suffix?: string;
  }) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <span className="flex items-center gap-1">
        <Input
          className="h-8 w-20 text-right"
          inputMode="numeric"
          value={String(value)}
          onChange={(e) => onChange(num(e.target.value))}
        />
        {suffix && <span className="text-xs text-muted-foreground">{suffix}</span>}
      </span>
    </label>
  );
  return (
    <Loading q={ctx.config}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Sales settings</h1>
            <p className="text-sm text-muted-foreground">
              Team, priority scoring, call cadence and guardrails. Changes apply to every caller
              straight away.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setCfg(DEFAULT_CONFIG)}>
              Reset to playbook defaults
            </Button>
            <Button
              disabled={action.busy}
              onClick={() => void action.run(() => saveConfig(cfg), "Settings saved")}
            >
              Save settings
            </Button>
          </div>
        </div>
        <Team />
        <Section title="Priority tiers">
          <div className="grid gap-3 sm:grid-cols-3">
            <NumField
              label="P0 Hot from"
              value={cfg.scoring.p0}
              onChange={(n) => set("scoring", { p0: n })}
              suffix="pts"
            />
            <NumField
              label="P1 Today from"
              value={cfg.scoring.p1}
              onChange={(n) => set("scoring", { p1: n })}
              suffix="pts"
            />
            <NumField
              label="P2 This week from"
              value={cfg.scoring.p2}
              onChange={(n) => set("scoring", { p2: n })}
              suffix="pts"
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Hard rules always win: checkout in 24h, failed payment in 72h, trial ending in 48h and
            callbacks due are P0 regardless of points.
          </p>
        </Section>
        <Section title="Score weights">
          <div className="grid gap-6 md:grid-cols-2">
            {families.map((fam) => (
              <div key={fam} className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">
                  {fam}
                </p>
                {(Object.keys(WEIGHT_LABELS) as (keyof ScoringWeights)[])
                  .filter((k) => WEIGHT_LABELS[k].family === fam)
                  .map((k) => (
                    <NumField
                      key={k}
                      label={WEIGHT_LABELS[k].label}
                      value={cfg.scoring.weights[k]}
                      onChange={(n) =>
                        set("scoring", { weights: { ...cfg.scoring.weights, [k]: n } })
                      }
                    />
                  ))}
              </div>
            ))}
          </div>
        </Section>
        <div className="grid gap-6 lg:grid-cols-2">
          <Section title="Call cadence (3-2-1)">
            <div className="space-y-2">
              <NumField
                label="Max calls per lead in 30 days"
                value={cfg.cadence.maxAttempts30d}
                onChange={(n) => set("cadence", { maxAttempts30d: n })}
              />
              <NumField
                label="Unanswered calls before WhatsApp"
                value={cfg.cadence.unansweredBeforeWhatsApp}
                onChange={(n) => set("cadence", { unansweredBeforeWhatsApp: n })}
              />
              <NumField
                label="Pause after WhatsApp"
                value={cfg.cadence.pauseDaysAfterWhatsApp}
                onChange={(n) => set("cadence", { pauseDaysAfterWhatsApp: n })}
                suffix="days"
              />
              <NumField
                label="Park after max attempts"
                value={cfg.cadence.parkDays}
                onChange={(n) => set("cadence", { parkDays: n })}
                suffix="days"
              />
              <NumField
                label="Evening retry from"
                value={cfg.cadence.eveningStartHour}
                onChange={(n) => set("cadence", { eveningStartHour: n })}
                suffix=":00"
              />
              <NumField
                label="Busy: retry after"
                value={cfg.cadence.busyRetryHours}
                onChange={(n) => set("cadence", { busyRetryHours: n })}
                suffix="hours"
              />
              <NumField
                label="Interested: follow up after"
                value={cfg.cadence.interestedFollowUpHours}
                onChange={(n) => set("cadence", { interestedFollowUpHours: n })}
                suffix="hours"
              />
            </div>
          </Section>
          <Section title="Automatic tasks">
            <div className="space-y-2">
              {Object.keys(CADENCE_LABELS).map((k) => (
                <label key={k} className="flex items-center justify-between gap-3 text-sm">
                  <span>{CADENCE_LABELS[k]}</span>
                  <Switch
                    checked={cfg.cadences[k]?.enabled ?? true}
                    onCheckedChange={(v) =>
                      setCfg({ ...cfg, cadences: { ...cfg.cadences, [k]: { enabled: v } } })
                    }
                  />
                </label>
              ))}
            </div>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              disabled={action.busy}
              onClick={() =>
                void action.run(async () => {
                  const r = await runRulesNow();
                  return r;
                }, "Rules ran: queues refreshed")
              }
            >
              Run rules now
            </Button>
            <p className="mt-2 text-xs text-muted-foreground">
              Rules also run every 10 minutes; calls are only scheduled inside calling hours.
            </p>
          </Section>
          <Section title="Compliance and alerts">
            <div className="space-y-2">
              <NumField
                label="Calling hours start"
                value={cfg.compliance.callingStartHour}
                onChange={(n) => set("compliance", { callingStartHour: n })}
                suffix=":00"
              />
              <NumField
                label="Calling hours end"
                value={cfg.compliance.callingEndHour}
                onChange={(n) => set("compliance", { callingEndHour: n })}
                suffix=":00"
              />
              <label className="flex items-center justify-between text-sm">
                Only call students with recorded consent
                <Switch
                  checked={cfg.compliance.requireConsent}
                  onCheckedChange={(v) => set("compliance", { requireConsent: v })}
                />
              </label>
              <label className="flex items-center justify-between text-sm">
                Alerts to the team (P0, overdue callbacks, digests)
                <Switch
                  checked={cfg.alerts.enabled}
                  onCheckedChange={(v) => set("alerts", { enabled: v })}
                />
              </label>
              <NumField
                label="Quiet hours from"
                value={cfg.alerts.quietStartHour}
                onChange={(n) => set("alerts", { quietStartHour: n })}
                suffix=":00"
              />
              <NumField
                label="Quiet hours until"
                value={cfg.alerts.quietEndHour}
                onChange={(n) => set("alerts", { quietEndHour: n })}
                suffix=":00"
              />
            </div>
          </Section>
          <Section title="Trials, pricing page and referrals">
            <div className="space-y-2">
              <NumField
                label="Trial length"
                value={cfg.trial.lengthDays}
                onChange={(n) => set("trial", { lengthDays: n })}
                suffix="days"
              />
              <NumField
                label="Activation risk below"
                value={cfg.trial.activationThreshold}
                onChange={(n) => set("trial", { activationThreshold: n })}
                suffix="questions"
              />
              <NumField
                label="Extension min"
                value={cfg.trial.extensionMinDays}
                onChange={(n) => set("trial", { extensionMinDays: n })}
                suffix="days"
              />
              <NumField
                label="Extension max"
                value={cfg.trial.extensionMaxDays}
                onChange={(n) => set("trial", { extensionMaxDays: n })}
                suffix="days"
              />
              <NumField
                label="Panacea 1-year floor"
                value={cfg.pricing.panaceaFloorPaise / 100}
                onChange={(n) => set("pricing", { panaceaFloorPaise: n * 100 })}
                suffix="₹"
              />
              <NumField
                label="No offer below"
                value={cfg.pricing.minPercentOfList}
                onChange={(n) => set("pricing", { minPercentOfList: n })}
                suffix="% of list"
              />
              <NumField
                label="College social proof from"
                value={cfg.pricing.socialProofMin}
                onChange={(n) => set("pricing", { socialProofMin: n })}
                suffix="paying"
              />
              <label className="flex items-center justify-between text-sm">
                Recommend a plan by study year
                <Switch
                  checked={cfg.pricing.showYearRecommendation}
                  onCheckedChange={(v) => set("pricing", { showYearRecommendation: v })}
                />
              </label>
              <label className="flex items-center justify-between text-sm">
                Trial countdown on the plans page
                <Switch
                  checked={cfg.pricing.showTrialCountdown}
                  onCheckedChange={(v) => set("pricing", { showTrialCountdown: v })}
                />
              </label>
              <label className="flex items-center justify-between text-sm">
                Ask the 4-question price survey
                <Switch
                  checked={cfg.pricing.surveyEnabled}
                  onCheckedChange={(v) => set("pricing", { surveyEnabled: v })}
                />
              </label>
              <NumField
                label="Referral reward"
                value={cfg.referral.rewardMonths}
                onChange={(n) => set("referral", { rewardMonths: n })}
                suffix="months"
              />
            </div>
          </Section>
        </div>
      </div>
    </Loading>
  );
}

function Team() {
  const ctx = useSales();
  const action = useSalesAction();
  const [m, setM] = useState({
    email: "",
    name: "",
    role: "caller",
    target: "40",
    start: "10",
    end: "20",
  });
  return (
    <Section title="Sales team">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th className="py-1">Name</th>
            <th>Email</th>
            <th>Role</th>
            <th>Daily calls</th>
            <th>Hours</th>
            <th>Active</th>
          </tr>
        </thead>
        <tbody>
          {(ctx.team.data ?? []).map((t) => (
            <tr key={t.user_id} className="border-t">
              <td className="py-1.5">{t.name}</td>
              <td className="text-xs">{t.email}</td>
              <td>
                <Select
                  label="Role"
                  value={t.role}
                  onChange={(v) =>
                    void action.run(
                      () =>
                        saveTeamMember({
                          email: t.email,
                          role: v,
                          name: t.name,
                          target: t.daily_call_target,
                          hours: t.working_hours,
                          active: t.active,
                        }),
                      "Role updated",
                    )
                  }
                  className="h-8 text-xs"
                >
                  <option value="admin">Admin</option>
                  <option value="caller">Caller</option>
                  <option value="viewer">Viewer</option>
                </Select>
                {t.implicit_admin && (
                  <span className="ml-1 text-[10px] text-muted-foreground">(site admin)</span>
                )}
              </td>
              <td>{t.daily_call_target}</td>
              <td className="text-xs">
                {t.working_hours.start ?? 10}:00–{t.working_hours.end ?? 20}:00
              </td>
              <td>
                <Switch
                  checked={t.active}
                  onCheckedChange={(v) =>
                    void action.run(
                      () =>
                        saveTeamMember({
                          email: t.email,
                          role: t.role,
                          name: t.name,
                          target: t.daily_call_target,
                          hours: t.working_hours,
                          active: v,
                        }),
                      v ? "Activated" : "Deactivated",
                    )
                  }
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-4 grid gap-2 sm:grid-cols-7">
        <div className="sm:col-span-2">
          <Label className="text-xs">Email of their Elixir account</Label>
          <Input value={m.email} onChange={(e) => setM({ ...m, email: e.target.value })} />
        </div>
        <div>
          <Label className="text-xs">Name</Label>
          <Input value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} />
        </div>
        <div>
          <Label className="text-xs">Role</Label>
          <Select value={m.role} onChange={(v) => setM({ ...m, role: v })} className="w-full">
            <option value="caller">Caller</option>
            <option value="viewer">Viewer</option>
            <option value="admin">Admin</option>
          </Select>
        </div>
        <div>
          <Label className="text-xs">Daily calls</Label>
          <Input
            value={m.target}
            onChange={(e) => setM({ ...m, target: e.target.value.replace(/\D/g, "") })}
          />
        </div>
        <div>
          <Label className="text-xs">Hours</Label>
          <div className="flex gap-1">
            <Input
              value={m.start}
              onChange={(e) => setM({ ...m, start: e.target.value.replace(/\D/g, "") })}
            />
            <Input
              value={m.end}
              onChange={(e) => setM({ ...m, end: e.target.value.replace(/\D/g, "") })}
            />
          </div>
        </div>
        <div className="flex items-end">
          <Button
            className="w-full"
            disabled={!m.email.includes("@") || action.busy}
            onClick={() =>
              void action
                .run(
                  () =>
                    saveTeamMember({
                      email: m.email,
                      role: m.role,
                      name: m.name,
                      target: Number(m.target) || 40,
                      hours: { start: Number(m.start) || 10, end: Number(m.end) || 20 },
                      active: true,
                    }),
                  "Added to the team",
                )
                .then((id) => {
                  if (id) setM({ ...m, email: "", name: "" });
                })
            }
          >
            Add
          </Button>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Callers see only Sales, their own leads and unassigned ones, and can't change prices or
        offers. Viewers see reports and exports with phone numbers masked.
      </p>
    </Section>
  );
}
