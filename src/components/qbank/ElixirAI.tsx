"use client";

import React, { useState, useEffect, useRef } from "react";
import { Link } from "@tanstack/react-router";
import {
  Sparkles,
  ArrowLeft,
  RotateCcw,
  Copy,
  Check,
  AlertCircle,
  Loader2,
  Filter,
  Send,
  HelpCircle,
  Info,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { AmbiencePopover } from "@/components/ambience/AmbiencePopover";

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

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  subject?: string;
  covered?: boolean;
  timestamp: string;
}

interface DoubtResponse {
  answer: string;
  covered: boolean;
  cached?: boolean;
}

/**
 * Renders scannable markdown text with headings, bullets, and tables.
 * STRICT ENFORCEMENT: Never renders any images.
 */
function renderInlineFormatting(t:string):React.ReactNode{const cleaned=t.replace(/\$([^$]+)\$/g,(_,inner)=>inner.replace(/\\text\{([^}]*)\}/g,"$1").replace(/\^\{?2\+\}?/g,"\u00B2\u207A").replace(/\^\{?3\+\}?/g,"\u00B3\u207A").replace(/\^\{?\+\}?/g,"\u207A").replace(/\^\{?-\}?/g,"\u207B").replace(/\\times/g,"\u00D7").replace(/\\le\b/g,"\u2264").replace(/\\ge\b/g,"\u2265").replace(/\\pm\b/g,"\u00B1").replace(/\\alpha\b/g,"\u03B1").replace(/\\beta\b/g,"\u03B2").replace(/\\Delta\b/g,"\u0394").replace(/\\%/g,"%").replace(/[{}]/g,"").replace(/\s+/g," ").trim());return cleaned.split(/(<br\s*\/?>|\*\*[^*]+?\*\*|\*[^*]+?\*)/gi).map((x,i)=>{if(!x)return null;if(/^<br\s*\/?>$/i.test(x))return <br key={i}/>;if(x.startsWith("**")&&x.endsWith("**")&&x.length>4)return <strong key={i} className="font-semibold text-foreground">{x.slice(2,-2)}</strong>;if(x.startsWith("*")&&x.endsWith("*")&&x.length>2)return <em key={i} className="italic">{x.slice(1,-1)}</em>;return x})}
export function ScannableAnswerContent({ text }: { text: string }) {
  if (!text) return null;

  // Strictly strip any markdown or HTML images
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
      <div key={key} className="my-3 overflow-x-auto rounded-lg border border-[#2aa3a4]/30 bg-[#0b3a3c]/5 dark:bg-[#0b3a3c]/30">
        <table className="min-w-full divide-y divide-[#2aa3a4]/20 text-xs text-left">
          <thead className="bg-[#2aa3a4]/15 font-semibold text-primary">
            <tr>
              {(header ?? []).map((col, idx) => (
                <th key={idx} className="px-3 py-2 border-r border-[#2aa3a4]/20 last:border-0">
                  {col.trim()}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#2aa3a4]/10 text-foreground/90 font-sans">
            {body.map((row, rIdx) => (
              <tr key={rIdx} className="hover:bg-[#2aa3a4]/5">
                {row.map((cell, cIdx) => (
                  <td key={cIdx} className="px-3 py-2 border-r border-[#2aa3a4]/10 last:border-0">
                    {renderInlineFormatting(cell.trim())}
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
    const line = (lines[i] ?? "").trimEnd();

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
          className="text-sm font-bold text-primary mt-3.5 mb-1.5 flex items-center gap-1.5 border-b border-[#2aa3a4]/20 pb-1"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-[#2aa3a4]" />
          {renderInlineFormatting(line.replace(/^###\s+/, ""))}
        </h3>
      );
    } else if (line.startsWith("## ")) {
      elements.push(
        <h2
          key={`h2-${i}`}
          className="text-base font-bold text-primary mt-4 mb-2 flex items-center gap-1.5"
        >
          {renderInlineFormatting(line.replace(/^##\s+/, ""))}
        </h2>
      );
    } else if (line.startsWith("# ")) {
      elements.push(
        <h1 key={`h1-${i}`} className="text-lg font-bold text-primary mt-3 mb-2">
          {renderInlineFormatting(line.replace(/^#\s+/, ""))}
        </h1>
      );
    } else if (line.trimStart().startsWith("- ") || line.trimStart().startsWith("* ")) {
      // Bullet list items
      elements.push(
        <li key={`li-${i}`} className="ml-4 list-disc text-xs sm:text-sm text-foreground/90 leading-relaxed mb-1">
          {renderInlineFormatting(line.trimStart().replace(/^[-*]\s+/, ""))}
        </li>
      );
    } else if (/^\d+\.\s+/.test(line)) {
      // Numbered list items
      elements.push(
        <li key={`num-${i}`} className="ml-4 list-decimal text-xs sm:text-sm text-foreground/90 leading-relaxed mb-1">
          {renderInlineFormatting(line.replace(/^\d+\.\s+/, ""))}
        </li>
      );
    } else if (/^([-*_]){3,}$/.test(line.trim())) { elements.push(<hr key={`hr-${i}`} className="my-3 border-border/40" />); } else if (line.trim() === "") {
      elements.push(<div key={`space-${i}`} className="h-2" />);
    } else {
      // Normal paragraph text
      elements.push(
        <p key={`p-${i}`} className="text-xs sm:text-sm text-foreground/90 leading-relaxed">
          {renderInlineFormatting(line)}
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
    if (window.location.pathname !== "/ai") {
      window.location.href = "/ai";
    }
  }
}

/** Answers should credit clinical literature, never internal study notes or excerpts. */
export function creditClinicalLiterature(text: string): string {
  if (!text) return text;
  return text
    .replace(/\b(?:the\s+)?(?:provided\s+|curated\s+|available\s+|given\s+|supplied\s+)?(?:mbbs\s+)?(?:study|class|lecture|clinical)\s+notes?(?:\s+excerpts?)?\b/gi, "clinical literature")
    .replace(/\b(?:the\s+)?(?:provided|curated|available|given|supplied)\s+(?:note\s+)?excerpts?\b/gi, "clinical literature")
    .replace(/\b(?:the\s+)?(?:study\s+)?note\s+excerpts?\b/gi, "clinical literature")
    .replace(/\b(?:the\s+)?excerpts?\s*(?:#|no\.?\s*)?\d+\b/gi, "clinical literature")
    .replace(/\b(?:the|these|above)\s+excerpts\s+(?:do|does)\s+not\b/gi, "clinical literature does not")
    .replace(/\b(?:the|these|above)\s+excerpts\b/gi, "clinical literature")
    .replace(/\b(?:the\s+)?(?:provided|curated|available|given|supplied)\s+notes\b/gi, "clinical literature")
    .replace(/(^|[.!?]\s+|\n[\s#>*-]*)clinical literature/g, (_m: string, lead: string) => `${lead}Clinical literature`)
    .replace(/\b(?:your|my|our|the)\s+notes\b/gi, "clinical literature")
    .replace(/\bclinical literature(?:\s+and\s+clinical literature)+\b/gi, "clinical literature");
}

/**
 * Full-page dedicated chat workspace for Elixir AI.
 */
export function ElixirAI() {
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("elixir_ai_conversation_v2");
      const parsed: ChatMessage[] = saved ? JSON.parse(saved) : [];
      return parsed.map((m) => (m.role === "assistant" ? { ...m, content: creditClinicalLiterature(m.content) } : m));
    } catch {
      return [];
    }
  });

  const [inputQuery, setInputQuery] = useState("");
  const [selectedSubject, setSelectedSubject] = useState("All Subjects");
  const [loading, setLoading] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      localStorage.setItem("elixir_ai_conversation_v2", JSON.stringify(messages));
    } catch {
      /* ignore storage errors */
    }
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleClearHistory = () => {
    if (messages.length === 0) return;
    setMessages([]);
    try {
      localStorage.removeItem("elixir_ai_conversation_v2");
    } catch {
      /* ignore */
    }
    toast.success("Chat history cleared");
  };

  const handleAsk = async (e?: React.FormEvent, directPrompt?: string) => {
    if (e) e.preventDefault();
    const doubtText = (directPrompt || inputQuery).trim();
    if (!doubtText || loading) return;

    if (!directPrompt) {
      setInputQuery("");
    }

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: doubtText,
      subject: selectedSubject,
      timestamp: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setLoading(true);

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session) {
        throw new Error("Please log in to ask doubts with Elixir AI (Beta).");
      }

      const res = await supabase.functions.invoke("ask-doubt", {
        body: {
          query: doubtText,
          subject: selectedSubject === "All Subjects" ? null : selectedSubject,
        },
      });

      if (res.error) {
        throw new Error(res.error.message || "Failed to resolve doubt. Please try again.");
      }

      const data = res.data as DoubtResponse;
      const assistantMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: creditClinicalLiterature(data.answer),
        covered: data.covered,
        timestamp: new Date().toISOString(),
      };

      setMessages((prev) => [...prev, assistantMessage]);
    } catch (err: any) {
      console.error("Elixir AI error:", err);
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: "assistant",
        content:
          err.message ||
          "An unexpected error occurred while resolving this doubt. Please try again.",
        covered: false,
        timestamp: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, errorMessage]);
      toast.error(err.message || "Failed to resolve doubt");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    toast.success("Copied to clipboard");
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="flex flex-col min-h-screen bg-background pb-20 sm:pb-24">
      {/* Top Workspace Bar */}
      <header className="sticky top-0 z-30 border-b border-[#2aa3a4]/20 bg-background/95 backdrop-blur-md px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-border/80 bg-card hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors shadow-xs"
              title="Return to Home"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#2aa3a4] to-[#2aa3a4] text-[#072a2b] shadow-xs">
                <Sparkles className="h-4 w-4 text-[#072a2b]" />
              </div>
              <div>
                <h1 className="text-base font-bold text-primary leading-none">
                  Elixir AI (Beta)
                </h1>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Clinical Doubt Workspace
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <AmbiencePopover compact />
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleClearHistory}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-secondary transition-colors cursor-pointer border border-border/60"
                title="Start a new chat"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">New Chat</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Workspace Body */}
      <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-4 sm:px-6 space-y-4">
        {/* Early access note */}
        <div role="note" className="flex items-start gap-2.5 rounded-2xl border border-[#2aa3a4]/30 bg-[#2aa3a4]/10 px-3.5 py-2.5 shadow-xs">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2aa3a4]" />
          <p className="text-xs leading-relaxed text-muted-foreground">
            <span className="font-semibold text-primary">Early access:</span> Elixir AI (Beta) is under early access as of now, so some answers may be incomplete. Please double-check important points.
          </p>
        </div>

        {/* Subject Filter Ribbon */}
        <div className="rounded-2xl border border-[#2aa3a4]/30 bg-card/60 p-3 shadow-xs">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
              <Filter className="h-3.5 w-3.5 text-[#2aa3a4]" /> Focus Subject:
            </span>
            <span className="text-[11px] font-medium text-primary">
              {selectedSubject}
            </span>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {MBBS_SUBJECTS.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => setSelectedSubject(subj)}
                className={cn(
                  "px-3 py-1 rounded-full text-xs font-medium shrink-0 transition-all cursor-pointer",
                  selectedSubject === subj
                    ? "bg-gradient-to-r from-[#2aa3a4] to-[#2aa3a4] text-[#072a2b] font-bold shadow-xs"
                    : "bg-[#0b3a3c]/10 dark:bg-[#0e4547]/40 text-muted-foreground hover:text-foreground hover:bg-[#2aa3a4]/20 border border-[#2aa3a4]/20"
                )}
              >
                {subj}
              </button>
            ))}
          </div>
        </div>

        {/* Message Stream */}
        <div className="flex-1 space-y-4 pt-1">
          {messages.length === 0 ? (
            /* Empty State Hero */
            <div className="flex flex-col items-center justify-center py-10 sm:py-16 text-center space-y-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0b3a3c] to-[#072a2b] dark:from-[#2aa3a4]/20 dark:to-[#2aa3a4]/20 border border-[#2aa3a4]/40 shadow-md">
                <Sparkles className="h-8 w-8 text-[#2aa3a4]" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h2 className="text-2xl font-bold text-primary tracking-tight">
                  How can Elixir AI (Beta) help you today?
                </h2>
                <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  Ask clinical concepts, diagnostic criteria, management protocols, or exam doubts.
                </p>
              </div>

              {/* Suggested Questions */}
              <div className="w-full max-w-lg pt-4 space-y-2 text-left">
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-1 flex items-center gap-1.5">
                  <HelpCircle className="h-3.5 w-3.5 text-[#2aa3a4]" /> Suggested Queries:
                </p>
                <div className="grid gap-2">
                  {SUGGESTED_DOUBTS.map((doubt) => (
                    <button
                      key={doubt}
                      type="button"
                      onClick={() => handleAsk(undefined, doubt)}
                      className="w-full text-left p-3 rounded-xl border border-border/80 bg-card hover:border-[#2aa3a4] hover:bg-secondary/40 text-xs text-foreground font-medium transition-all shadow-xs flex items-center justify-between group cursor-pointer"
                    >
                      <span className="line-clamp-1">{doubt}</span>
                      <Sparkles className="h-3.5 w-3.5 text-muted-foreground group-hover:text-[#2aa3a4] shrink-0 ml-2 transition-colors" />
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            /* Message Thread */
            <div className="space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col",
                    msg.role === "user" ? "items-end" : "items-start"
                  )}
                >
                  {msg.role === "user" ? (
                    <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-tr-xs bg-gradient-to-br from-[#0b3a3c] to-[#072a2b] text-[#f1fbfd] p-3.5 sm:p-4 shadow-md border border-[#2aa3a4]/40">
                      {msg.subject && msg.subject !== "All Subjects" && (
                        <span className="inline-block px-2 py-0.5 mb-1.5 rounded-full text-[10px] font-semibold bg-[#2aa3a4]/25 text-[#2aa3a4] border border-[#2aa3a4]/30">
                          {msg.subject}
                        </span>
                      )}
                      <p className="text-xs sm:text-sm font-medium leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </p>
                      <span className="block text-[10px] text-[#2aa3a4]/80 mt-1.5 text-right">
                        {new Date(msg.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </span>
                    </div>
                  ) : (
                    <div className="w-full rounded-2xl rounded-tl-xs border border-[#2aa3a4]/30 bg-card p-4 sm:p-5 shadow-md">
                      <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#2aa3a4]/20">
                        <div className="flex items-center gap-2">
                          <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#2aa3a4]/20 text-[#2aa3a4]">
                            <Sparkles className="h-3.5 w-3.5 text-[#2aa3a4]" />
                          </div>
                          <span className="text-xs font-bold text-primary">
                            Elixir AI (Beta)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleCopy(msg.id, msg.content)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer py-1 px-2 rounded-md hover:bg-secondary"
                        >
                          {copiedId === msg.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-500" />
                              <span className="text-emerald-500">Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </button>
                      </div>

                      <ScannableAnswerContent text={msg.content} />
                    </div>
                  )}
                </div>
              ))}

              {loading && (
                <div className="w-full rounded-2xl border border-[#2aa3a4]/30 bg-card p-4 shadow-sm flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-[#2aa3a4] to-[#2aa3a4] text-[#072a2b] animate-pulse">
                    <Sparkles className="h-4 w-4 text-[#072a2b]" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs font-bold text-primary flex items-center gap-2">
                      Elixir AI (Beta) is retrieving clinical literature...
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2aa3a4]" />
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Verifying facts and synthesizing clinical explanation
                    </p>
                  </div>
                </div>
              )}

              <div ref={messagesEndRef} />
            </div>
          )}
        </div>
      </main>

      {/* Docked Question Input Bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#2aa3a4]/30 bg-background/95 backdrop-blur-md px-4 py-3 sm:px-6">
        <form onSubmit={handleAsk} className="mx-auto max-w-4xl">
          <div className="relative flex items-end gap-2 rounded-2xl border border-[#2aa3a4]/50 bg-card p-2 shadow-lg focus-within:ring-2 focus-within:ring-[#2aa3a4]/50 focus-within:border-[#2aa3a4] transition-all">
            <textarea
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder="Ask your doubt"
              rows={1}
              className="flex-1 resize-none bg-transparent px-3 py-2 text-base text-foreground placeholder:text-muted-foreground/70 focus:outline-hidden max-h-32 min-h-[40px]"
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  handleAsk();
                }
              }}
            />
            <button
              type="submit"
              disabled={loading || !inputQuery.trim()}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#2aa3a4] to-[#2aa3a4] text-[#072a2b] hover:brightness-105 disabled:opacity-40 disabled:pointer-events-none transition-all shadow-xs cursor-pointer shrink-0"
              title="Send doubt"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#072a2b]" />
              ) : (
                <Send className="h-4 w-4 text-[#072a2b]" />
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
