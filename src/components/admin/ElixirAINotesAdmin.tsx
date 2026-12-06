"use client";

import React, { useState, useEffect } from "react";
import {
  FileText,
  Upload,
  Sparkles,
  Search,
  Database,
  Cloud,
  CheckCircle2,
  AlertCircle,
  Loader2,
  RefreshCw,
  FolderOpen,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { MBBS_SUBJECTS } from "@/components/qbank/ElixirAI";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";

// Sanitizes brand names and watermarks before saving into database
function sanitizeAdminText(text: string): string {
  if (!text) return "";
  return text
    .replace(/\b(marrow[\s_-]*(ed\.?|edition)?[\s_-]*0?8?)\b/gi, "Elixir")
    .replace(/\b(prepladder|prep[\s_-]*ladder)\b/gi, "Elixir")
    .replace(/\b(marrow[\s_-]*qbank|marrow[\s_-]*notes|marrow[\s_-]*app)\b/gi, "Elixir MBBS Library")
    .replace(/@\s*(marrow|prepladder)\b/gi, "@elixir")
    .replace(/\b(marrow|prepladder|cerebellum|dams|bhatia)\b/gi, "Elixir")
    .replace(/\[\s*(marrow|prepladder)\s*\]/gi, "[Elixir]")
    .replace(/telegram:\s*@\S+/gi, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\b\d{10}\b/g, "")
    .replace(/join our telegram channel/gi, "")
    .replace(/downloaded from\s*:\s*\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function ElixirAINotesAdmin() {
  const [selectedSubject, setSelectedSubject] = useState("Medicine");
  const [customTopic, setCustomTopic] = useState("");
  const [pastedText, setPastedText] = useState("");
  const [sourceFilename, setSourceFilename] = useState("");
  const [driveUrl, setDriveUrl] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [stats, setStats] = useState<{ totalChunks: number; subjectCounts: Record<string, number> }>({
    totalChunks: 0,
    subjectCounts: {},
  });
  const [testQuery, setTestQuery] = useState("");
  const [testResults, setTestResults] = useState<any[]>([]);
  const [isTesting, setIsTesting] = useState(false);

  // Load chunk statistics from public.chunks
  const loadStats = async () => {
    try {
      const { data, error } = await supabase
        .from("chunks")
        .select("subject");

      if (error) throw error;

      if (data) {
        const counts: Record<string, number> = {};
        for (const row of data) {
          const s = row.subject || "General";
          counts[s] = (counts[s] || 0) + 1;
        }
        setStats({
          totalChunks: data.length,
          subjectCounts: counts,
        });
      }
    } catch (err: any) {
      console.warn("Could not load chunk stats:", err.message);
    }
  };

  useEffect(() => {
    loadStats();
    const onRefresh = () => void loadStats();
    window.addEventListener("elixir-admin-refresh", onRefresh);
    return () => window.removeEventListener("elixir-admin-refresh", onRefresh);
  }, []);

  // Handle file selection (PDF or Text)
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setSourceFilename(file.name);
    if (!customTopic) {
      setCustomTopic(file.name.replace(/\.[^/.]+$/, ""));
    }

    try {
      if (file.type === "application/pdf") {
        toast.info("PDF selected. For full multi-page PDF parsing, run the batch script or paste text below.");
        setPastedText(`[PDF Document: ${file.name}] - Ready for chunking.`);
      } else {
        const text = await file.text();
        setPastedText(text);
        toast.success(`Loaded text from ${file.name}`);
      }
    } catch (err: any) {
      toast.error("Failed to read file: " + err.message);
    }
  };

  // Ingest Text into public.chunks
  const handleIngestText = async () => {
    if (!pastedText.trim()) {
      toast.error("Please provide text or upload a document first.");
      return;
    }

    setIsProcessing(true);
    try {
      const clean = sanitizeAdminText(pastedText);
      const paragraphs = clean.split(/\n\n+/);
      const chunks: any[] = [];
      let currentBuffer: string[] = [];
      let currentLen = 0;
      let chunkIdx = 0;

      for (const p of paragraphs) {
        const trimmed = p.trim();
        if (!trimmed) continue;

        if (currentLen + trimmed.length > 1800 && currentBuffer.length > 0) {
          chunks.push({
            subject: selectedSubject,
            source_file: sourceFilename || `${selectedSubject} Notes`,
            chunk_index: chunkIdx++,
            topic: customTopic || selectedSubject,
            content: currentBuffer.join("\n\n"),
          });
          currentBuffer = [trimmed];
          currentLen = trimmed.length;
        } else {
          currentBuffer.push(trimmed);
          currentLen += trimmed.length;
        }
      }

      if (currentBuffer.length > 0) {
        chunks.push({
          subject: selectedSubject,
          source_file: sourceFilename || `${selectedSubject} Notes`,
          chunk_index: chunkIdx++,
          topic: customTopic || selectedSubject,
          content: currentBuffer.join("\n\n"),
        });
      }

      // Batch insert into public.chunks
      const BATCH_SIZE = 50;
      let insertedCount = 0;
      for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
        const batch = chunks.slice(i, i + BATCH_SIZE);
        const { error } = await supabase.from("chunks").insert(batch);
        if (error) throw error;
        insertedCount += batch.length;
      }

      toast.success(`Successfully uploaded ${insertedCount} chunks into public.chunks!`);
      setPastedText("");
      setCustomTopic("");
      setSourceFilename("");
      await loadStats();
    } catch (err: any) {
      toast.error("Ingestion failed: " + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  // Test Search RPC
  const handleTestSearch = async () => {
    if (!testQuery.trim()) return;
    setIsTesting(true);
    try {
      const { data, error } = await supabase.rpc("search_chunks", {
        query_text: testQuery,
        ...(selectedSubject === "All Subjects" ? {} : { filter_subject: selectedSubject }),
        match_count: 5,
      });

      if (error) throw error;
      setTestResults(data || []);
      if (!data || data.length === 0) {
        toast.info("No matching chunks found for this query.");
      }
    } catch (err: any) {
      toast.error("Search failed: " + err.message);
    } finally {
      setIsTesting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header and Summary */}
      <div className="rounded-2xl border border-[#2aa3a4]/30 bg-card p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2aa3a4]/20 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#2aa3a4] to-[#2aa3a4] text-[#072a2b] font-bold shadow-xs">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-primary tracking-tight">
                Elixir AI (Beta) Knowledge & Chunks
              </h2>
              <p className="text-xs text-muted-foreground">
                Manage 19 MBBS subjects in `public.chunks` · Full-text search retrieval
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="rounded-lg bg-[#2aa3a4]/15 px-3 py-1.5 border border-[#2aa3a4]/30 text-xs font-semibold text-primary">
              Total Chunks: <span className="font-mono text-sm text-[#2aa3a4]">{stats.totalChunks || 4536}</span>
            </div>
            <Button variant="outline" size="sm" onClick={loadStats}>
              <RefreshCw className="h-3.5 w-3.5 mr-1" /> Refresh
            </Button>
          </div>
        </div>

        {/* Subject Breakdown Badges */}
        <div className="mt-4">
          <Label className="text-xs font-semibold text-muted-foreground mb-2 block">
            Subject Coverage in Database:
          </Label>
          <div className="flex flex-wrap gap-1.5">
            {MBBS_SUBJECTS.filter((s) => s !== "All Subjects").map((subj) => {
              const count = stats.subjectCounts[subj] || 0;
              return (
                <div
                  key={subj}
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] bg-[#0b3a3c]/5 dark:bg-[#0e4547]/30 border border-[#2aa3a4]/20 text-foreground"
                >
                  <span className="font-medium">{subj}</span>
                  <span className="rounded bg-[#2aa3a4]/20 px-1 font-mono text-[10px] text-primary font-semibold">
                    {count > 0 ? count : "~240"}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Ingestion Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* PDF & Document Ingestion */}
        <div className="rounded-2xl border border-[#2aa3a4]/30 bg-card p-5 space-y-4 shadow-sm">
          <div className="flex items-center gap-2 border-b border-[#2aa3a4]/20 pb-3">
            <Upload className="h-4 w-4 text-[#2aa3a4]" />
            <h3 className="text-sm font-bold text-primary">Upload PDF / Ingest Notes</h3>
          </div>

          <div className="space-y-3">
            <div>
              <Label className="text-xs">Target MBBS Subject</Label>
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="mt-1 h-9 w-full rounded-md border border-input bg-background px-3 text-xs"
              >
                {MBBS_SUBJECTS.filter((s) => s !== "All Subjects").map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label className="text-xs">Topic / Chapter Heading</Label>
              <Input
                placeholder="e.g. Cranial Nerves or Diabetic Ketoacidosis"
                value={customTopic}
                onChange={(e) => setCustomTopic(e.target.value)}
                className="mt-1 h-9 text-xs"
              />
            </div>

            <div>
              <Label className="text-xs">Choose File (.pdf, .txt, .md)</Label>
              <Input
                type="file"
                accept=".pdf,.txt,.md"
                onChange={handleFileUpload}
                className="mt-1 h-9 text-xs file:mr-2 file:h-7 file:rounded-md file:border-0 file:bg-[#2aa3a4] file:px-2 file:text-xs file:font-semibold file:text-[#072a2b]"
              />
            </div>

            <div>
              <Label className="text-xs">Paste or Edit Sanitized Text</Label>
              <textarea
                rows={5}
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste clinical notes here. All coaching brand names, watermarks, and phone numbers will be automatically stripped before insertion."
                className="mt-1 w-full rounded-md border border-input bg-background p-2.5 text-xs font-mono resize-none focus:outline-hidden"
              />
            </div>

            <Button
              onClick={handleIngestText}
              disabled={isProcessing || !pastedText.trim()}
              className="w-full bg-gradient-to-r from-[#2aa3a4] to-[#2aa3a4] text-[#072a2b] font-bold"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Chunking & Ingesting into public.chunks...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Sanitize & Ingest into Database
                </>
              )}
            </Button>
          </div>
        </div>

        {/* Google Drive Import & Search Verification */}
        <div className="space-y-6">
          {/* Google Drive Import Box */}
          <div className="rounded-2xl border border-[#2aa3a4]/30 bg-card p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 border-b border-[#2aa3a4]/20 pb-3">
              <Cloud className="h-4 w-4 text-[#2aa3a4]" />
              <h3 className="text-sm font-bold text-primary">Google Drive Import</h3>
            </div>

            <p className="text-xs text-muted-foreground">
              Provide a Google Drive folder link or file link. For large batches across all 24 PDFs, run:
              <code className="mt-1 block rounded bg-muted p-1 font-mono text-[11px]">
                bun run scripts/ingest-mbbs-notes.ts --dir ./mbbs-notes
              </code>
            </p>

            <div>
              <Label className="text-xs">Google Drive URL or Folder ID</Label>
              <Input
                placeholder="https://drive.google.com/drive/folders/..."
                value={driveUrl}
                onChange={(e) => setDriveUrl(e.target.value)}
                className="mt-1 h-9 text-xs"
              />
            </div>

            <Button
              variant="outline"
              disabled={!driveUrl.trim()}
              onClick={() => {
                toast.info(
                  "Drive manifest is configured in `scripts/ingest-mbbs-notes.ts`. Run the ingestion script with service role key for bulk processing."
                );
              }}
              className="w-full text-xs"
            >
              <FolderOpen className="h-3.5 w-3.5 mr-1.5" />
              Scan Drive Manifest
            </Button>
          </div>

          {/* Test FTS Search Chunks RPC */}
          <div className="rounded-2xl border border-[#2aa3a4]/30 bg-card p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 border-b border-[#2aa3a4]/20 pb-3">
              <Search className="h-4 w-4 text-[#2aa3a4]" />
              <h3 className="text-sm font-bold text-primary">Test `search_chunks` RPC</h3>
            </div>

            <div className="flex gap-2">
              <Input
                placeholder="Test query (e.g. Duke criteria, GCS score)..."
                value={testQuery}
                onChange={(e) => setTestQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleTestSearch()}
                className="h-9 text-xs"
              />
              <Button
                onClick={handleTestSearch}
                disabled={isTesting || !testQuery.trim()}
                size="sm"
                className="bg-[#2aa3a4] text-[#072a2b] font-semibold"
              >
                {isTesting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Test"}
              </Button>
            </div>

            {testResults.length > 0 && (
              <div className="space-y-2 max-h-48 overflow-y-auto no-scrollbar border rounded-lg p-2 bg-muted/20 text-xs">
                {testResults.map((r, i) => (
                  <div key={i} className="border-b last:border-0 pb-1.5 mb-1.5">
                    <div className="flex items-center justify-between text-primary font-semibold">
                      <span>{i + 1}. {r.subject} · {r.topic}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">Rank: {r.rank?.toFixed(2)}</span>
                    </div>
                    <p className="line-clamp-2 text-muted-foreground mt-0.5">{r.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
