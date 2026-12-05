// What happens after a call is logged: the 3-2-1 attempt cadence and the automatic next step per disposition.
import type { Lead } from "./types";
import type { SalesConfig, Disposition } from "./config";
import { DEFAULT_CONFIG } from "./config";

const IST_OFFSET = 330 * 60_000;
export function istParts(ms: number) {
  const d = new Date(ms + IST_OFFSET);
  return {
    y: d.getUTCFullYear(),
    m: d.getUTCMonth(),
    d: d.getUTCDate(),
    h: d.getUTCHours(),
    min: d.getUTCMinutes(),
    dow: d.getUTCDay(),
  };
}
export function istDate(y: number, m: number, d: number, h: number, min = 0) {
  return new Date(Date.UTC(y, m, d, h, min) - IST_OFFSET);
}
/** Move a time into calling hours (default 09:00–21:00 IST). */
export function clampToCallingHours(at: Date, cfg: SalesConfig = DEFAULT_CONFIG): Date {
  const p = istParts(at.getTime());
  if (p.h < cfg.compliance.callingStartHour)
    return istDate(p.y, p.m, p.d, cfg.compliance.callingStartHour);
  if (p.h >= cfg.compliance.callingEndHour)
    return istDate(p.y, p.m, p.d + 1, cfg.compliance.callingStartHour);
  return at;
}
export function withinCallingHours(ms: number, cfg: SalesConfig = DEFAULT_CONFIG) {
  const h = istParts(ms).h;
  return h >= cfg.compliance.callingStartHour && h < cfg.compliance.callingEndHour;
}

export interface PlannedTask {
  kind: string;
  title: string;
  due_at: string;
  channel: "call" | "whatsapp" | "sms" | "email";
  purpose?: string | undefined;
  template_key?: string | undefined;
  script_key?: string | undefined;
  priority?: string | undefined;
  notes?: string | undefined;
}
export interface OutcomePlan {
  tasks: PlannedTask[];
  lead_patch: Record<string, unknown>;
  summary: string;
  needs: { callback?: boolean; lostReason?: boolean };
  suggest?: "payment_link" | "missed_you" | "parent_script";
}

/** Next attempt after an unanswered call (3-2-1 cadence). */
export function nextAttemptTime(
  now: number,
  cfg: SalesConfig = DEFAULT_CONFIG,
  lastCallMs?: number | null,
): Date {
  const p = istParts(now);
  const eveningMid = cfg.cadence.eveningStartHour;
  if (p.h < 17) return istDate(p.y, p.m, p.d, eveningMid, 30);
  // Called in the evening (or late): next day at the other time of day.
  const prevEvening = lastCallMs ? istParts(lastCallMs).h >= 17 : true;
  return prevEvening
    ? istDate(p.y, p.m, p.d + 1, 10, 30)
    : istDate(p.y, p.m, p.d + 1, eveningMid, 30);
}

