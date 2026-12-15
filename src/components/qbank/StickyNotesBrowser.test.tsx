import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { Deck } from "@/lib/qbank";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
vi.mock("@/lib/question-notes", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/question-notes")>(),
  fetchAllNotes: async () => [
    { questionId: 1, deckPath: "Anatomy > 01. General Embryology > Gametogenesis", note: { id: "n1", text: "Spermatogenesis takes 74 days", color: "teal", created_at: "2026-01-01", updated_at: "2026-01-01" } },
  ],
}));
import { StickyNotesBrowser } from "./StickyNotesBrowser";

afterEach(cleanup);
const deck = (path: string, depth: number): Deck => ({ path, depth, subject: path.split(" > ")[0]!, question_count: 1, is_free: false } as Deck);

it("opens subject, then chapter, and shows each note under its topic name", async () => {
  const decks = [deck("Anatomy", 1), deck("Anatomy > 01. General Embryology", 2), deck("Anatomy > 02. Histology", 2), deck("Anatomy > 01. General Embryology > Gametogenesis", 3)];
  render(<QueryClientProvider client={new QueryClient()}><StickyNotesBrowser userId="u" decks={decks} /></QueryClientProvider>);
  fireEvent.click(await screen.findByRole("button", { name: /Anatomy/ }));
  expect(screen.getByText("Sticky notes by chapter")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: /01\. General Embryology/ }));
  expect(screen.getByText("Gametogenesis")).toBeTruthy();
  expect(screen.getByText("Spermatogenesis takes 74 days")).toBeTruthy();
});
