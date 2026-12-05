import { useState, useEffect } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useQuery } from "@tanstack/react-query";
import { fetchProfile } from "@/lib/profile";
import { useLibraryTimer } from "@/contexts/LibraryTimerContext";
import { AppHeader } from "@/components/qbank/AppHeader";
import { BottomNav } from "@/components/qbank/BottomNav";
import { StudyTogetherView } from "@/components/library/StudyTogetherView";
import { StudyBuddiesTab } from "@/components/library/StudyBuddiesTab";
import { LibraryLeaderboards } from "@/components/library/LibraryLeaderboards";
import { Users, Flame, Trophy } from "lucide-react";

export const Route = createFileRoute("/_authenticated/friends")({
  validateSearch: (search: Record<string, unknown>) => ({
    // "homies" is the old name of the Friends tab; keep old links working.
    tab: (search['tab'] === "homies" ? "friends" : (search['tab'] as "friends" | "rooms" | "leaderboard")) || undefined,
  }),
  head: () => ({
    meta: [
      { title: "Friends & Study Together — Elixir" },
      { name: "description", content: "Connect with medical students, join study rooms and track your focus with Elixir." },
      { property: "og:title", content: "Friends & Study Together — Elixir" },
      { property: "og:description", content: "Connect with medical students, join study rooms and track your focus with Elixir." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: FriendsRouteComponent,
});

function FriendsRouteComponent() {
  const { user } = useAuth();
  const { openOverlay } = useLibraryTimer();
  const search = Route.useSearch();
  const [activeTab, setActiveTab] = useState<"friends" | "rooms" | "leaderboard">(
    search.tab || "friends"
  );

  useEffect(() => {
    if (search.tab) {
      setActiveTab(search.tab);
    }
  }, [search.tab]);

  const profileQuery = useQuery({
    queryKey: ["profile", user?.id],
    queryFn: () => (user ? fetchProfile(user.id) : Promise.resolve(null)),
    enabled: !!user,
  });

  if (!user) return null;

  return (
    <div className="min-h-screen bg-[#072a2b] text-[#f3fbfb] flex flex-col pb-28">
      <AppHeader />

      <main className="mx-auto max-w-4xl w-full px-4 py-5 sm:py-8 space-y-6 flex-1">
        {/* Navigation Tabs Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#0e4547] pb-4">
          <div>
            <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#5fcfcb] tracking-tight">
              Friends & Study Together
            </h1>
            <p className="text-xs text-[#f3fbfb]/70 mt-1">
              Live accountability, peer study rooms, and medical college leaderboards.
            </p>
          </div>

          {/* Segmented Filter Control - 3 Equal Width Tabs (Friends -> Study Rooms -> Leaderboards) */}
          <div className="grid grid-cols-3 w-full sm:w-96 gap-1 p-1 rounded-xl bg-[#0e4547]/50 border border-[#0e4547]">
            <button
              type="button"
              onClick={() => setActiveTab("friends")}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "friends"
                  ? "bg-[#5fcfcb] text-[#072a2b] shadow-sm font-bold"
                  : "text-[#f3fbfb]/70 hover:text-[#f3fbfb] hover:bg-[#0e4547]"
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Friends</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("rooms")}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "rooms"
                  ? "bg-[#5fcfcb] text-[#072a2b] shadow-sm font-bold"
                  : "text-[#f3fbfb]/70 hover:text-[#f3fbfb] hover:bg-[#0e4547]"
              }`}
            >
              <Flame className="h-3.5 w-3.5" />
              <span>Study Rooms</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("leaderboard")}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-all ${
                activeTab === "leaderboard"
                  ? "bg-[#5fcfcb] text-[#072a2b] shadow-sm font-bold"
                  : "text-[#f3fbfb]/70 hover:text-[#f3fbfb] hover:bg-[#0e4547]"
              }`}
            >
              <Trophy className="h-3.5 w-3.5" />
              <span>Leaderboards</span>
            </button>
          </div>
        </div>

        {/* Tab Content */}
        {activeTab === "friends" && (
          <StudyBuddiesTab currentUserId={user.id} />
        )}

        {activeTab === "rooms" && (
          <StudyTogetherView
            currentUserId={user.id}
            userCollege={profileQuery.data?.college ?? null}
            onBackToTimer={openOverlay}
          />
        )}

        {activeTab === "leaderboard" && (
          <LibraryLeaderboards currentUserId={user.id} currentUserProfile={profileQuery.data ?? null} />
        )}
      </main>

      <BottomNav />
    </div>
  );
}
