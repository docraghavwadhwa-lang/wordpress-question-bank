import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertTriangle, Check, Download, Loader2, Pencil, Plus, ScanSearch, Scissors, Trash2, Type } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  diagnose,
  draftReady,
  ISSUE_LABEL,
  MAX_OPTIONS,
  plainText,
  proposePunctuation,
  proposeSplit,
  type DraftQuestion,
  type Issue,
  type PunctuationFix,
  type RepairQuestion,
} from "@/lib/question-repair";
import { QuestionEditorModal } from "./AdminQuestionReports";

const LETTERS = "ABCDE";
type Broken = { q: RepairQuestion; issues: Issue[] };
type Tidy = { q: RepairQuestion; fix: PunctuationFix };

const subjectLabel = (s: string) => (s === "Obstetrics & Gyenacology" ? "Obstetrics & Gynaecology" : s);

async function loadAllQuestions(onProgress: (n: number) => void): Promise<RepairQuestion[]> {
  const out: RepairQuestion[] = [];
  let after = 0;
  let useRpc = true;
  for (;;) {
    let rows: RepairQuestion[] = [];
    if (useRpc) {
      const { data, error } = await supabase.rpc("admin_question_scan" as never, { _after: after, _limit: 1000 } as never);
      if (error) { useRpc = false; continue; }
      rows = (data ?? []) as unknown as RepairQuestion[];
    } else {
      const { data, error } = await supabase
        .from("questions")
        .select("id, subject, deck_path, stem, options, answer, explanation")
        .gt("id", after)
        .order("id")
        .limit(1000);
      if (error) throw error;
      rows = (data ?? []) as unknown as RepairQuestion[];
    }
    out.push(...rows.map((r) => ({ ...r, options: Array.isArray(r.options) ? r.options : [] })));
    onProgress(out.length);
    if (rows.length < 1000) break;
    after = Number(rows[rows.length - 1]!.id);
  }
  return out;
}

