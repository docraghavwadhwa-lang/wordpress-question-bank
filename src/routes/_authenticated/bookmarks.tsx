import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bookmark } from "lucide-react";
import { Bookmarks } from "@/components/qbank/Bookmarks";
import { StudyPage } from "@/components/qbank/StudyPage";
import { useAuth } from "@/hooks/use-auth";
import { fetchMarked, groupBookmarks } from "@/lib/qbank";
import { setPendingPick } from "@/lib/pending-pick";

export const Route = createFileRoute("/_authenticated/bookmarks")({
  head: () => ({ meta: [{ title: "Bookmarks · Elixir" }] }),
  component: () => <MarkedPage kind="bookmarks" />,
});

export function MarkedPage({ kind }: { kind: "bookmarks" | "mistakes" }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const marked = useQuery({ queryKey: ["marked", user?.id], queryFn: fetchMarked, enabled: !!user });
  const list = marked.data?.[kind] ?? [];
  const subjects = groupBookmarks(list).length;
  const mistakes = kind === "mistakes";
  return (
    <StudyPage
      title={mistakes ? "Mistake vault" : "Bookmarks"}
      subtitle={mistakes ? "Questions you got wrong, ready to revisit" : "Questions you saved for later"}
      icon={mistakes ? <MistakeIcon /> : <Bookmark className="text-[#5fcfcb]" />}
      tone={mistakes ? "rose" : "teal"}
      stats={[
        { label: mistakes ? "To revisit" : "Saved", value: marked.isLoading ? "…" : list.length },
        { label: "Subjects", value: marked.isLoading ? "…" : subjects },
      ]}
    >
      <Bookmarks
        kind={kind}
        hideTitle
        marked={list}
        loading={marked.isLoading}
        error={!!marked.error}
        onPick={(p) => { setPendingPick(p); void navigate({ to: "/" }); }}
      />
    </StudyPage>
  );
}

function MistakeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="#fda4af" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" /><line x1="12" x2="12" y1="8" y2="12" /><line x1="12" x2="12.01" y1="16" y2="16" />
    </svg>
  );
}
