import { createFileRoute } from "@tanstack/react-router";
import { ElixirAI } from "@/components/qbank/ElixirAI";

export const Route = createFileRoute("/ai")({
  head: () => ({
    meta: [
      { title: "Elixir AI — Clinical Doubt Workspace" },
      {
        name: "description",
        content:
          "Instant MBBS clinical doubt resolution and concept clarification powered by Elixir AI.",
      },
    ],
  }),
  component: ElixirAI,
});