export function planOutcome(input: {
  disposition: Disposition;
  lead: Lead;
  cfg?: SalesConfig;
  now?: number;
  callbackAt?: string | null;
  callbackPurpose?: string | null;
  callbackChannel?: "call" | "whatsapp";
  lostReason?: string | null;
}): OutcomePlan {
  const cfg = input.cfg ?? DEFAULT_CONFIG;
  const now = input.now ?? Date.now();
  const { lead } = input;
  const c = cfg.cadence;
  const iso = (d: Date) => clampToCallingHours(d, cfg).toISOString();
  const callback = input.callbackAt ? new Date(input.callbackAt) : null;
  const purpose = input.callbackPurpose ?? undefined;
  const cbTask = (title: string, kind = "callback"): PlannedTask[] =>
    callback
      ? [
          {
            kind: purpose === "Update" ? "update" : kind,
            title: purpose ? `${title}: ${purpose}` : title,
            due_at: callback.toISOString(),
            channel: input.callbackChannel ?? "call",
            purpose,
            priority: "P0",
          },
        ]
      : [];

  switch (input.disposition) {
    case "not_picked":
    case "switched_off":
    case "busy": {
      const attempts = lead.contact.calls30 + 1;
      const streak = lead.contact.unanswered_streak + 1;
      if (attempts >= c.maxAttempts30d) {
        const until = new Date(now + c.parkDays * 86400_000);
        return {
          tasks: [],
          lead_patch: { board_bucket: "not_picked", parked_until: until.toISOString() },
          summary: `${attempts} attempts in 30 days without contact: parked for ${c.parkDays} days.`,
          needs: {},
        };
      }
      if (streak >= c.unansweredBeforeWhatsApp) {
        return {
          tasks: [
            {
              kind: "whatsapp",
              title: 'Send "Missed you"',
              due_at: new Date(now).toISOString(),
              channel: "whatsapp",
              template_key: "missed_you",
              priority: "P1",
            },
            {
              kind: "call",
              title: `Call attempt ${attempts + 1} after the pause`,
              due_at: iso(new Date(now + c.pauseDaysAfterWhatsApp * 86400_000)),
              channel: "call",
              priority: "P2",
            },
          ],
          lead_patch: { board_bucket: "not_picked" },
          summary: `${streak} unanswered in a row: send "Missed you" on WhatsApp and pause calls for ${c.pauseDaysAfterWhatsApp} days.`,
          needs: {},
          suggest: "missed_you",
        };
      }
      const due =
        input.disposition === "busy"
          ? new Date(now + c.busyRetryHours * 3600_000)
          : input.disposition === "switched_off"
            ? (() => {
                const p = istParts(now);
                return istDate(p.y, p.m, p.d + 1, p.h >= 17 ? 10 : c.eveningStartHour, 30);
              })()
            : nextAttemptTime(
                now,
                cfg,
                lead.contact.last_call_at ? Date.parse(lead.contact.last_call_at) : null,
              );
      return {
        tasks: [
          {
            kind: "call",
            title: `Call attempt ${attempts + 1} of ${c.maxAttempts30d}`,
            due_at: iso(due),
            channel: "call",
            priority: "P1",
          },
        ],
        lead_patch: { board_bucket: "not_picked" },
        summary: `Next attempt ${new Date(iso(due)).toLocaleString("en-IN", { weekday: "short", hour: "numeric", minute: "2-digit" })}.`,
        needs: {},
      };
    }
    case "spoke_interested":
      return {
        tasks: [
          {
            kind: "follow_up",
            title: "Follow up on the payment link",
            due_at: iso(new Date(now + c.interestedFollowUpHours * 3600_000)),
            channel: "call",
            purpose: "Offer",
            priority: "P1",
          },
          ...cbTask("Callback"),
        ],
        lead_patch: { board_bucket: "interested" },
        summary: "Send the payment link now; follow-up in 24h.",
        needs: {},
        suggest: "payment_link",
      };
    case "spoke_will_buy":
      return {
        tasks: [
          {
            kind: "follow_up",
            title: "Check the payment went through",
            due_at: iso(new Date(now + 2 * 3600_000)),
            channel: "call",
            purpose: "Payment help",
            priority: "P0",
          },
        ],
        lead_patch: { board_bucket: "offer_sent" },
        summary: "Send the payment link and watch for the payment. Recovery starts if it fails.",
        needs: {},
        suggest: "payment_link",
      };
    case "spoke_needs_time":
      return {
        tasks: cbTask("Callback"),
        lead_patch: { board_bucket: "needs_time" },
        summary: "Callback at the agreed time.",
        needs: { callback: true },
      };
    case "spoke_wrong_time":
      return {
        tasks: cbTask("Callback (asked to call later)"),
        lead_patch: {},
        summary: "Callback at the time they asked for.",
        needs: { callback: true },
      };
    case "spoke_not_interested":
      return {
        tasks: [],
        lead_patch: { board_bucket: "lost", lost_reason: input.lostReason ?? null },
        summary: "Moved to Lost. Nurture messages start after 30 days.",
        needs: { lostReason: true },
      };
    case "parent_answered":
      return {
        tasks: callback
          ? cbTask("Call the student back")
          : [
              {
                kind: "callback",
                title: "Call the student back",
                due_at: iso(new Date(now + 24 * 3600_000)),
                channel: "call",
                purpose: "Parent call",
                priority: "P1",
              },
            ],
        lead_patch: { decision_maker: "parents" },
        summary: "Parent answered: send the parent summary and call the student back.",
        needs: {},
        suggest: "parent_script",
      };
    case "wrong_number":
    case "number_invalid":
      return {
        tasks: [],
        lead_patch: { phone_invalid: true },
        summary: "Phone marked invalid: the lead moves to Needs phone.",
        needs: {},
      };
    case "do_not_contact":
      return {
        tasks: [],
        lead_patch: { do_not_contact: true },
        summary: "Do Not Contact: every future call and message is stopped.",
        needs: {},
      };
  }
}
