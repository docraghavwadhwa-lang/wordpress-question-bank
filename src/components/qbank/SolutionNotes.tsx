import { useCallback, useEffect, useRef, useState } from "react";
import { BookCopy, ChevronDown, Eraser, Pencil, Plus, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { QuestionHtml } from "./QuestionHtml";
import {
  HIGHLIGHT_COLORS,
  NOTE_COLORS,
  NOTE_HTML_MAX_LENGTH,
  NOTE_MAX_LENGTH,
  addHighlight,
  emptyMarks,
  fetchMarks,
  mergeMarks,
  newNoteId,
  overlapsHighlight,
  rangeOffsets,
  readCachedMarks,
  removeHighlight,
  saveMarks,
  textSlice,
  type Highlight,
  type HighlightColor,
  type MarksMap,
  type NoteColor,
  type QuestionMarks,
  type StickyNote as Note,
} from "@/lib/question-notes";
import type { Question } from "@/lib/qbank";

const HIGHLIGHT_LABEL: Record<HighlightColor, string> = {
  yellow: "Yellow",
  pink: "Pink",
  green: "Green",
  blue: "Blue",
};
const NOTE_LABEL: Record<NoteColor, string> = {
  teal: "Teal",
  amber: "Amber",
  rose: "Rose",
  sky: "Sky",
};

/** Loads and saves a student's highlights and sticky notes for the questions in one Q-bank. */
export function useQuestionMarks(userId: string | null, questionIds: number[]) {
  const [marks, setMarks] = useState<MarksMap>({});
  const ref = useRef<MarksMap>({});
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());
  const idsKey = questionIds.join(",");
  const commit = (next: MarksMap) => {
    ref.current = next;
    setMarks(next);
  };

  useEffect(() => {
    if (!userId) {
      commit({});
      return;
    }
    const ids = idsKey ? idsKey.split(",").map(Number) : [];
    const wanted = new Set(ids.map(String));
    commit(
      Object.fromEntries(Object.entries(readCachedMarks(userId)).filter(([id]) => wanted.has(id))),
    );
    let live = true;
    fetchMarks(userId, ids)
      .then((found) => {
        if (live) commit(mergeMarks(found, ref.current));
      })
      .catch(() => {
        /* cached copy stays */
      });
    return () => {
      live = false;
    };
  }, [userId, idsKey]);

  useEffect(
    () => () => {
      // Leaving the quiz saves any edit still waiting for its short delay.
      for (const [qid, timer] of timers.current) {
        clearTimeout(timer);
        const row = ref.current[String(qid)];
        if (userId && row) void saveMarks(userId, qid, row).catch(() => {});
      }
      timers.current.clear();
    },
    [userId],
  );

  const update = useCallback(
    (questionId: number, change: (m: QuestionMarks) => QuestionMarks) => {
      if (!userId) return;
      const key = String(questionId);
      const row = {
        ...change(ref.current[key] ?? emptyMarks()),
        updated_at: new Date().toISOString(),
      };
      commit({ ...ref.current, [key]: row });
      const pending = timers.current.get(questionId);
      if (pending) clearTimeout(pending);
      timers.current.set(
        questionId,
        setTimeout(() => {
          timers.current.delete(questionId);
          saveMarks(userId, questionId, ref.current[key] ?? row).catch(() =>
            toast.error("Couldn't save your notes. They're kept on this device."),
          );
        }, 600),
      );
    },
    [userId],
  );

  return { marks, update };
}

type Tool = {
  start: number;
  end: number;
  x: number;
  y: number;
  overlaps: boolean;
  quote: string;
  tapped: boolean;
};

