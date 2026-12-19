import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  ImagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { Store } from "@/lib/graphite/store";
import type { Flashcard, Notebook } from "@/lib/graphite/types";
import { compressImage, newCard, schedule, type Grade } from "@/lib/graphite/io";

function useAssetUrl(store: Store, id: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    if (!id) {
      setUrl(null);
      return;
    }
    void store.assetUrl(id).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [store, id]);
  return url;
}
function CardImage({ store, id }: { store: Store; id: string | null | undefined }) {
  const u = useAssetUrl(store, id);
  return u ? (
    <img src={u} alt="" className="mx-auto mt-3 max-h-48 rounded-md object-contain" />
  ) : null;
}

export function Flashcards({
  store,
  notebookId,
  onClose,
}: {
  store: Store;
  notebookId: string;
  onClose: () => void;
}) {
  const [nb, setNb] = useState<Notebook | null>(null);
  const [mode, setMode] = useState<"deck" | "study">("deck");
  const [editing, setEditing] = useState<Flashcard | null>(null);
  const [q, setQ] = useState("");
  const [bulk, setBulk] = useState(false);
  useEffect(() => {
    void store.notebook(notebookId).then((n) => {
      if (!n) onClose();
      else {
        setNb(n);
        void store.putNotebook({ ...n, openedAt: Date.now() });
      }
    });
  }, [store, notebookId, onClose]);
  if (!nb)
    return (
      <div className="grid min-h-[60vh] place-items-center text-muted-foreground">
        Opening deck…
      </div>
    );
  const cards = nb.cards ?? [];
  const save = (next: Flashcard[]) => {
    const n = { ...nb, cards: next, updatedAt: Date.now(), pageCount: next.length };
    setNb(n);
    void store.putNotebook(n);
  };
  const now = Date.now();
  const due = cards.filter((c) => c.due <= now);
  const stats = {
    new: cards.filter((c) => c.reps === 0 && c.interval === 0).length,
    due: due.length,
    learned: cards.filter((c) => c.interval >= 21).length,
  };
  const shown = cards.filter(
    (c) => !q.trim() || `${c.front} ${c.back}`.toLowerCase().includes(q.toLowerCase()),
  );

  if (mode === "study")
    return <Study store={store} cards={cards} onSave={save} onExit={() => setMode("deck")} />;

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="mb-4 flex items-center gap-2">
        <Button size="icon" variant="ghost" onClick={onClose} aria-label="Back">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <input
          className="min-w-0 flex-1 rounded bg-transparent px-1 font-display text-3xl text-primary outline-none focus:bg-secondary"
          value={nb.title}
          onChange={(e) => setNb({ ...nb, title: e.target.value })}
          onBlur={() => void store.putNotebook({ ...nb, title: nb.title.trim() || "Flashcards" })}
        />
      </div>
      <div className="mb-5 grid grid-cols-3 gap-3">
        {(
          [
            ["Due now", stats.due, "text-accent"],
            ["New", stats.new, "text-primary"],
            ["Mastered", stats.learned, "text-emerald-600"],
          ] as const
        ).map(([l, v, c]) => (
          <div key={l} className="rounded-xl border bg-card p-4 text-center">
            <div className={cn("font-display text-3xl", c)}>{v}</div>
            <div className="text-xs text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>
      <div className="mb-6 flex flex-wrap gap-2">
        <Button disabled={!cards.length} onClick={() => setMode("study")} className="flex-1">
          {due.length ? `Study ${due.length} due` : "Study all (cram)"}
        </Button>
        <Button variant="outline" onClick={() => setEditing(newCard())}>
          <Plus className="h-4 w-4" /> Add card
        </Button>
        <Button variant="outline" onClick={() => setBulk(true)}>
          <Upload className="h-4 w-4" /> Bulk add
        </Button>
      </div>
      {editing && (
        <CardEditor
          store={store}
          card={editing}
          onCancel={() => setEditing(null)}
          onSave={(c) => {
            save(
              cards.some((x) => x.id === c.id)
                ? cards.map((x) => (x.id === c.id ? c : x))
                : [...cards, c],
            );
            setEditing(c.id === editing.id && !cards.some((x) => x.id === c.id) ? newCard() : null);
          }}
        />
      )}
      {bulk && (
        <BulkAdd
          onCancel={() => setBulk(false)}
          onAdd={(list) => {
            save([...cards, ...list]);
            setBulk(false);
            toast.success(`Added ${list.length} cards`);
          }}
        />
      )}
      {cards.length > 4 && (
        <Input
          className="mb-3"
          placeholder="Search cards"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}
      <div className="space-y-2">
        {shown.map((c) => (
          <div key={c.id} className="flex items-start gap-3 rounded-xl border bg-card p-3">
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap font-semibold">
                {c.front || <em className="text-muted-foreground">Image card</em>}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-muted-foreground">{c.back}</p>
              <p className="mt-1 text-[10px] text-muted-foreground">
                {c.reps === 0
                  ? "New"
                  : c.due <= now
                    ? "Due"
                    : `Next in ${Math.max(1, Math.round((c.due - now) / 86_400_000))} d`}
                {c.lapses ? ` · ${c.lapses} lapses` : ""}
              </p>
            </div>
            <Button size="icon" variant="ghost" onClick={() => setEditing(c)} aria-label="Edit">
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              onClick={() => save(cards.filter((x) => x.id !== c.id))}
              aria-label="Delete"
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        ))}
        {!cards.length && !editing && (
          <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            No cards yet. Add your first question and answer.
          </p>
        )}
      </div>
    </div>
  );
}

function CardEditor({
  store,
  card,
  onSave,
  onCancel,
}: {
  store: Store;
  card: Flashcard;
  onSave: (c: Flashcard) => void;
  onCancel: () => void;
}) {
  const [c, setC] = useState(card);
  useEffect(() => setC(card), [card]);
  async function pick(side: "frontImg" | "backImg", f: File | undefined) {
    if (!f) return;
    const { blob } = await compressImage(f, 1200);
    const id = await store.putAsset(blob);
    setC((v) => ({ ...v, [side]: id }));
  }
  return (
    <div className="mb-5 space-y-3 rounded-xl border-2 border-primary/30 bg-card p-4">
      {(["front", "back"] as const).map((side) => (
        <div key={side}>
          <label className="mb-1 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {side === "front" ? "Front (question)" : "Back (answer)"}
            <span className="flex items-center gap-1">
              <label
                className="cursor-pointer rounded p-1 hover:bg-secondary"
                aria-label="Add image"
              >
                <ImagePlus className="h-4 w-4" />
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={(e) =>
                    void pick(side === "front" ? "frontImg" : "backImg", e.target.files?.[0])
                  }
                />
              </label>
              {c[side === "front" ? "frontImg" : "backImg"] && (
                <button
                  onClick={() => setC({ ...c, [side === "front" ? "frontImg" : "backImg"]: null })}
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </span>
          </label>
          <Textarea
            autoFocus={side === "front"}
            value={c[side]}
            onChange={(e) => setC({ ...c, [side]: e.target.value })}
            rows={side === "front" ? 2 : 3}
          />
          <CardImage store={store} id={c[side === "front" ? "frontImg" : "backImg"]} />
        </div>
      ))}
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Done
        </Button>
        <Button disabled={!c.front.trim() && !c.frontImg} onClick={() => onSave(c)}>
          <Check className="h-4 w-4" /> Save card
        </Button>
      </div>
    </div>
  );
}

function BulkAdd({ onAdd, onCancel }: { onAdd: (c: Flashcard[]) => void; onCancel: () => void }) {
  const [text, setText] = useState("");
  const parsed = useMemo(
    () =>
      text
        .split("\n")
        .map((l) => l.split(/\t|\s*[;|]\s*|\s+-\s+/))
        .filter((p) => p[0]?.trim() && p[1]?.trim())
        .map((p) => newCard(p[0]!.trim(), p.slice(1).join(" ").trim())),
    [text],
  );
  return (
    <div className="mb-5 space-y-2 rounded-xl border-2 border-primary/30 bg-card p-4">
      <p className="text-sm font-semibold">
        One card per line: <code>question ; answer</code> (tab, ; or | also work — paste straight
        from a spreadsheet).
      </p>
      <Textarea
        rows={6}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          "Drug of choice for absence seizures ; Ethosuximide\nMost common site of carcinoid tumour ; Small intestine (ileum)"
        }
      />
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button disabled={!parsed.length} onClick={() => onAdd(parsed)}>
          Add {parsed.length} cards
        </Button>
      </div>
    </div>
  );
}

function Study({
  store,
  cards,
  onSave,
  onExit,
}: {
  store: Store;
  cards: Flashcard[];
  onSave: (c: Flashcard[]) => void;
  onExit: () => void;
}) {
  const [queue, setQueue] = useState(() => {
    const due = cards.filter((c) => c.due <= Date.now());
    return (due.length ? due : cards).map((c) => c.id);
  });
  const [flipped, setFlipped] = useState(false);
  const [done, setDone] = useState(0);
  const [all, setAll] = useState(cards);
  const card = all.find((c) => c.id === queue[0]);
  function grade(g: Grade) {
    if (!card) return;
    const next = schedule(card, g);
    const list = all.map((c) => (c.id === card.id ? next : c));
    setAll(list);
    onSave(list);
    setQueue((q) => {
      const rest = q.slice(1);
      return g === 0 ? [...rest, card.id] : rest;
    });
    if (g) setDone((d) => d + 1);
    setFlipped(false);
  }
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === " ") {
        e.preventDefault();
        setFlipped((f) => !f);
      }
      if (flipped && ["1", "2", "3", "4"].includes(e.key)) grade((Number(e.key) - 1) as Grade);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });
  const label = (g: Grade) => {
    if (!card) return "";
    const n = schedule(card, g);
    const d = (n.due - Date.now()) / 86_400_000;
    return d < 1 ? "<1 d" : `${Math.round(d)} d`;
  };
  return (
    <div className="mx-auto flex min-h-[80vh] max-w-2xl flex-col px-4 py-6">
      <div className="mb-4 flex items-center gap-2">
        <Button size="icon" variant="ghost" onClick={onExit} aria-label="Back">
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full bg-accent transition-all"
            style={{ width: `${(done / Math.max(1, done + queue.length)) * 100}%` }}
          />
        </div>
        <span className="text-sm tabular-nums text-muted-foreground">{queue.length} left</span>
        <Button
          size="icon"
          variant="ghost"
          onClick={() => setQueue((q) => [...q].sort(() => Math.random() - 0.5))}
          aria-label="Shuffle"
        >
          <Shuffle className="h-4 w-4" />
        </Button>
      </div>
      {card ? (
        <>
          <button
            onClick={() => setFlipped((f) => !f)}
            className="relative flex min-h-80 flex-1 flex-col items-center justify-center rounded-2xl border bg-card p-8 text-center shadow-sm [perspective:1000px]"
          >
            <span className="absolute left-4 top-3 text-[10px] font-semibold uppercase tracking-widest text-muted-foreground">
              {flipped ? "Answer" : "Question"}
            </span>
            <p className="whitespace-pre-wrap font-display text-2xl text-primary">{card.front}</p>
            <CardImage store={store} id={card.frontImg} />
            {flipped && (
              <>
                <hr className="my-5 w-full" />
                <p className="whitespace-pre-wrap text-lg">{card.back}</p>
                <CardImage store={store} id={card.backImg} />
              </>
            )}
            {!flipped && (
              <span className="absolute bottom-3 text-xs text-muted-foreground">
                Tap or press Space to reveal
              </span>
            )}
          </button>
          {flipped && (
            <div className="mt-4 grid grid-cols-4 gap-2">
              {(
                [
                  [0, "Again", "border-destructive/40 text-destructive"],
                  [1, "Hard", "border-amber-500/40 text-amber-700 dark:text-amber-400"],
                  [2, "Good", "border-primary/40 text-primary"],
                  [3, "Easy", "border-emerald-500/40 text-emerald-700 dark:text-emerald-400"],
                ] as const
              ).map(([g, l, c]) => (
                <button
                  key={g}
                  onClick={() => grade(g)}
                  className={cn("rounded-xl border-2 bg-card py-3 font-semibold", c)}
                >
                  {l}
                  <span className="block text-[10px] font-normal text-muted-foreground">
                    {label(g)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
          <p className="font-display text-3xl text-primary">Session complete</p>
          <p className="text-muted-foreground">{done} cards reviewed.</p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setQueue(all.map((c) => c.id));
                setDone(0);
              }}
            >
              <RotateCcw className="h-4 w-4" /> Cram again
            </Button>
            <Button onClick={onExit}>Back to deck</Button>
          </div>
        </div>
      )}
    </div>
  );
}
