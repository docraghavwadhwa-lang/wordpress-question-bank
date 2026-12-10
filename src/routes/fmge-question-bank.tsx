import { createFileRoute } from "@tanstack/react-router";
import { ExamPageView, examHead } from "@/components/seo/ExamPageView";
import { examBySlug } from "@/seo/content";

const exam = examBySlug("fmge-question-bank")!;

export const Route = createFileRoute("/fmge-question-bank")({ head: () => examHead(exam), component: () => <ExamPageView exam={exam} /> });
