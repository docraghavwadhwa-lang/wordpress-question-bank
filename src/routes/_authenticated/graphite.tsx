import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import { z } from "zod";
import { AppHeader } from "@/components/qbank/AppHeader";
import { Library } from "@/components/graphite/Library";
import { Editor } from "@/components/graphite/Editor";
import { Flashcards } from "@/components/graphite/Flashcards";
import { useAuth } from "@/hooks/use-auth";
import { makeStore } from "@/lib/graphite/store";
import type { Notebook } from "@/lib/graphite/types";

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
  if (!store)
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
