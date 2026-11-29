"use client";

import React, { useState } from "react";
import {
  Sparkles,
  Search,
  BookOpen,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  ShieldCheck,
  X,
  ChevronRight,
  Filter,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export const MBBS_SUBJECTS = [
  "All Subjects",
  "Anatomy",
  "Physiology",
  "Biochemistry",
  "Pathology",
  "Pharmacology",
  "Microbiology",
  "Forensic Medicine",
  "Community Medicine (PSM)",
  "ENT",
  "Ophthalmology",
  "Medicine",
  "Surgery",
  "Obstetrics & Gynecology",
  "Pediatrics",
  "Dermatology",
  "Psychiatry",
  "Radiology",
  "Orthopedics",
  "Anesthesia",
];

const SUGGESTED_DOUBTS = [
  "Modified Duke criteria for Infective Endocarditis",
  "Glasgow Coma Scale (GCS) scoring breakdown",
  "Parkland formula for burn fluid resuscitation",
  "Stages of labor and active phase management",
  "Cushing triad vs Beck triad differences",
];

interface DoubtResponse {
  answer: string;
  covered: boolean;
  cached?: boolean;
}

/**
 * Renders scannable markdown text with headings, bullets, and tables.
 * STRICT ENFORCEMENT: Never renders any images.
 */
function ScannableAnswerContent({ text }: { text: string }) {
  if (!text) return null;

  // Strip any markdown or HTML images
  const clean = text
    .replace(/!\[.*?\]\(.*?\)/gi, "")
    .replace(/<img[^>]*>/gi, "");

  const lines = clean.split("\n");
  const elements: React.ReactNode[] = [];
  let tableRows: string[][] = [];
  let inTable = false;

  const flushTable = (key: string) => {
    if (tableRows.length === 0) return;
    const header = tableRows[0];
    const body = tableRows.slice(1).filter((r) => !r.every((c) => /^[-:| ]+$/.test(c)));

    elements.push(
      <div key={key} className="my-3 overflow-x-auto rounded-lg border border-[#43a9af]/30 bg-[#013c44]/5 dark:bg-[#013c44]/30">
        <table className="min-w-full divide-y divide-[#43a9af]/20 text-xs text-left">
          <thead className="bg-[#4ba09f]/15 font-semibold text-primary">
            <tr>
              {header.map((col, idx) => (
                <th key={idx} className="px-3 py-2 border-r border-[#43a9af]/20 last:border-0">
                  {col.trim()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#43a9af]/10 text-foreground/90 font-sans">
            {body.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-[#43a9af]/5">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3 py-2 border-r border-[#43a9af]/10 last:border-0">
                    {cell.trim()}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    tableRows = [];
    inTable = false;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();

    // Markdown Table Detection
    if (line.trim().startsWith("|") && line.trim().endsWith("|")) {
      const cells = line
        .split("|")
        .slice(1, -1)
        .map((c) => c.trim());
      tableRows.push(cells);
      inTable = true;
      continue;
    } else if (inTable) {
      flushTable(`table-${i}`);
    }

    // Markdown Headings
    if (line.startsWith("### ")) {
      elements.push(
        <h3
          key={`h3-${i}`}
          className="text-sm font-bold text-primary mt-4 mb-1.5 flex items-center gap-1.5 border-b border-[#43a9af]/20 pb-1"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#4ba09f]" />
          {line.replace(/^###\s+/, "")}
        </h3>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h2
          key={`h2-${i}`}
          className="text-base font-bold text-primary mt-4 mb-2 flex items-center gap-1.5"
        >
          {line.replace(/^##\s+/, "")}
        </h2>
      );
    } else if (line.startsWith("# ")) {
      elements.push(
        <h1 key={`h1-${i}`} className="text-lg font-bold text-primary mt-3 mb-2">
          {line.replace(/^#\s+/, "")}
        </h1>
      );
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      // Bullet list items
      elements.push(
        <li key={`li-${i}`} className="ml-4 list-disc text-xs sm:text-sm text-foreground/90 leading-relaxed mb-1">
          {line.replace(/^[-*]\s+/, "")}
        </li>
      );
    } else if (/^\d+\.\s+/.test(line)) {
      // Numbered list items
      elements.push(
        <li key={`num-${i}`} className="ml-4 list-decimal text-xs sm:text-sm text-foreground/90 leading-relaxed mb-1">
          {line.replace(/^\d+\.\s+/, "")}
        </li>
      );
    } else if (line.trim() === "") {
      elements.push(<div key={`space-${i}`} className="h-2" />);
    } else {
      // Normal paragraph text
      elements.push(
        <p key={`p-${i}`} className="text-xs sm:text-sm text-foreground/90 leading-relaxed">
          {line}
        </p>
      );
    }
  }

  if (inTable) {
    flushTable("table-end");
  }

  return <div className="space-y-1">{elements}</div>;
}

export function openElixirAI() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("open-elixir-ai"));
  }
}

export function ElixirAI({
  isOpen: controlledIsOpen,
  onClose: controlledOnClose,
}: {
  isOpen?: boolean;
  onClose?: () => void;
} = {}) {
  const [internalOpen, setInternalOpen] = useState(false);
  const isOpen = controlledIsOpen !== undefined ? controlledIsOpen : internalOpen;

  const handleClose = () => {
    setInternalOpen(false);
    controlledOnClose?.();
  };

  React.useEffect(() => {
    const handleOpen = () => setInternalOpen(true);
    window.addEventListener("open-elixir-ai", handleOpen);
    return () => window.removeEventListener("open-elixir-ai", handleOpen);
  }, []);

  const [query, setQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("All Subjects");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<DoubtResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // All React hooks are strictly above this early return
  if (!isOpen) return null;

  async function handleAsk(e?: React.FormEvent, customQuery?: string) {
    if (e) e.preventDefault();
    const doubtText = (customQuery || query).trim();
    if (!doubtText || loading) return;

    if (customQuery) {
      setQuery(customQuery);
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error("Please log in to ask doubts with Elixir AI.");
      }

      const res = await supabase.functions.invoke("ask-doubt", {
        body: {
          query: doubtText,
          subject: selectedSubject === "All Subjects" ? null : selectedSubject,
        },
      });

      if (res.error) {
        throw new Error(res.error.message || "Failed to solve doubt. Please try again.");
      }

      setResult(res.data as DoubtResponse);
    } catch (err: any) {
      console.error("Elixir AI error:", err);
      setError(err.message || "An unexpected error occurred. Please try again.");
      toast.error(err.message || "Failed to resolve doubt");
    } finally {
      setLoading(false);
    }
  }

  function handleCopy() {
    if (!result?.answer) return;
    navigator.clipboard.writeText(result.answer);
    setCopied(true);
    toast.success("Answer copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in-0 duration-200">
      <div
        className="relative w-full max-w-2xl max-h-[92vh] flex flex-col rounded-2xl bg-card border border-[#43a9af]/30 dark:border-[#0D4347] shadow-2xl overflow-hidden font-sans"
        role="dialog"
        aria-modal="true"
        aria-labelledby="elixir-ai-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#43a9af]/20 bg-gradient-to-r from-[#013c44]/10 via-transparent to-[#4ba09f]/10 dark:from-[#013c44]/40">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#4ba09f] to-[#43a9af] text-[#082428] font-bold shadow-xs">
              <Sparkles className="h-5 w-5 text-[#082428]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="elixir-ai-title" className="text-base font-bold text-primary tracking-tight">
                  Elixir AI
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#43a9af]/15 text-[#013c44] dark:text-[#43a9af] border border-[#43a9af]/30">
                  <ShieldCheck className="h-3 w-3 text-[#4ba09f]" /> Grounded in 19 MBBS Subjects
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                Ask your MBBS doubts · Strictly verified from our clinical notes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:text-foreground hover:bg-[#43a9af]/10 transition-colors cursor-pointer"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 no-scrollbar">
          {/* Subject Filter Pills */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-[#4ba09f]" /> Filter by Subject:
            </label>
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {MBBS_SUBJECTS.map((subj) => (
                <button
                  key={subj}
                  type="button"
                  onClick={() => setSelectedSubject(subj)}
                  className={cn(
                    "px-3 py-1 rounded-full text-xs font-medium shrink-0 transition-all cursor-pointer",
                    selectedSubject === subj
                      ? "bg-gradient-to-r from-[#4ba09f] to-[#43a9af] text-[#082428] font-bold shadow-xs"
                      : "bg-[#013c44]/10 dark:bg-[#0D4347]/40 text-muted-foreground hover:text-foreground hover:bg-[#43a9af]/20 border border-[#43a9af]/20"
                  )}
                >
                  {subj}
                </button>
              ))}
            </div>
          </div>

          {/* Question Input Form */}
          <form onSubmit={handleAsk} className="relative">
            <div className="relative rounded-xl border border-[#43a9af]/40 dark:border-[#0D4347] bg-background shadow-xs focus-within:ring-2 focus-within:ring-[#4ba09f]/50 focus-within:border-[#4ba09f] transition-all">
              <textarea
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Type your MBBS doubt (e.g. diagnostic criteria, drug of choice, management protocol)..."
                rows={3}
                className="w-full resize-none bg-transparent p-3.5 text-sm text-foreground placeholder:text-muted-foreground/70 focus:outline-hidden"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleAsk();
                  }
                }}
              />
              <div className="flex items-center justify-between px-3 py-2 border-t border-[#43a9af]/20 bg-[#013c44]/5 dark:bg-[#013c44]/30">
                <span className="text-[11px] text-muted-foreground">
                  Press Enter to submit
                </span>
                <button
                  type="submit"
                  disabled={loading || !query.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-gradient-to-r from-[#4ba09f] to-[#43a9af] text-[#082428] hover:brightness-105 disabled:opacity-50 disabled:pointer-events-none transition-all shadow-xs cursor-pointer"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Verifying Notes...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Solve Doubt</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>

          {/* Quick Suggestions (if no result yet) */}
          {!result && !loading && (
            <div className="space-y-2 pt-1">
              <span className="text-xs font-semibold text-muted-foreground">
                High-Yield Examples:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {SUGGESTED_DOUBTS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => handleAsk(undefined, suggestion)}
                    className="flex items-center justify-between p-2.5 rounded-xl border border-[#43a9af]/20 bg-[#013c44]/5 dark:bg-[#0D4347]/30 hover:bg-[#43a9af]/15 text-left text-xs text-foreground transition-all cursor-pointer group"
                  >
                    <span className="line-clamp-1">{suggestion}</span>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="p-3.5 rounded-xl border border-destructive/40 bg-destructive/10 text-destructive text-xs flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Answer Display */}
          {result && (
            <div className="space-y-3 pt-1">
              <div className="rounded-xl border border-[#43a9af]/30 dark:border-[#0D4347] bg-card p-4 space-y-3 shadow-xs">
                <div className="flex items-center justify-between border-b border-[#43a9af]/20 pb-2.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                    <BookOpen className="h-4 w-4 text-[#4ba09f]" />
                    <span>Clinical Explanation</span>
                    {result.cached && (
                      <span className="text-[10px] text-muted-foreground font-normal">
                        · Cached
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        <span className="text-emerald-500 font-medium">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>

                {/* Scannable Markdown Text (No Images Rendered, No Sources Leaked) */}
                <ScannableAnswerContent text={result.answer} />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
