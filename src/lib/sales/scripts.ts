// Call scripts, objection library and message templates from Part 7 of the playbook.
// The database keeps edited versions (sales_scripts); these are version 0 defaults.
import type { ScriptRow } from "./types";

export interface ScriptBody {
  goal?: string;
  sections: { title: string; lines: string[] }[];
}
export interface ObjectionBody {
  tag: string;
  clarify: string;
  response: string;
  next: string;
}
export interface TemplateBody {
  text: string;
  when: string;
  approved?: boolean;
  subject?: string;
}

export interface SalesScript {
  key: string;
  kind: "script";
  title: string;
  situation: string;
  channel: string;
  status: "live" | "draft" | "archived";
  version: number;
  body: ScriptBody;
}
export interface SalesObjection {
  key: string;
  kind: "objection";
  title: string;
  situation: string;
  channel: string;
  status: "live" | "draft" | "archived";
  version: number;
  body: ObjectionBody;
}
export interface SalesTemplate {
  key: string;
  kind: "template";
  title: string;
  situation: string;
  channel: "whatsapp" | "sms" | "email";
  status: "live" | "draft" | "archived";
  version: number;
  body: TemplateBody;
}
export type Library = {
  scripts: SalesScript[];
  objections: SalesObjection[];
  templates: SalesTemplate[];
};

const s = (
  key: string,
  title: string,
  situation: string,
  goal: string,
  sections: [string, string[]][],
): SalesScript => ({
  key,
  kind: "script",
  title,
  situation,
  channel: "call",
  status: "live",
  version: 0,
  body: { goal, sections: sections.map(([t, lines]) => ({ title: t, lines })) },
});

