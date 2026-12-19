import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { StickyNote } from "lucide-react";
import { StickyNotesBrowser } from "@/components/qbank/StickyNotesBrowser";
import { StudyPage } from "@/components/qbank/StudyPage";
import { useAuth } from "@/hooks/use-auth";
import { fetchDecks } from "@/lib/qbank";
import { fetchAllNotes } from "@/lib/question-notes";

export const Route = createFileRoute("/_authenticated/sticky-notes")({
  head: () => ({ meta: [{ title: "Sticky notes · Elixir" }] }),
  component: StickyNotesPage,
});

function StickyNotesPage() {
  const { user } = useAuth();
  const decks = useQuery({ queryKey: ["decks"], queryFn: fetchDecks, enabled: !!user });
  const notes = useQuery({ queryKey: ["all-notes", user?.id], queryFn: () => fetchAllNotes(user!.id), enabled: !!user });
  const subjects = new Set((notes.data ?? []).map((n) => n.deckPath.split(" > ")[0])).size;
  return (
    <StudyPage
      title="Sticky notes"
      subtitle="Your notes on solutions, by subject and chapter"
      icon={<StickyNote className="text-amber-300" />}
      tone="amber"
      stats={[
        { label: "Notes", value: notes.isLoading ? "…" : (notes.data?.length ?? 0) },
        { label: "Subjects", value: notes.isLoading ? "…" : subjects },
      ]}
    >
      {user && <StickyNotesBrowser userId={user.id} decks={decks.data ?? []} hideTitle />}
    </StudyPage>
  );
}