/** The solution text with a colour toolbar that appears when the student selects or taps text. */
export function HighlightableSolution({
  html,
  className,
  highlights,
  onChange,
  onNote,
}: {
  html: string;
  className?: string;
  highlights: Highlight[];
  onChange: (next: Highlight[]) => void;
  onNote: (quote: string) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool | null>(null);
  const toolRef = useRef<Tool | null>(null);
  toolRef.current = tool;

  const place = useCallback((rect: DOMRect, base: Omit<Tool, "x" | "y">) => {
    const box = wrap.current?.getBoundingClientRect();
    if (!box) return;
    const coarse =
      typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches;
    const width = 264;
    const x = Math.min(
      Math.max(rect.left + rect.width / 2 - box.left - width / 2, 0),
      Math.max(box.width - width, 0),
    );
    // On phones the system copy menu sits above the selection, so the toolbar goes below it.
    const above = rect.top - box.top - 54;
    const y = coarse || above < 0 ? rect.bottom - box.top + 12 : above;
    setTool({ ...base, x, y });
  }, []);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onSelection = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const root = wrap.current?.querySelector<HTMLElement>(".qb-html");
        const sel = document.getSelection();
        if (!root || !sel || sel.isCollapsed || !sel.rangeCount) {
          if (!toolRef.current?.tapped) setTool(null);
          return;
        }
        const range = sel.getRangeAt(0);
        const off = rangeOffsets(root, range);
        if (!off) {
          setTool(null);
          return;
        }
        place(range.getBoundingClientRect(), {
          ...off,
          overlaps: overlapsHighlight(highlights, off.start, off.end),
          quote: textSlice(root, off.start, off.end),
          tapped: false,
        });
      }, 150);
    };
    document.addEventListener("selectionchange", onSelection);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onSelection);
    };
  }, [highlights, place]);

  useEffect(() => {
    if (!tool) return;
    const close = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setTool(null);
    };
    const esc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setTool(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [tool]);

  function onTap(event: React.MouseEvent) {
    const sel = document.getSelection();
    if (sel && !sel.isCollapsed) return;
    const mark = (event.target as HTMLElement).closest<HTMLElement>("mark.qb-hl");
    const root = wrap.current?.querySelector<HTMLElement>(".qb-html");
    if (!mark || !root) {
      if (toolRef.current?.tapped) setTool(null);
      return;
    }
    const start = Number(mark.dataset["hlStart"]);
    const h = highlights.find((item) => item.start === start);
    if (!h) return;
    place(mark.getBoundingClientRect(), {
      start: h.start,
      end: h.end,
      overlaps: true,
      quote: textSlice(root, h.start, h.end),
      tapped: true,
    });
  }

  function act(run: (t: Tool) => void) {
    const t = toolRef.current;
    if (!t) return;
    run(t);
    document.getSelection()?.removeAllRanges();
    setTool(null);
  }
  // Acting on pointer-down keeps the selection alive on desktop; keyboard presses arrive as clicks with detail 0.
  const press = (run: (t: Tool) => void) => ({
    onPointerDown: (event: React.PointerEvent) => {
      event.preventDefault();
      act(run);
    },
    onClick: (event: React.MouseEvent) => {
      if (event.detail === 0) act(run);
    },
  });

  return (
    <div ref={wrap} className="relative" onClick={onTap}>
      <QuestionHtml
        html={html}
        highlights={highlights}
        className={cn("qb-highlightable", className)}
      />
      {tool && (
        <div
          role="toolbar"
          aria-label="Highlight and notes"
          className="qb-hl-toolbar absolute z-30 flex items-center gap-1.5 rounded-full border border-border bg-popover p-1.5 shadow-lg"
          style={{ left: tool.x, top: tool.y }}
        >
          {HIGHLIGHT_COLORS.map((color) => (
            <button
              key={color}
              type="button"
              aria-label={`Highlight ${HIGHLIGHT_LABEL[color].toLowerCase()}`}
              title={`Highlight ${HIGHLIGHT_LABEL[color].toLowerCase()}`}
              className={cn(
                "qb-hl-swatch h-8 w-8 rounded-full ring-offset-2 ring-offset-popover transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                `qb-swatch-${color}`,
              )}
              {...press((t) =>
                onChange(addHighlight(highlights, { start: t.start, end: t.end, color })),
              )}
            />
          ))}
          <span className="mx-0.5 h-6 w-px bg-border" aria-hidden />
          {tool.overlaps && (
            <button
              type="button"
              aria-label="Remove highlight"
              title="Remove highlight"
              className="grid h-8 w-8 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
              {...press((t) =>
                onChange(removeHighlight(highlights, t.start, t.tapped ? t.start : t.end)),
              )}
            >
              <Eraser className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            aria-label="Add sticky note"
            title="Add sticky note"
            className="grid h-8 w-8 place-items-center rounded-full text-accent hover:bg-muted"
            {...press((t) => onNote(t.quote))}
          >
            <StickyNote className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}

function timeLabel(iso: string) {
  const d = new Date(iso);
  return Number.isFinite(d.getTime())
    ? d.toLocaleString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";
}

export function NoteCard({
  note,
  onEdit,
  onDelete,
  compact = false,
}: {
  note: Note;
  onEdit?: () => void;
  onDelete?: () => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(!compact);
  return (
    <article
      className={cn(
        "qb-note relative rounded-lg border p-3 shadow-sm",
        `qb-note-${note.color}`,
        note.html && "sm:col-span-2",
        (onEdit || onDelete) && "pr-[4.5rem]",
      )}
    >
      {note.quote && (
        <p
          className={cn(
            "mb-2 border-l-2 border-current/40 pl-2 text-xs italic text-muted-foreground",
            compact ? "line-clamp-2" : "line-clamp-3",
          )}
        >
          “{note.quote}”
        </p>
      )}
      {note.html && (
        <div className="mb-2">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            aria-expanded={open}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary"
          >
            <BookCopy className="h-3.5 w-3.5" /> Full explanation
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <QuestionHtml
              html={note.html}
              className="mt-2 max-h-[28rem] overflow-y-auto rounded-md bg-background/60 p-3 text-sm leading-relaxed"
            />
          )}
        </div>
      )}
      {note.text && (
        <p
          className={cn(
            "whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground",
            compact && "line-clamp-4",
          )}
        >
          {note.text}
        </p>
      )}
      <p className="mt-2 text-[11px] text-muted-foreground">{timeLabel(note.updated_at)}</p>
      {(onEdit || onDelete) && (
        <div className="absolute right-1.5 top-1.5 flex">
          {onEdit && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Edit note"
              onClick={onEdit}
            >
              <Pencil className="h-3.5 w-3.5" />
            </Button>
          )}
          {onDelete && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8 hover:text-destructive"
              aria-label="Delete note"
              onClick={onDelete}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

export type NoteDraft = {
  id?: string;
  text: string;
  color: NoteColor;
  quote?: string;
  html?: string;
};

/** Sticky notes pinned under one question's solution, with the add/edit dialog. */
export function StickyNotes({
  marks,
  draft,
  setDraft,
  onSave,
  onDelete,
  explanation,
}: {
  marks: QuestionMarks;
  draft: NoteDraft | null;
  setDraft: (d: NoteDraft | null) => void;
  onSave: (d: NoteDraft) => void;
  onDelete: (note: Note) => void;
  /** The question's explanation HTML, offered as a whole-explanation note. */
  explanation?: string | null;
}) {
  const notes = marks.notes;
  const hasFull = notes.some((n) => !!n.html);
  const canCopy = !!explanation && explanation.length <= NOTE_HTML_MAX_LENGTH && !hasFull;
  return (
    <section
      aria-label="Sticky notes"
      className="rounded-xl border border-dashed border-border p-3 sm:p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 font-sans text-sm font-semibold text-primary">
          <StickyNote className="h-4 w-4 text-accent" /> Sticky notes
          {notes.length > 0 && <span className="text-muted-foreground">({notes.length})</span>}
        </h3>
        <div className="flex flex-wrap justify-end gap-2">
          {explanation && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 gap-1"
              disabled={!canCopy || notes.length >= 30}
              title={
                hasFull
                  ? "The whole explanation is already in your notes"
                  : "Copy the whole explanation into a sticky note"
              }
              onClick={() => setDraft({ text: "", color: "amber", html: explanation })}
            >
              <BookCopy className="h-3.5 w-3.5" />{" "}
              {hasFull ? "Explanation saved" : "Save whole explanation"}
            </Button>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1"
            onClick={() => setDraft({ text: "", color: "teal" })}
            disabled={notes.length >= 30}
          >
            <Plus className="h-3.5 w-3.5" /> Add note
          </Button>
        </div>
      </div>
      {notes.length === 0 ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Select any text in the solution to highlight it or pin it to a note.
        </p>
      ) : (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          {notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              onEdit={() =>
                setDraft({
                  id: note.id,
                  text: note.text,
                  color: note.color,
                  ...(note.quote ? { quote: note.quote } : {}),
                  ...(note.html ? { html: note.html } : {}),
                })
              }
              onDelete={() => onDelete(note)}
            />
          ))}
        </div>
      )}
      <NoteEditor draft={draft} setDraft={setDraft} onSave={onSave} />
    </section>
  );
}

function NoteEditor({
  draft,
  setDraft,
  onSave,
}: {
  draft: NoteDraft | null;
  setDraft: (d: NoteDraft | null) => void;
  onSave: (d: NoteDraft) => void;
}) {
  const text = draft?.text ?? "";
  const full = !!draft?.html;
  const canSave = full || !!text.trim();
  return (
    <Dialog
      open={!!draft}
      onOpenChange={(open) => {
        if (!open) setDraft(null);
      }}
    >
      <DialogContent className="max-w-md">
        <DialogTitle className="font-display text-2xl text-primary">
          {draft?.id ? "Edit sticky note" : full ? "Save whole explanation" : "Add sticky note"}
        </DialogTitle>
        <DialogDescription>
          Only you can see your notes. They're saved to your account.
        </DialogDescription>
        {draft?.quote && (
          <p className="line-clamp-3 border-l-2 border-accent pl-3 text-sm italic text-muted-foreground">
            “{draft.quote}”
          </p>
        )}
        {full && draft?.html && (
          <div className="rounded-lg border bg-secondary/60 p-3">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-primary">
              <BookCopy className="h-3.5 w-3.5" /> The whole explanation is saved in this note
            </p>
            <QuestionHtml
              html={draft.html}
              className="max-h-40 overflow-y-auto text-xs leading-relaxed text-muted-foreground"
            />
          </div>
        )}
        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (draft && canSave) onSave({ ...draft, text: text.trim() });
          }}
        >
          <Textarea
            autoFocus
            rows={full ? 3 : 5}
            maxLength={NOTE_MAX_LENGTH}
            value={text}
            placeholder={full ? "Add your own note (optional)…" : "Write your note…"}
            aria-label="Note"
            onChange={(event) => draft && setDraft({ ...draft, text: event.target.value })}
            className={cn("qb-note resize-none border", draft && `qb-note-${draft.color}`)}
          />
          <div className="flex items-center justify-between gap-3">
            <div className="flex gap-2" role="radiogroup" aria-label="Note colour">
              {NOTE_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  role="radio"
                  aria-checked={draft?.color === color}
                  aria-label={NOTE_LABEL[color]}
                  title={NOTE_LABEL[color]}
                  onClick={() => draft && setDraft({ ...draft, color })}
                  className={cn(
                    "qb-note-dot h-7 w-7 rounded-full ring-offset-2 ring-offset-background",
                    `qb-note-${color}`,
                    draft?.color === color && "ring-2 ring-ring",
                  )}
                />
              ))}
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">
              {text.length}/{NOTE_MAX_LENGTH}
            </span>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSave}>
              Save note
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function useWide() {
  const [wide, setWide] = useState(true);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setWide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return wide;
}

/** All sticky notes in the current Q-bank, opened from the quiz header (always shown in Review). */
export function NotesSheet({
  open,
  onOpenChange,
  questions,
  marks,
  current,
  onJump,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  questions: Question[];
  marks: MarksMap;
  current: number;
  onJump: (index: number) => void;
}) {
  const wide = useWide();
  const rows = questions
    .map((q, index) => ({ q, index, m: marks[String(q.id)] }))
    .filter((r) => r.m && (r.m.notes.length || r.m.highlights.length));
  const noteCount = rows.reduce((n, r) => n + (r.m?.notes.length ?? 0), 0);
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={wide ? "right" : "bottom"}
        className={cn(
          "flex flex-col gap-0 p-0",
          wide ? "w-full sm:max-w-md" : "max-h-[85vh] rounded-t-2xl",
        )}
      >
        <SheetHeader className="border-b border-border p-5 text-left">
          <SheetTitle className="flex items-center gap-2 font-display text-2xl text-primary">
            <StickyNote className="h-5 w-5 text-accent" /> Sticky notes
          </SheetTitle>
          <SheetDescription>
            {noteCount === 1 ? "1 note" : `${noteCount} notes`} in this quiz
          </SheetDescription>
        </SheetHeader>
        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {rows.length === 0 ? (
            <p className="rounded-xl bg-secondary p-4 text-sm text-muted-foreground">
              No sticky notes yet. Open a solution and tap <b>Add note</b>, or select text to
              highlight it.
            </p>
          ) : (
            rows.map(({ q, index, m }) => (
              <section key={q.id} className="space-y-2">
                <div className="flex items-center justify-between gap-3">
                  <h4 className="font-sans text-sm font-semibold text-primary">
                    Question {index + 1}
                    {index === current && (
                      <span className="ml-2 text-xs font-medium text-accent">Open now</span>
                    )}
                  </h4>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 text-accent"
                    onClick={() => {
                      onJump(index);
                      onOpenChange(false);
                    }}
                  >
                    Go to question
                  </Button>
                </div>
                {m!.highlights.length > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {m!.highlights.length} {m!.highlights.length === 1 ? "highlight" : "highlights"}
                  </p>
                )}
                {m!.notes.map((note) => (
                  <NoteCard key={note.id} note={note} compact />
                ))}
              </section>
            ))
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

export function useNoteActions(
  update: (questionId: number, change: (m: QuestionMarks) => QuestionMarks) => void,
) {
  const save = (questionId: number, d: NoteDraft) =>
    update(questionId, (m) => {
      const now = new Date().toISOString();
      if (d.id)
        return {
          ...m,
          notes: m.notes.map((n) =>
            n.id === d.id ? { ...n, text: d.text, color: d.color, updated_at: now } : n,
          ),
        };
      return {
        ...m,
        notes: [
          ...m.notes,
          {
            id: newNoteId(),
            text: d.text,
            color: d.color,
            ...(d.quote ? { quote: d.quote.slice(0, 300) } : {}),
            ...(d.html ? { html: d.html.slice(0, NOTE_HTML_MAX_LENGTH) } : {}),
            created_at: now,
            updated_at: now,
          },
        ],
      };
    });
  const remove = (questionId: number, note: Note) => {
    update(questionId, (m) => ({ ...m, notes: m.notes.filter((n) => n.id !== note.id) }));
    toast("Note deleted", {
      action: {
        label: "Undo",
        onClick: () =>
          update(questionId, (m) =>
            m.notes.some((n) => n.id === note.id)
              ? m
              : {
                  ...m,
                  notes: [...m.notes, note].sort((a, b) =>
                    a.created_at.localeCompare(b.created_at),
                  ),
                },
          ),
      },
    });
  };
  return { save, remove };
}
