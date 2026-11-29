import { Link, useLocation } from "@tanstack/react-router";
import { BarChart3, House, NotebookPen, Users, Sparkles } from "lucide-react";
import { useFeatures } from "./FeatureGate";
import { cn } from "@/lib/utils";
import type { FeatureKey } from "@/lib/features";
import { openElixirAI } from "./ElixirAI";

/** Persistent navigation bar across the app: Home | Q-Banks | Elixir AI | Homies | Progress */
export function BottomNav({ onHome }: { onHome?: (() => void) | undefined }) {
  const features = useFeatures();
  const { pathname, hash } = useLocation();

  type TabItem =
    | {
        type: "link";
        label: string;
        icon: typeof House;
        to: string;
        hash: string;
        active: boolean;
        feat: FeatureKey | null;
      }
    | {
        type: "action";
        label: string;
        icon: typeof Sparkles;
        action: () => void;
        feat: null;
      };

  const tabs: TabItem[] = [
    {
      type: "link",
      label: "Home",
      icon: House,
      to: "/",
      hash: "",
      active: pathname === "/" && hash !== "qbanks",
      feat: null,
    },
    {
      type: "link",
      label: "Q-Banks",
      icon: NotebookPen,
      to: "/",
      hash: "qbanks",
      active: pathname === "/" && hash === "qbanks",
      feat: "qbanks" as FeatureKey,
    },
    {
      type: "link",
      label: "Elixir AI",
      icon: Sparkles,
      to: "/ai",
      hash: "",
      active: pathname.startsWith("/ai"),
      feat: null,
    },
    {
      type: "link",
      label: "Homies",
      icon: Users,
      to: "/homies",
      hash: "",
      active: pathname.startsWith("/homies") || pathname.startsWith("/library"),
      feat: null,
    },
    {
      type: "link",
      label: "Progress",
      icon: BarChart3,
      to: "/stats",
      hash: "",
      active: pathname.startsWith("/stats"),
      feat: "progress" as FeatureKey,
    },
  ];

  const visibleTabs = tabs.filter((t) => !t.feat || features.enabled(t.feat));
  const gridColsClass =
    visibleTabs.length === 5
      ? "grid-cols-5"
      : visibleTabs.length === 4
      ? "grid-cols-4"
      : visibleTabs.length === 3
      ? "grid-cols-3"
      : "grid-cols-2";

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className={cn("mx-auto grid max-w-lg", gridColsClass)}>
        {visibleTabs.map((t) =>
          t.type === "link" ? (
            <Link
              key={t.label}
              to={t.to}
              hash={t.hash}
              preload={t.to === "/stats" || t.to === "/homies" ? "render" : "intent"}
              onClick={() => {
                if (t.label !== "Progress" && t.label !== "Homies") onHome?.();
                window.scrollTo({ top: 0 });
              }}
              className={cn(
                "relative flex flex-col items-center gap-1 py-2 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider transition-colors",
                t.active ? "text-primary" : "text-muted-foreground hover:text-foreground"
              )}
            >
              {t.active && <span className="absolute inset-x-3 sm:inset-x-4 top-0 h-0.5 rounded-full bg-accent" />}
              <t.icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={t.active ? 2.2 : 1.6} />
              {t.label}
            </Link>
          ) : (
            <button
              key={t.label}
              type="button"
              onClick={t.action}
              aria-label="Ask Doubt with Elixir AI"
              className="relative flex flex-col items-center gap-1 py-2 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider transition-colors text-[#013c44] dark:text-[#43a9af] hover:text-[#43a9af] cursor-pointer"
            >
              <div className="flex h-5 w-5 sm:h-6 sm:w-6 items-center justify-center rounded-full bg-[#43a9af]/20 dark:bg-[#43a9af]/30 border border-[#43a9af]/40">
                <Sparkles className="h-3.5 w-3.5 sm:h-4 sm:w-4 text-[#4ba09f] dark:text-[#43a9af]" />
              </div>
              <span className="font-bold">{t.label}</span>
            </button>
          )
        )}
      </div>
    </nav>
  );
}
