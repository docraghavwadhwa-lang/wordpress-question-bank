import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { SalesRole } from "@/lib/sales/types";
import {
  VARIABLES,
  type SalesObjection,
  type SalesScript,
  type SalesTemplate,
} from "@/lib/sales/scripts";
import { missingVars } from "@/lib/sales/templates";
import { saveScript } from "@/lib/sales/api";
import { Loading, Section, Select, useSales, useSalesAction } from "./shared";

type Item = SalesScript | SalesObjection | SalesTemplate;

export function SalesScripts({ role }: { role: SalesRole | null }) {
  const ctx = useSales();
  const [kind, setKind] = useState<"script" | "objection" | "template">("script");
  const list: Item[] =
    kind === "script"
      ? ctx.library.scripts
      : kind === "objection"
        ? ctx.library.objections
        : ctx.library.templates;
  const [key, setKey] = useState<string | null>(null);
  const item = list.find((x) => x.key === key) ?? list[0];
  return (
    <Loading q={ctx.scripts}>
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold">Scripts & templates</h1>
          <p className="text-sm text-muted-foreground">
            Edit the words callers use. Each save is a new version, and reports compare versions by
            how many paid within 7 days.
          </p>
        </div>
        <div className="flex gap-2">
          {(["script", "objection", "template"] as const).map((k) => (
            <button
              type="button"
              key={k}
              onClick={() => {
                setKind(k);
                setKey(null);
              }}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold capitalize",
                kind === k ? "bg-primary text-primary-foreground" : "hover:bg-muted",
              )}
            >
              {k}s
            </button>
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <ul className="space-y-1">
            {list.map((x) => (
              <li key={x.key}>
                <button
                  type="button"
                  onClick={() => setKey(x.key)}
                  className={cn(
                    "w-full rounded-lg border px-3 py-2 text-left text-sm",
                    item?.key === x.key ? "border-primary bg-primary/10" : "hover:bg-muted",
                  )}
                >
                  <p className="font-medium">{x.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {x.situation} · v{x.version}
                    {x.status === "draft" ? " · draft" : ""}
                  </p>
                </button>
              </li>
            ))}
          </ul>
          {item && <Editor key={`${item.key}${item.version}`} item={item} role={role} />}
        </div>
      </div>
    </Loading>
  );
}

function Editor({ item, role }: { item: Item; role: SalesRole | null }) {
  const action = useSalesAction();
  const [title, setTitle] = useState(item.title);
  const [situation, setSituation] = useState(item.situation);
  const [status, setStatus] = useState<string>(item.status);
  const [channel, setChannel] = useState(item.channel);
  const initial =
    item.kind === "script"
      ? item.body.sections.map((s) => `## ${s.title}\n${s.lines.join("\n")}`).join("\n\n")
      : item.kind === "template"
        ? item.body.text
        : "";
  const [text, setText] = useState(initial);
  const [goal, setGoal] = useState(item.kind === "script" ? (item.body.goal ?? "") : "");
  const [when, setWhen] = useState(item.kind === "template" ? item.body.when : "");
  const [subject, setSubject] = useState(item.kind === "template" ? (item.body.subject ?? "") : "");
  const [obj, setObj] = useState(
    item.kind === "objection" ? item.body : { tag: "", clarify: "", response: "", next: "" },
  );
  const all = item.kind === "objection" ? `${obj.clarify} ${obj.response} ${obj.next}` : text;
  const unknown = Array.from(new Set(missingVars(all))).filter(
    (v): v is string => !!v && !(VARIABLES as readonly string[]).includes(v),
  );
  const ro = role !== "admin";
  function body() {
    if (item.kind === "script")
      return {
        goal,
        sections: text
          .split(/^##\s+/m)
          .map((b) => b.trim())
          .filter(Boolean)
          .map((b) => {
            const [t, ...lines] = b.split("\n");
            return { title: (t ?? "").trim(), lines: lines.map((l) => l.trim()).filter(Boolean) };
          }),
      };
    if (item.kind === "template") return { text, when, ...(subject ? { subject } : {}) };
    return obj;
  }
  return (
    <Section title={`${item.title} · v${item.version}`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <Label className="text-xs">Title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} disabled={ro} />
        </div>
        <div>
          <Label className="text-xs">Situation</Label>
          <Input value={situation} onChange={(e) => setSituation(e.target.value)} disabled={ro} />
        </div>
        {item.kind === "template" && (
          <div>
            <Label className="text-xs">Channel</Label>
            <Select value={channel} onChange={setChannel} className="w-full">
              <option value="whatsapp">WhatsApp</option>
              <option value="sms">SMS</option>
              <option value="email">Email</option>
            </Select>
          </div>
        )}
        {item.kind === "template" && (
          <div>
            <Label className="text-xs">When to send</Label>
            <Input value={when} onChange={(e) => setWhen(e.target.value)} disabled={ro} />
          </div>
        )}
        {item.kind === "template" && channel === "email" && (
          <div className="sm:col-span-2">
            <Label className="text-xs">Email subject</Label>
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} disabled={ro} />
          </div>
        )}
        {item.kind === "script" && (
          <div className="sm:col-span-2">
            <Label className="text-xs">Goal of the call</Label>
            <Input value={goal} onChange={(e) => setGoal(e.target.value)} disabled={ro} />
          </div>
        )}
      </div>
      {item.kind === "objection" ? (
        <div className="mt-3 space-y-2">
          {(["clarify", "response", "next"] as const).map((k) => (
            <div key={k}>
              <Label className="text-xs capitalize">
                {k === "response"
                  ? "What to say"
                  : k === "next"
                    ? "Next step"
                    : "Clarifying question"}
              </Label>
              <Textarea
                rows={k === "response" ? 4 : 2}
                value={obj[k]}
                onChange={(e) => setObj({ ...obj, [k]: e.target.value })}
                disabled={ro}
              />
            </div>
          ))}
        </div>
      ) : (
        <div className="mt-3">
          <Label className="text-xs">
            {item.kind === "script"
              ? "Sections: start each with “## Title”, one line per sentence"
              : "Message"}
          </Label>
          <Textarea
            rows={item.kind === "script" ? 16 : 6}
            value={text}
            onChange={(e) => setText(e.target.value)}
            disabled={ro}
            className="font-mono text-xs"
          />
        </div>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">
        Variables: {VARIABLES.map((v) => `{{${v}}}`).join(" ")}
      </p>
      {unknown.length > 0 && (
        <p className="mt-1 text-xs text-destructive">Unknown variables: {unknown.join(", ")}</p>
      )}
      {!ro && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Select label="Status" value={status} onChange={setStatus}>
            <option value="live">Live</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </Select>
          <Button
            disabled={action.busy || unknown.length > 0}
            onClick={() =>
              void action.run(
                () =>
                  saveScript({
                    key: item.key,
                    kind: item.kind,
                    title,
                    situation,
                    channel: item.kind === "template" ? channel : item.channel,
                    status,
                    body: body(),
                  }),
                "Saved as a new version",
              )
            }
          >
            Save new version
          </Button>
        </div>
      )}
    </Section>
  );
}
