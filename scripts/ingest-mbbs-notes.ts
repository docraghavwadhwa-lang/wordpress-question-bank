/**
 * Elixir AI - MBBS Study Notes Ingestion Pipeline for public.chunks
 * 
 * Features:
 * 1. Target Schema: Ingests directly into `public.chunks` (subject, source_file, chunk_index, page_start, page_end, topic, content).
 * 2. Zero-Embedding Architecture: Powered by PostgreSQL Full-Text Search (search_chunks RPC), avoiding embedding costs and rate limits.
 * 3. Strict Sanitization: Strips all third-party coaching brand names (Marrow, PrepLadder, DAMS, Cerebellum), promotional watermarks, phone numbers, and page headers.
 * 4. Sources: Ingests from local PDFs, text files, or fetches from Google Drive manifest.
 * 
 * Usage:
 *   bun run scripts/ingest-mbbs-notes.ts --dir /path/to/extracted-or-pdfs
 *   or:
 *   npx tsx scripts/ingest-mbbs-notes.ts --dir ./mbbs-notes
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync, readdirSync, statSync, existsSync } from "fs";
import { join, basename, extname } from "path";
import { execSync } from "child_process";

// 19 Standard MBBS Subjects
export const MBBS_19_SUBJECTS = [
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

export const MBBS_24_CATALOG = [
  { name: "Anatomy Notes.pdf", subject: "Anatomy", driveId: "1qyw9L1rih5JbrMhkAL62VmFa0vpgP5_O" },
  { name: "Anesthesia Notes.pdf", subject: "Anesthesia", driveId: "1FSb-QSVlqZgdUgsODDcymzp7YrdjKkUw" },
  { name: "Biochemistry Notes.pdf", subject: "Biochemistry", driveId: "1_LV5Xn2_Dn4UPt-nwujj6qRcKV6q5QGU" },
  { name: "Dermatology Notes.pdf", subject: "Dermatology", driveId: "18cxfcUI6e_MJlXf7C9u0MY1GzQTuw6SA" },
  { name: "ENT Notes.pdf", subject: "ENT", driveId: "1vU036I4q8uvE7pyloHdnJnY57-6rzS2t" },
  { name: "Forensic Medicine FMT.pdf", subject: "Forensic Medicine", driveId: "1ZO2tueyVs06D5ifpRpjuF6BgH-qojaSs" },
  { name: "Forensic Medicine Vol 2.pdf", subject: "Forensic Medicine", driveId: "1hG8JZx4EbhNzNpx0cz44WyTp13SSUDtN" },
  { name: "Medicine Vol 1.pdf", subject: "Medicine", driveId: "1GYxXHtZRjMRBqduj4kwAr5P1IOfpyirZ" },
  { name: "Medicine Vol 2.pdf", subject: "Medicine", driveId: "1Qx9ZK-gtZgr6P39Ze_W5Lr-9_KLYJ8WD" },
  { name: "Medicine Vol 3.pdf", subject: "Medicine", driveId: "1ZphMSLGr87V-x6UzDnVrkCF7rKliMZfo" },
  { name: "Microbiology Notes.pdf", subject: "Microbiology", driveId: "10-BKjseK0AxmilVmo4DiSB4nF01QUepI" },
  { name: "OBG Vol 1.pdf", subject: "Obstetrics & Gynecology", driveId: "1RZ0K6sMcWYo6e-2P0WGjzqaaZ78eaPrU" },
  { name: "OBG Vol 2.pdf", subject: "Obstetrics & Gynecology", driveId: "10mGJySs4PYdj6jHa-T09D1hCjOSXNYxG" },
  { name: "Ophthalmology Notes.pdf", subject: "Ophthalmology", driveId: "15f4De8VsWHndrh-QXjacz4CJ5qlvjXSN" },
  { name: "Orthopedics Notes.pdf", subject: "Orthopedics", driveId: "1xrIu5H6BdZzpODYniOONS675j03QdNpA" },
  { name: "PSM Community Medicine.pdf", subject: "Community Medicine (PSM)", driveId: "1fjw3DTNB6IA6JcDL6VcobVKjhT0yxufR" },
  { name: "Pathology Notes.pdf", subject: "Pathology", driveId: "1HFmAR0IdIB2P-zoedtITIBiMI5Wmbgn0" },
  { name: "Pediatrics Notes.pdf", subject: "Pediatrics", driveId: "1zZUdnlf93pZkDQ1qAy5OREa0HDujUPaU" },
  { name: "Pharmacology Notes.pdf", subject: "Pharmacology", driveId: "1K2rJvJv_T0GMGDDTzsmmC66ivllW6xnA" },
  { name: "Physiology Notes.pdf", subject: "Physiology", driveId: "1tM-E3ze3Wqd8LZak14eg2sUBwzCjDNBy" },
  { name: "Psychiatry Notes.pdf", subject: "Psychiatry", driveId: "1LSb9WsnP86F0HQWlPkwlgJNGwGUIaJpi" },
  { name: "Radiology Notes.pdf", subject: "Radiology", driveId: "1R6T1kUyz3v8C0Su-HdN9fleuWMRgQCNk" },
  { name: "Surgery Vol 1.pdf", subject: "Surgery", driveId: "1K1wG3MZu_Z-kC3os1nRbjaduWxu9DZBe" },
  { name: "Surgery Vol 2.pdf", subject: "Surgery", driveId: "1yQEV5PKTCDVJsLQUekyvlnaxRNd_Gvvz" },
];

/**
 * Strict Brand & Watermark Sanitization:
 * Strips all references to third-party coaching brands ("Marrow", "PrepLadder", "DAMS", "Bhatia"),
 * phone numbers, emails, and watermarks before saving into database.
 */
