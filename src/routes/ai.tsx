import { createFileRoute } from "@tanstack/react-router";
import { ElixirAI } from "@/components/qbank/ElixirAI";

export const Route = createFileRoute("/ai")({
  head: () => ({
    meta: [
      { name: "robots", content: "noindex, follow" },
      { title: "Elixir AI (Beta) — Clinical Doubt Workspace" },
      {
        name: "description",
        content:
          "Instant MBBS clinical doubt resolution and concept clarification powered by Elixir AI (Beta).",
      },
      { property: "og:title", content: "Elixir AI (Beta) — Clinical Doubt Workspace" },
      { property: "og:description", content: "Instant MBBS clinical doubt resolution and concept clarification powered by Elixir AI (Beta)." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ElixirAI,
});