export const DEFAULT_SCRIPTS: SalesScript[] = [
  s("welcome", "Script A · Welcome call", "Welcome", "Get the first session done. Do not sell.", [
    [
      "Open",
      [
        "Hi {{first_name}}, this is {{caller}} from Elixir. You started your free access {{trial_started}}. Do you have one minute?",
      ],
    ],
    [
      "Discover",
      [
        "Which exam are you preparing for, and when?",
        "Which subject do you find hardest to practise right now?",
      ],
    ],
    [
      "Value moment",
      [
        "Great. Try 20 questions in {{subject}} tonight. It takes about 15 minutes. I'll check in on {{day}} to see how it went.",
      ],
    ],
    [
      "Commitment",
      [
        "Can you set a daily target in the app so it reminds you? What number is realistic: 10, 20, 30?",
      ],
    ],
    [
      "Close",
      ["Perfect. If anything looks wrong in the app, reply to my WhatsApp here and I'll fix it."],
    ],
  ]),
  s(
    "activation",
    "Script B · Activation rescue",
    "Activation rescue",
    "Remove the reason they have not started. No price talk.",
    [
      [
        "Open",
        [
          "Hi {{first_name}}, {{caller}} from Elixir. I noticed you haven't had a chance to start yet. No problem, I just wanted to check nothing was blocking you. Got a minute?",
        ],
      ],
      [
        "Discover",
        ["What's getting in the way: time, not sure where to start, or something in the app?"],
      ],
      [
        "Fix",
        [
          'If time: "Try just 10 questions on the way to class."',
          "If where to start: recommend one subject for {{year}}.",
          "If app issue: log it and promise a fix by a date.",
        ],
      ],
      [
        "Close",
        [
          "Can you do 10 tonight? I'll WhatsApp you tomorrow with how you did compared with a typical first session.",
        ],
      ],
    ],
  ),
  s(
    "expiry",
    "Script C · Trial expiry call",
    "Trial expiry",
    "Convert. This is your highest-value call.",
    [
      [
        "Open",
        [
          "Hi {{first_name}}, {{caller}} from Elixir. Your trial ends {{day}}. Do you have a minute to talk about what happens next?",
        ],
      ],
      [
        "Discover",
        [
          "You've done {{questions_done}} questions at {{accuracy}}% so far. How has it been going?",
          "What's your plan for {{exam}} over the next few months? Are you able to practise daily right now?",
          "If {{weak_subject}} stays at {{weak_pct}}%, how does that affect your exam plan?",
          "If you could practise {{weak_subject}} every day with solutions, would that help?",
        ],
      ],
      [
        "Recommend",
        [
          "For {{year}}, {{plan_reco}} covers exactly what you're preparing. It's ₹{{price}} for a year, about ₹{{per_day}} a day. Your progress and bookmarks continue without a gap.",
        ],
      ],
      [
        "Close",
        [
          "Would you like me to send the payment link now, or would you rather finish your trial tomorrow and pay tomorrow evening?",
        ],
      ],
    ],
  ),
  s(
    "recovery",
    "Script D · Checkout recovery",
    "Checkout recovery",
    "Solve the friction, not re-sell. Call within the hour.",
    [
      [
        "Open",
        [
          "Hi {{first_name}}, {{caller}} from Elixir. I saw you were about to start {{plan}}. Did something go wrong at payment? I can help right now.",
        ],
      ],
      ["Diagnose", ["Was it the payment failing, the price, or you wanted to check with someone?"]],
      [
        "Fix",
        [
          "Payment failed: send a fresh pay-link and stay on the line.",
          "Price: use the Price objection card.",
          "Need approval: offer to speak to the parent (Script G).",
        ],
      ],
      [
        "Close",
        ["I've sent the link on WhatsApp. UPI takes under a minute. I'll wait while you do it."],
      ],
    ],
  ),
  s(
    "directory",
    "Script E · Directory lead (no trial yet)",
    "Directory cold call",
    "Offer the free access, not a plan.",
    [
      [
        "Open",
        [
          "Hi {{first_name}}, {{caller}} from Elixir. You signed up on {{signup_date}}. Quick question: are you using any question bank right now?",
        ],
      ],
      ["Discover", ["Which subject is most urgent for you this month?"]],
      [
        "Offer the trial",
        [
          "I can switch on {{trial_days}} days of full access for you so you can test it on {{subject}}. Shall I do that now?",
        ],
      ],
      ["Close", ["Done. Open the app and try 10 questions tonight. I'll message you tomorrow."]],
    ],
  ),
  s(
    "final_year",
    "Script F · Final-year or intern",
    "Final-year/Intern",
    "Sell the whole bank on exam urgency.",
    [
      [
        "Discover",
        [
          "When is your target exam, and how many hours a day are you giving it?",
          "Which subjects do you keep getting wrong?",
          "With {{months_left}} months left, how many questions can you realistically revise per week?",
        ],
      ],
      [
        "Recommend",
        [
          "For your stage the whole question bank (Panacea) makes sense, because preclinical, paraclinical and clinical subjects all appear. One subscription, one place, and your history stays together.",
        ],
      ],
      ["Close", ["Shall I send the Panacea link on WhatsApp now?"]],
    ],
  ),
  s(
    "parent",
    "Script G · Parent call",
    "Parent call",
    "Build trust, give the parent a clear reason.",
    [
      [
        "Open",
        [
          "Namaste, I'm {{caller}} from Elixir, a question bank for medical students. {{first_name}} asked me to explain. Do you have two minutes?",
        ],
      ],
      [
        "Explain",
        [
          "It's a yearly plan with no hidden charges. [State renewal and refund terms exactly as they are for Elixir.]",
          "{{first_name}} has already used it for {{days}} days and attempted {{questions_done}} questions.",
        ],
      ],
      ["Reassure", ["Payment is by UPI or card through a standard gateway. You'll get a receipt."]],
      [
        "Close",
        ["If you're comfortable, I'll send the link to {{first_name}} to complete the payment."],
      ],
    ],
  ),
  s(
    "renewal",
    "Renewal call",
    "Renewal",
    "Keep the student without a gap. Lead with their progress.",
    [
      [
        "Open",
        [
          "Hi {{first_name}}, {{caller}} from Elixir. Your {{plan}} runs until {{end_date}}. Got a minute to look at how your year went?",
        ],
      ],
      [
        "Value moment",
        [
          "You've done {{questions_done}} questions at {{accuracy}}%. Your strongest subject is {{best}}.",
        ],
      ],
      [
        "Recommend",
        ["Renewing now keeps your history, bookmarks and streak in one place for {{exam}}."],
      ],
      ["Close", ["Shall I send the renewal link now so there is no gap?"]],
    ],
  ),
];

