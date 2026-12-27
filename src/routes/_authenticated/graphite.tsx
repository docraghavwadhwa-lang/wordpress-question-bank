import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/qbank/AppHeader";
import { Library } from "@/components/graphite/Library";
import { Editor } from "@/components/graphite/Editor";
import { Flashcards } from "@/components/graphite/Flashcards";
import { useAuth } from "@/hooks/use-auth";
import { makeStore } from "@/lib/graphite/store";
import type { Notebook } from "@/lib/graphite/types";
import { readGraphiteOpen, saveGraphiteOpen } from "@/lib/graphite/resume";

export const Route = createFileRoute("/_authenticated/graphite")({
  validateSearch: z.object({ nb: z.string().optional(), deck: z.string().optional() }),
  head: () => ({ meta: [{ title: "Graphite · Elixir" }] }),
  component: GraphitePage,
});

function GraphitePage() {
  const { user } = useAuth();
  const { nb, deck } = Route.useSearch();
  const navigate = useNavigate({ from: "/graphite" });
  const store = useMemo(() => (user ? makeStore(user.id) : null), [user]);
  const close = useCallback(() => void navigate({ search: {} }), [navigate]);
  const open = useCallback(
    (n: Notebook) =>
      void navigate({ search: n.kind === "flashcards" ? { deck: n.id } : { nb: n.id } }),
    [navigate],
  );
  const uid = user?.id;
  // Coming back to Graphite reopens the notebook or deck that was open when the
  // reader left (bottom tab, another page, app in background) — no digging in folders.
  // Closing it with the back arrow returns to the library and forgets it.
  const resumeChecked = useRef(false);
  const [resuming, setResuming] = useState(false);
  useEffect(() => {
    if (!uid || resumeChecked.current) return;
    resumeChecked.current = true;
    if (nb || deck) return;
    const last = readGraphiteOpen(uid);
    if (!last) return;
    setResuming(true);
    void navigate({
      search: last.kind === "deck" ? { deck: last.id } : { nb: last.id },
      replace: true,
    });
  }, [uid, nb, deck, navigate]);
  const prevOpen = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!uid) return;
    const openNow = nb ? `nb:${nb}` : deck ? `deck:${deck}` : undefined;
    if (nb) saveGraphiteOpen(uid, { kind: "nb", id: nb });
    else if (deck) saveGraphiteOpen(uid, { kind: "deck", id: deck });
    else if (prevOpen.current) saveGraphiteOpen(uid, null);
    if (openNow) setResuming(false);
    prevOpen.current = openNow;
  }, [uid, nb, deck]);
  if (!store || resuming)
    return (
      <div className="grid min-h-screen place-items-center text-muted-foreground">Loading…</div>
    );
  if (nb) return <Editor key={nb} store={store} notebookId={nb} onClose={close} />;
  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      {deck ? (
        <Flashcards key={deck} store={store} notebookId={deck} onClose={close} />
      ) : (
        <Library store={store} onOpen={open} />
      )}
    </div>
  );
}
