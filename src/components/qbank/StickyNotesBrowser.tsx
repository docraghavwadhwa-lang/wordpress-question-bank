import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, StickyNote } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Deck } from "@/lib/qbank";
import { compareSubjects, subjectLabel } from "@/lib/subjects";
import { fetchAllNotes, groupNotesByChapter, type NoteEntry } from "@/lib/question-notes";
import { subjectIcon } from "./subject-icons";
import { Tile } from "./SubjectGrid";
import { NoteCard } from "./SolutionNotes";

const countLabel = (n: number) => (n === 0 ? "No notes yet" : n === 1 ? "1 note" : `${n} notes`);

/** Home → Sticky notes: subject, then chapter, then that chapter's notes under their topic names. */
export function StickyNotesBrowser({
  userId,
  decks,
  hideTitle = false,
}: {
  userId: string;
  decks: Deck[];
  hideTitle?: boolean;
}) {
  const notes = useQuery({ queryKey: ["all-notes", userId], queryFn: () => fetchAllNotes(userId) });
  const [subject, setSubject] = useState<string | null>(null);
  const [chapter, setChapter] = useState<string | null>(null);
  const subjects = useMemo(
    () => decks.filter((d) => d.depth === 1).sort((a, b) => compareSubjects(a.path, b.path)),
    [decks],
  );
  const entries: NoteEntry[] = notes.data ?? [];
  const perSubject = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of entries) {
      const s = e.deckPath.split(" > ")[0] ?? "";
      m.set(s, (m.get(s) ?? 0) + 1);
    }
    return m;
  }, [entries]);
  const grouped = useMemo(
    () => (subject ? groupNotesByChapter(entries, subject) : []),
    [entries, subject],
  );
  const back = (label: string, onClick: () => void) => (
    <Button
      variant="ghost"
      type="button"
      onClick={() => {
        onClick();
      }}
      className="-ml-2 mb-2 gap-1 px-2 text-muted-foreground"
    >
      <ChevronLeft className="h-4 w-4" />
      {label}
    </Button>
  );

  let body: React.ReactNode;
  if (notes.isLoading) body = <p className="text-muted-foreground">Loading your sticky notes…</p>;
  else if (notes.error)
    body = <p className="text-destructive">Couldn't load your sticky notes. Please try again.</p>;
  else if (!subject)
    body = (
      <>
        <p className="mb-5 text-sm text-muted-foreground">
          {entries.length
            ? "Choose a subject, then a chapter. Each note shows under its topic."
            : "No sticky notes yet. Open a solution in any quiz and tap Add note."}
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((s) => {
            const I = subjectIcon(s.path);
            return (
              <Tile
                key={s.path}
                label={subjectLabel(s.path)}
                meta={countLabel(perSubject.get(s.path) ?? 0)}
                icon={<I className="h-5 w-5" strokeWidth={1.5} />}
                onClick={() => setSubject(s.path)}
              />
            );
          })}
        </div>
      </>
    );
  else if (!chapter) {
    const chapters = decks.filter((d) => d.depth === 2 && d.subject === subject);
    body = (
      <>
        {back("Sticky note subjects", () => setSubject(null))}
        <h3 className="font-display text-3xl text-primary">{subjectLabel(subject)}</h3>
        <p className="mb-5 text-sm text-muted-foreground">Sticky notes by chapter</p>
        <div className="divide-y rounded-lg border bg-card">
          {chapters.map((ch) => {
            const name = ch.path.split(" > ").pop() ?? ch.path;
            const n = grouped.find((g) => g.path === ch.path)?.count ?? 0;
            return (
              <Button
                variant="ghost"
                key={ch.path}
                type="button"
                onClick={() => setChapter(ch.path)}
                className="flex h-auto w-full items-center justify-between gap-3 whitespace-normal rounded-none px-4 py-3 text-left hover:bg-secondary"
              >
                <span className="min-w-0 break-words font-medium text-primary">{name}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs font-normal text-muted-foreground">
                  {n > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2 py-0.5 font-semibold text-accent">
                      <StickyNote className="h-3 w-3" />
                      {n}
                    </span>
                  )}
                  <ChevronRight className="h-4 w-4" />
                </span>
              </Button>
            );
          })}
        </div>
      </>
    );
  } else {
    const ch = grouped.find((g) => g.path === chapter);
    const order = new Map(decks.filter((d) => d.depth === 3).map((d, i) => [d.path, i]));
    const topics = [...(ch?.topics ?? [])].sort(
      (a, b) => (order.get(a.path) ?? -1) - (order.get(b.path) ?? -1),
    );
    body = (
      <>
        {back(`${subjectLabel(subject)} chapters`, () => setChapter(null))}
        <h3 className="break-words font-display text-3xl text-primary">
          {chapter.split(" > ").pop()}
        </h3>
        <p className="mb-5 text-sm text-muted-foreground">{countLabel(ch?.count ?? 0)}</p>
        {!topics.length ? (
          <p className="rounded-xl bg-secondary p-4 text-sm text-muted-foreground">
            No sticky notes in this chapter yet. Open a solution in one of its quizzes and tap{" "}
            <b>Add note</b>.
          </p>
        ) : (
          <div className="space-y-6">
            {topics.map((t) => (
              <section key={t.path}>
                <h4 className="mb-3 flex items-baseline justify-between gap-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <span className="min-w-0 break-words">{t.topic}</span>
                  <span className="shrink-0 font-medium normal-case tracking-normal">
                    {countLabel(t.notes.length)}
                  </span>
                </h4>
                <div className="grid gap-3 sm:grid-cols-2">
                  {t.notes.map((e) => (
                    <NoteCard key={`${e.questionId}:${e.note.id}`} note={e.note} />
                  ))}
                </div>
              </section>
            ))}
          </div>
        )}
      </>
    );
  }
  return (
    <section className="pt-1">
      {!hideTitle && <h2 className="mb-4 font-display text-2xl text-primary">Sticky notes</h2>}
      {body}
    </section>
  );
}