const o = (
  key: string,
  tag: string,
  title: string,
  clarify: string,
  response: string,
  next: string,
): SalesObjection => ({
  key,
  kind: "objection",
  title,
  situation: tag,
  channel: "call",
  status: "live",
  version: 0,
  body: { tag, clarify, response, next },
});

export const DEFAULT_OBJECTIONS: SalesObjection[] = [
  o(
    "obj_price",
    "Price",
    '"It\'s too expensive"',
    "Compared with what? Is it the total, or paying all at once?",
    "I understand. Per day it works out to ₹{{per_day}}. If the plan fits your year, you're only paying for what you need. Would a shorter or smaller plan fit better?",
    "Offer the right-sized plan, a pay-later date, or the trial-expiry offer.",
  ),
  o(
    "obj_competitor",
    "Competitor",
    '"I use Marrow / PrepLadder"',
    "What do you use it for: videos, tests or the question bank?",
    "Many students keep a video course and add a focused question bank for daily practice. Elixir is a question bank, so it complements those. Would you like to test it on one subject?",
    "Offer an extension of the trial for a side-by-side week.",
  ),
  o(
    "obj_not_used",
    "Not using it",
    '"I haven\'t used it much"',
    "What got in the way?",
    "That's common in the first week. {{questions_done}} so far is a start. If you did 15 a day, in 2 weeks that's 210. Can we set 15 a day?",
    "Extend trial 3 to 7 days (one-time) with a daily target.",
  ),
  o(
    "obj_think",
    "Timing",
    '"Let me think about it"',
    "Of course. What exactly would you like to think about: the price, the content, or something else?",
    "Treat it as a hidden objection; surface it, answer it, then ask for the decision date.",
    "Fix a callback with date and time. Never leave it open.",
  ),
  o(
    "obj_parents",
    "Parent decision",
    '"I\'ll ask my parents"',
    "Absolutely. Would it help if I explained it to them, or sent you a short summary to forward?",
    "Offer Script G and a one-message summary with plan, price, validity, refund terms.",
    "Callback in 24 to 48h.",
  ),
  o(
    "obj_later",
    "Timing",
    '"I\'ll buy later / near the exam"',
    "What changes by then?",
    "The sooner you start, the more you revise before the exam. If the price changes, you'd pay the new one.",
    "Lock in with the expiry-week offer.",
  ),
  o(
    "obj_quality",
    "Trust",
    '"Not sure about quality"',
    "What would you want to see to be confident?",
    "Show a sample, accuracy stats on their attempts, a student from their college using it.",
    "Offer a 20-question challenge on their weak subject.",
  ),
  o(
    "obj_one_subject",
    "Content gap",
    '"I only need one subject"',
    "Which?",
    "Recommend the smaller plan that covers it. Don't oversell.",
    "Plan fit; upgrade path later.",
  ),
  o(
    "obj_payment",
    "Payment issue",
    '"Payment failed / can\'t pay now"',
    "Which method did you use?",
    "Send a fresh link, suggest UPI; offer to wait on the line.",
    "Stay on the call until it clears; else callback in 2h.",
  ),
  o(
    "obj_refund",
    "Trust",
    '"Is there a refund?"',
    "—",
    "State your actual refund policy exactly. Do not promise what you cannot do.",
    "Send the policy in writing.",
  ),
  o(
    "obj_trust",
    "Trust",
    '"Why should I trust a new app?"',
    "What would help you trust it?",
    "Be open: you are new; the trial removes risk; show the team and college affiliation.",
    "Offer a short intro call or demo.",
  ),
  o(
    "obj_silence",
    "Other",
    'Silence / "hmm"',
    "What's on your mind?",
    "Wait four seconds. Silence is information.",
    "Ask one specific question.",
  ),
];