function downloadCsv(broken: Broken[], tidy: Tidy[]) {
  const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const lines = [["Question ID", "Subject", "Chapter", "Problem", "Question text"].map(esc).join(",")];
  for (const b of broken) lines.push([String(b.q.id), subjectLabel(b.q.subject), b.q.deck_path, b.issues.map((i) => ISSUE_LABEL[i]).join("; "), plainText(b.q.stem).slice(0, 300)].map(esc).join(","));
  for (const t of tidy) lines.push([String(t.q.id), subjectLabel(t.q.subject), t.q.deck_path, "Punctuation", plainText(t.q.stem).slice(0, 300)].map(esc).join(","));
  const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `elixir-question-health-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Admin → Question health: find badly imported questions, recover merged ones, tidy punctuation. */
export function AdminQuestionHealth() {
  const [questions, setQuestions] = useState<RepairQuestion[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [view, setView] = useState<"broken" | "punctuation">("broken");
  const [subject, setSubject] = useState("");
  const [recovering, setRecovering] = useState<RepairQuestion | null>(null);
  const [editing, setEditing] = useState<RepairQuestion | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [applying, setApplying] = useState(false);

  const { broken, tidy, subjects } = useMemo(() => {
    const broken: Broken[] = [];
    const tidy: Tidy[] = [];
    for (const q of questions ?? []) {
      const issues = diagnose(q);
      if (issues.length) broken.push({ q, issues });
      else {
        const fix = proposePunctuation(q);
        if (fix.changed) tidy.push({ q, fix });
      }
    }
    const subjects = [...new Set([...broken, ...tidy].map((x) => x.q.subject))].sort();
    return { broken, tidy, subjects };
  }, [questions]);

  const shownBroken = broken.filter((b) => !subject || b.q.subject === subject);
  const shownTidy = tidy.filter((t) => !subject || t.q.subject === subject);

  async function scan() {
    setScanning(true);
    setProgress(0);
    try {
      const all = await loadAllQuestions(setProgress);
      setQuestions(all);
      setSelected(new Set());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't read the Q-bank");
    } finally {
      setScanning(false);
    }
  }

  function replaceQuestion(id: number, next: Partial<RepairQuestion> | null) {
    setQuestions((qs) => (qs ?? []).flatMap((q) => (q.id !== id ? [q] : next ? [{ ...q, ...next }] : [])));
  }

  async function applyPunctuation() {
    const items = shownTidy.filter((t) => selected.has(t.q.id));
    if (!items.length) return;
    setApplying(true);
    let ok = 0;
    for (const t of items) {
      const { error } = await supabase.rpc("admin_save_question_text" as never, {
        _id: t.q.id, _stem: t.fix.stem, _options: t.fix.options, _explanation: t.fix.explanation,
      } as never);
      if (error) {
        toast.error(`Question #${t.q.id}: ${error.message.includes("admin_save_question_text") ? "apply the Question health database update first" : error.message}`);
        break;
      }
      ok++;
      replaceQuestion(t.q.id, { stem: t.fix.stem, options: t.fix.options, explanation: t.fix.explanation });
    }
    if (ok) toast.success(`Punctuation fixed in ${ok} question${ok === 1 ? "" : "s"}`);
    setSelected(new Set());
    setApplying(false);
  }

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Question health</h1>
          <p className="text-sm text-muted-foreground">
            Finds questions that were imported badly. Merged questions are split back apart so none are lost.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {questions && (broken.length > 0 || tidy.length > 0) && (
            <Button variant="outline" size="sm" onClick={() => downloadCsv(broken, tidy)} className="gap-1.5">
              <Download className="h-4 w-4" /> Download list
            </Button>
          )}
          <Button size="sm" onClick={() => void scan()} disabled={scanning} className="gap-1.5">
            {scanning ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanSearch className="h-4 w-4" />}
            {scanning ? `Scanning… ${progress.toLocaleString()}` : questions ? "Scan again" : "Scan Q-bank"}
          </Button>
        </div>
      </div>

      {!questions ? (
        <div className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          {scanning ? `Reading questions… ${progress.toLocaleString()} so far` : "Run a scan to check every question in the Q-bank."}
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => setView("broken")} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", view === "broken" ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
              <AlertTriangle className="h-4 w-4" /> Broken <span className="font-mono text-xs">{shownBroken.length}</span>
            </button>
            <button type="button" onClick={() => setView("punctuation")} className={cn("flex items-center gap-2 rounded-lg border px-3 py-2 text-sm", view === "punctuation" ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted")}>
              <Type className="h-4 w-4" /> Punctuation <span className="font-mono text-xs">{shownTidy.length}</span>
            </button>
            <select aria-label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} className="h-9 rounded-lg border bg-background px-2 text-sm">
              <option value="">All subjects</option>
              {subjects.map((s) => <option key={s} value={s}>{subjectLabel(s)}</option>)}
            </select>
            <span className="text-xs text-muted-foreground">{questions.length.toLocaleString()} questions checked</span>
          </div>

          {view === "broken" ? (
            shownBroken.length === 0 ? (
              <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">No broken questions found.</div>
            ) : (
              <ul className="divide-y rounded-xl border">
                {shownBroken.map(({ q, issues }) => (
                  <li key={q.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-muted-foreground">#{q.id} · {subjectLabel(q.subject)} · <span className="break-words">{q.deck_path}</span></p>
                      <p className="mt-0.5 line-clamp-2 text-sm font-medium">{plainText(q.stem) || "(no question text)"}</p>
                      <div className="mt-1 flex flex-wrap gap-1.5">
                        {issues.map((i) => <span key={i} className="rounded-full bg-destructive/10 px-2 py-0.5 text-[11px] font-medium text-destructive">{ISSUE_LABEL[i]}</span>)}
                        <span className="text-[11px] text-muted-foreground">{q.options.length} options</span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-2">
                      {issues.includes("glued_question") && (
                        <Button size="sm" onClick={() => setRecovering(q)} className="gap-1.5"><Scissors className="h-3.5 w-3.5" /> Recover</Button>
                      )}
                      <Button size="sm" variant="outline" onClick={() => setEditing(q)} className="gap-1.5"><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : shownTidy.length === 0 ? (
            <div className="rounded-xl border p-8 text-center text-sm text-muted-foreground">No punctuation problems found.</div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox
                    checked={shownTidy.length > 0 && shownTidy.every((t) => selected.has(t.q.id))}
                    onCheckedChange={(v) => setSelected(v ? new Set(shownTidy.map((t) => t.q.id)) : new Set())}
                  />
                  Select all
                </label>
                <Button size="sm" disabled={applying || !shownTidy.some((t) => selected.has(t.q.id))} onClick={() => void applyPunctuation()} className="gap-1.5">
                  {applying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                  Apply selected ({shownTidy.filter((t) => selected.has(t.q.id)).length})
                </Button>
                <span className="text-xs text-muted-foreground">Only spacing and punctuation marks change. Answers stay as they are.</span>
              </div>
              <ul className="divide-y rounded-xl border">
                {shownTidy.map(({ q, fix }) => (
                  <li key={q.id} className="flex items-start gap-3 px-4 py-3">
                    <Checkbox
                      className="mt-1"
                      checked={selected.has(q.id)}
                      onCheckedChange={(v) => {
                        const next = new Set(selected);
                        if (v) next.add(q.id); else next.delete(q.id);
                        setSelected(next);
                      }}
                      aria-label={`Select question ${q.id}`}
                    />
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <p className="text-xs text-muted-foreground">#{q.id} · {subjectLabel(q.subject)}</p>
                      {[
                        ["Question", q.stem, fix.stem] as const,
                        ...q.options.map((o, i) => [`Option ${LETTERS[i] ?? i + 1}`, o, fix.options[i] ?? o] as const),
                        ["Explanation", q.explanation ?? "", fix.explanation ?? ""] as const,
                      ]
                        .filter(([, before, after]) => before !== after)
                        .map(([label, before, after]) => (
                          <div key={label} className="grid gap-1 text-xs sm:grid-cols-[90px_1fr_1fr] sm:gap-3">
                            <span className="font-semibold text-muted-foreground">{label}</span>
                            <span className="break-words rounded bg-destructive/5 px-2 py-1 line-through decoration-destructive/40">{plainText(before)}</span>
                            <span className="break-words rounded bg-emerald-500/10 px-2 py-1">{plainText(after)}</span>
                          </div>
                        ))}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}

      {recovering && (
        <RecoverDialog
          question={recovering}
          onClose={() => setRecovering(null)}
          onSaved={(first) => {
            replaceQuestion(recovering.id, first);
            setRecovering(null);
          }}
        />
      )}
      {editing && (
        <QuestionEditorModal
          question={editing}
          onClose={() => {
            setEditing(null);
            void scan();
          }}
        />
      )}
    </section>
  );
}

function RecoverDialog({ question, onClose, onSaved }: { question: RepairQuestion; onClose: () => void; onSaved: (first: Partial<RepairQuestion>) => void }) {
  const [drafts, setDrafts] = useState<DraftQuestion[]>(() => proposeSplit(question) ?? []);
  const [saving, setSaving] = useState(false);
  const allReady = drafts.length > 1 && drafts.every(draftReady);

  const update = (i: number, patch: Partial<DraftQuestion>) => setDrafts((ds) => ds.map((d, k) => (k === i ? { ...d, ...patch } : d)));

  async function save() {
    const [first, ...rest] = drafts;
    if (!first || !rest.length) return;
    setSaving(true);
    const { data, error } = await supabase.rpc("admin_recover_questions" as never, { _id: question.id, _first: first, _recovered: rest } as never);
    setSaving(false);
    if (error) {
      toast.error(error.message.includes("admin_recover_questions") ? "Apply the Question health database update first" : error.message);
      return;
    }
    const ids = (data ?? []) as unknown as number[];
    toast.success(`Question #${question.id} fixed and ${rest.length} question${rest.length === 1 ? "" : "s"} recovered${ids.length ? ` (#${ids.join(", #")})` : ""}`);
    onSaved({ stem: first.stem, options: first.options, answer: first.answer, explanation: first.explanation });
  }

  return (
    <Dialog open onOpenChange={(o) => !o && !saving && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto rounded-2xl border bg-card p-6 shadow-2xl sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="text-xl font-bold">Recover question #{question.id}</DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            This question swallowed {drafts.length - 1} more. Check each one and choose its correct answer. The first keeps its id, so students' past answers stay linked; the others are added right after it in {question.deck_path}.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          {drafts.map((d, i) => (
            <div key={i} className={cn("space-y-3 rounded-xl border p-4", draftReady(d) ? "border-emerald-500/40" : "border-amber-500/50")}>
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold">{i === 0 ? `Question #${question.id} (original)` : `Recovered question ${i}`}</p>
                {!draftReady(d) && <span className="text-xs font-medium text-amber-600">{d.options.length > MAX_OPTIONS ? "Too many options" : d.options.length < 2 ? "Needs at least 2 options" : !d.answer ? "Choose the answer" : "Check the fields"}</span>}
              </div>
              <div>
                <Label className="text-xs font-semibold">Question</Label>
                <Textarea className="mt-1 min-h-16 text-sm" value={d.stem} onChange={(e) => update(i, { stem: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label className="text-xs font-semibold">Options · tap a letter to mark the correct answer</Label>
                {d.options.map((o, k) => (
                  <div key={k} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => update(i, { answer: LETTERS[k] ?? null })}
                      aria-label={`Mark ${LETTERS[k]} correct`}
                      className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold", d.answer === LETTERS[k] ? "border-emerald-600 bg-emerald-600 text-white" : "hover:bg-muted")}
                    >
                      {LETTERS[k] ?? k + 1}
                    </button>
                    <Input value={o} onChange={(e) => update(i, { options: d.options.map((x, j) => (j === k ? e.target.value : x)) })} className="text-sm" />
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Remove option"
                      onClick={() => update(i, { options: d.options.filter((_, j) => j !== k), answer: d.answer === LETTERS[k] ? null : d.answer && LETTERS.indexOf(d.answer) > k ? LETTERS[LETTERS.indexOf(d.answer) - 1] ?? null : d.answer })}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                {d.options.length < MAX_OPTIONS && (
                  <Button variant="ghost" size="sm" className="gap-1.5" onClick={() => update(i, { options: [...d.options, ""] })}>
                    <Plus className="h-3.5 w-3.5" /> Add option
                  </Button>
                )}
              </div>
              <div>
                <Label className="text-xs font-semibold">Explanation (optional)</Label>
                <Textarea className="mt-1 min-h-14 text-sm" value={d.explanation ?? ""} onChange={(e) => update(i, { explanation: e.target.value })} />
              </div>
            </div>
          ))}
          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button size="sm" disabled={!allReady || saving} onClick={() => void save()} className="gap-1.5">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Save {drafts.length} questions
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