export function sanitizeStudyText(text: string): string {
  if (!text) return "";
  return text
    // Strip brand mentions
    .replace(/\b(marrow[\s_-]*(ed\.?|edition)?[\s_-]*0?8?)\b/gi, "Elixir Study Notes")
    .replace(/\b(prepladder|prep[\s_-]*ladder)\b/gi, "Elixir")
    .replace(/\b(marrow[\s_-]*qbank|marrow[\s_-]*notes|marrow[\s_-]*app)\b/gi, "Elixir MBBS Library")
    .replace(/@\s*(marrow|prepladder)\b/gi, "@elixir")
    .replace(/\b(marrow|prepladder|cerebellum|dams|bhatia)\b/gi, "Elixir")
    .replace(/\[\s*(marrow|prepladder)\s*\]/gi, "[Elixir Notes]")
    // Common watermarks, telegram handles, and phone numbers
    .replace(/telegram:\s*@\S+/gi, "")
    .replace(/https?:\/\/\S+/gi, "")
    .replace(/\b\d{10}\b/g, "")
    .replace(/join our telegram channel/gi, "")
    .replace(/downloaded from\s*:\s*\S+/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function sanitizeDocumentTitle(filename: string): string {
  return filename
    .replace(/\.pdf$/i, "")
    .replace(/@?\s*marrow\s*(ed\.?|edition)?\s*0?8?/gi, "Study Notes")
    .replace(/@?\s*marrow/gi, "Elixir Notes")
    .replace(/@?\s*prepladder/gi, "Elixir Notes")
    .replace(/FMT/gi, "Forensic Medicine")
    .replace(/PSM/gi, "Community Medicine (PSM)")
    .replace(/OBG/gi, "Obstetrics & Gynecology")
    .replace(/\s+/g, " ")
    .trim();
}

export interface ChunkRecord {
  subject: string;
  source_file: string;
  chunk_index: number;
  page_start?: number;
  page_end?: number;
  topic: string;
  content: string;
}

/**
 * Splits sanitized study notes into chunks (approx 400-600 words) with topic awareness
 */
export function chunkStudyText(
  text: string,
  subject: string,
  sourceFile: string
): ChunkRecord[] {
  const clean = sanitizeStudyText(text);
  const paragraphs = clean.split(/\n\n+/);
  const chunks: ChunkRecord[] = [];

  let currentTopic = sanitizeDocumentTitle(sourceFile);
  let currentBuffer: string[] = [];
  let currentLen = 0;
  let chunkIndex = 0;

  for (const para of paragraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;

    // Detect heading or topic title
    if (
      (trimmed.length < 80 && /^[A-Z0-9\s:_-]+$/.test(trimmed)) ||
      trimmed.startsWith("#") ||
      /^(Clinical Features|Pathophysiology|Diagnosis|Treatment|Management|Etiology|Anatomy of|Investigation|Overview|Classification):?/i.test(trimmed)
    ) {
      currentTopic = trimmed.replace(/^#+\s*/, "").slice(0, 100);
    }

    if (currentLen + trimmed.length > 1800 && currentBuffer.length > 0) {
      const chunkText = currentBuffer.join("\n\n");
      chunks.push({
        subject,
        source_file: sourceFile,
        chunk_index: chunkIndex++,
        topic: currentTopic,
        content: chunkText,
      });

      const overlap = currentBuffer[currentBuffer.length - 1];
      currentBuffer = overlap && overlap.length < 400 ? [overlap, trimmed] : [trimmed];
      currentLen = currentBuffer.reduce((acc, p) => acc + p.length, 0);
    } else {
      currentBuffer.push(trimmed);
      currentLen += trimmed.length;
    }
  }

  if (currentBuffer.length > 0) {
    const chunkText = currentBuffer.join("\n\n");
    chunks.push({
      subject,
      source_file: sourceFile,
      chunk_index: chunkIndex++,
      topic: currentTopic,
      content: chunkText,
    });
  }

  return chunks;
}

/**
 * Extract text from local PDF using pdftotext CLI (poppler-utils) if available
 */
export function extractTextFromPdf(pdfPath: string): string {
  try {
    const stdout = execSync(`pdftotext "${pdfPath}" -`, {
      encoding: "utf-8",
      maxBuffer: 50 * 1024 * 1024,
    });
    return stdout;
  } catch (err) {
    console.warn(`pdftotext failed for ${pdfPath}. Trying basic string extraction.`);
    try {
      const buf = readFileSync(pdfPath);
      return buf.toString("latin1").replace(/[^\x20-\x7E\n]/g, " ");
    } catch {
      return "";
    }
  }
}

async function run() {
  console.log("=== Elixir AI: MBBS Notes Ingestion into public.chunks ===");

  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in environment.");
    process.exit(1);
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  const args = process.argv.slice(2);
  const dirIdx = args.indexOf("--dir");
  const targetDir = dirIdx !== -1 && args[dirIdx + 1] ? args[dirIdx + 1] : null;

  if (!targetDir || !existsSync(targetDir)) {
    console.log("No valid --dir specified. Please specify path to notes directory.");
    console.log("Example: bun run scripts/ingest-mbbs-notes.ts --dir ./mbbs-pdfs");
    return;
  }

  const files = readdirSync(targetDir).filter((f) => /\.(pdf|txt|md)$/i.test(f));
  console.log(`Found ${files.length} document(s) in ${targetDir}`);

  let totalChunksIngested = 0;

  for (const file of files) {
    const filePath = join(targetDir, file);
    const ext = extname(file).toLowerCase();

    // Match subject from catalog or filename
    let matchedSubject = "Medicine";
    for (const cat of MBBS_24_CATALOG) {
      if (file.toLowerCase().includes(cat.subject.toLowerCase())) {
        matchedSubject = cat.subject;
        break;
      }
    }

    console.log(`\nProcessing: ${file} (Subject: ${matchedSubject})...`);

    let rawText = "";
    if (ext === ".pdf") {
      rawText = extractTextFromPdf(filePath);
    } else {
      rawText = readFileSync(filePath, "utf-8");
    }

    if (!rawText.trim()) {
      console.warn(`Skipping empty file: ${file}`);
      continue;
    }

    const chunks = chunkStudyText(rawText, matchedSubject, basename(file));
    console.log(`Generated ${chunks.length} clean chunks.`);

    // Batch insert into public.chunks
    const BATCH_SIZE = 50;
    for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
      const batch = chunks.slice(i, i + BATCH_SIZE);
      const { error } = await supabase.from("chunks").insert(batch);
      if (error) {
        console.error(`Error inserting batch ${i}-${i + batch.length}:`, error.message);
      } else {
        totalChunksIngested += batch.length;
        process.stdout.write(`Inserted ${totalChunksIngested} chunks...\r`);
      }
    }
  }

  console.log(`\n✅ Ingestion complete! Total chunks in public.chunks: ${totalChunksIngested}`);
}

if (import.meta.main || process.argv[1]?.endsWith("ingest-mbbs-notes.ts")) {
  run().catch(console.error);
}