const t = (
  key: string,
  title: string,
  when: string,
  text: string,
  channel: "whatsapp" | "sms" | "email" = "whatsapp",
): SalesTemplate => ({
  key,
  kind: "template",
  title,
  situation: when,
  channel,
  status: "live",
  version: 0,
  body: { text, when, approved: true },
});

export const DEFAULT_TEMPLATES: SalesTemplate[] = [
  t(
    "missed_you",
    "Missed you",
    "After 3 unanswered calls",
    "Hi {{first_name}}, {{caller}} from Elixir. I tried calling about your free access. When is a good time to talk? Reply with a time and I'll call.",
  ),
  t(
    "welcome",
    "Welcome",
    "Trial approved",
    "Welcome to Elixir, {{first_name}}. Your {{trial_days}} days of full access are on. Try 20 questions in {{subject}} today. I'm {{caller}}; message here if you need help.",
  ),
  t(
    "day3_nudge",
    "Day 3 nudge",
    "Trial day 3, usage low",
    "Hi {{first_name}}, 10 questions takes 7 minutes. Want a {{subject}} set picked for you?",
  ),
  t(
    "halfway",
    "Halfway progress",
    "Trial day 7",
    "Halfway through your trial, {{first_name}}: {{questions_done}} questions, {{accuracy}}% correct. Your best subject is {{best}}. Want to attack {{weak_subject}} next?",
  ),
  t(
    "plan_fit",
    "Plan fit",
    "Trial day 9–11, active",
    "{{first_name}}, for {{year}} most students pick {{plan_reco}}: everything you're practising now, ₹{{price}} for a year (about ₹{{per_day}} a day). Want me to hold your progress for you?",
  ),
  t(
    "expiry_48h",
    "48-hour expiry",
    "Trial ends in 2 days",
    "{{first_name}}, your Elixir access ends {{day}}. Your {{questions_done}} questions and bookmarks stay if you continue. {{plan_reco}} is ₹{{price}}/year. Pay link: {{link}}",
  ),
  t(
    "last_day",
    "Last-day expiry",
    "Day of expiry",
    "Last day of your trial. Want one extra day to finish what you started? Reply YES and I'll add it.",
  ),
  t(
    "payment_help",
    "Payment help",
    "Checkout failed",
    "Hi {{first_name}}, your payment didn't go through. Here's a fresh link: {{link}}. UPI works fastest. Need help? Reply here.",
  ),
  t(
    "parent_summary",
    "Parent summary",
    "Parent decision",
    "Summary to share: Elixir {{plan}}, ₹{{price}} for {{validity}}, covers {{coverage}}. Payment via Cashfree (UPI or card) with a receipt. Billing or refund questions: elixir@nirmayacare.com.",
  ),
  t(
    "win_back",
    "Win-back",
    "Trial expired, 7 days later",
    "Hi {{first_name}}, your Elixir progress is saved. Want to pick up {{subject}} where you left off? Reply here and I'll help.",
  ),
  t(
    "thank_you",
    "Thank you + onboarding",
    "After payment",
    "Thank you {{first_name}}! You're on {{plan}} until {{end_date}}. Your first goal: 20 questions a day. I'll check in on {{day}}.",
  ),
  t(
    "referral_ask",
    "Referral ask",
    "Day 30 after payment",
    "Hi {{first_name}}, glad Elixir is helping. Know a friend preparing too? Share your code {{referral_code}}: when they join a plan you both get {{reward}} free.",
  ),
  t(
    "renewal_thanks",
    "Renewal: thank you",
    "60 days before end",
    "Hi {{first_name}}, thanks for a year with Elixir! You've done {{questions_done}} questions. Your plan runs until {{end_date}}.",
  ),
  t(
    "renewal_value",
    "Renewal: value summary",
    "45 days before end",
    "{{first_name}}, your year so far: {{questions_done}} questions, {{accuracy}}% correct, best subject {{best}}. Renewing keeps it all together for {{exam}}.",
  ),
  t(
    "renewal_offer",
    "Renewal: offer",
    "30 days before end",
    "{{first_name}}, your {{plan}} ends {{end_date}}. Renew now and keep your history without a gap: {{link}}",
  ),
  t(
    "nurture",
    "Monthly nurture",
    "Not now / lost",
    "Hi {{first_name}}, a quick one from Elixir: 10 {{subject}} questions a day adds up to 300 a month. Your account is still here whenever you want it.",
  ),
  t(
    "expiry_sms",
    "48-hour expiry (SMS)",
    "Trial ends in 2 days",
    "Elixir: {{first_name}}, your access ends {{day}}. Continue with {{plan_reco}} at Rs {{price}}/yr: {{link}} Reply STOP to opt out.",
    "sms",
  ),
  t(
    "expiry_email",
    "48-hour expiry (email)",
    "Trial ends in 2 days",
    "Hi {{first_name}},\n\nYour Elixir trial ends {{day}}. You've done {{questions_done}} questions so far, and everything stays if you continue.\n\n{{plan_reco}} is ₹{{price}} for a year: {{link}}\n\n{{caller}}, Elixir",
    "email",
  ),
];

