import { createFileRoute } from "@tanstack/react-router";
import { canonical } from "@/lib/seo";
import { HomeScreen } from "@/components/qbank/HomeScreen";

const TITLE = "Quizzes — NEET PG, INI-CET & FMGE question banks | Elixir";
const DESCRIPTION =
  "Pick a subject and practise chapter-wise MCQs, previous year papers and image-based questions on Elixir.";

export const Route = createFileRoute("/quizzes")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      ...canonical("/quizzes").meta,
    ],
    links: canonical("/quizzes").links,
  }),
  component: QuizzesRoute,
});

function QuizzesRoute() {
  return <HomeScreen quizzes />;
}
