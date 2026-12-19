import { createFileRoute } from "@tanstack/react-router";
import { MarkedPage } from "./bookmarks";

export const Route = createFileRoute("/_authenticated/mistake-vault")({
  head: () => ({ meta: [{ title: "Mistake vault · Elixir" }] }),
  component: () => <MarkedPage kind="mistakes" />,
});