export const DEFAULT_LIBRARY: Library = {
  scripts: DEFAULT_SCRIPTS,
  objections: DEFAULT_OBJECTIONS,
  templates: DEFAULT_TEMPLATES,
};

/** Latest saved version per key wins over the built-in default; archived keys disappear. */
export function buildLibrary(rows: ScriptRow[]): Library {
  const latest = new Map<string, ScriptRow>();
  for (const r of rows) {
    const cur = latest.get(r.key);
    if (!cur || r.version > cur.version) latest.set(r.key, r);
  }
  const pick = <T extends { key: string }>(defaults: T[], kind: ScriptRow["kind"]): T[] => {
    const out = defaults.map((d) => {
      const row = latest.get(d.key);
      return row && row.kind === kind
        ? ({
            ...d,
            title: row.title,
            situation: row.situation ?? (d as unknown as { situation: string }).situation,
            channel: row.channel ?? (d as unknown as { channel: string }).channel,
            status: row.status,
            version: row.version,
            body: row.body,
          } as T)
        : d;
    });
    for (const row of latest.values()) {
      if (row.kind !== kind || defaults.some((d) => d.key === row.key)) continue;
      out.push({
        key: row.key,
        kind,
        title: row.title,
        situation: row.situation ?? "",
        channel: row.channel ?? "call",
        status: row.status,
        version: row.version,
        body: row.body,
      } as unknown as T);
    }
    return out.filter((x) => (x as unknown as { status: string }).status !== "archived");
  };
  return {
    scripts: pick(DEFAULT_SCRIPTS, "script"),
    objections: pick(DEFAULT_OBJECTIONS, "objection"),
    templates: pick(DEFAULT_TEMPLATES, "template"),
  };
}

export const VARIABLES = [
  "first_name",
  "caller",
  "year",
  "college",
  "exam",
  "trial_day",
  "trial_days",
  "days_left",
  "day",
  "questions_done",
  "accuracy",
  "subject",
  "best",
  "weak_subject",
  "weak_pct",
  "plan",
  "plan_reco",
  "price",
  "per_day",
  "link",
  "end_date",
  "signup_date",
  "months_left",
  "referral_code",
  "reward",
  "validity",
  "coverage",
  "days",
  "trial_started",
] as const;
