import { useEffect, useRef, useState } from "react";
import { formatFocusDuration } from "@/lib/apothecary";
import { quoteForDay, todayKey } from "@/lib/daily";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useStreak } from "@/hooks/use-streak";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Share2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

/** The day's focus is shown as a vial that fills towards this many hours. */
const GOAL_HOURS = 6;
const W = 1080;
const H = 1920;

export type FocusCardData = {
  name: string;
  handle?: string | null | undefined;
  seconds: number;
  vials: number;
  streak: number;
  subject: string;
  quote: string;
  date: Date;
};

export interface ShareableStudyCardProps {
  userName: string;
  userHandle?: string | null | undefined;
  college?: string | null | undefined;
  todaySeconds: number;
  completedVials: number;
  mcqsSolvedToday: number;
  currentStreak?: number;
  currentSubject?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const cut = lines.slice(0, maxLines);
    let last = cut[maxLines - 1] ?? "";
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1);
    cut[maxLines - 1] = `${last.trimEnd()}…`;
    return cut;
  }
  return lines;
}

function spaced(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, spacing: number, align: "left" | "center" | "right") {
  // letterSpacing is not supported everywhere, so space the letters by hand.
  const chars = [...text];
  const width = chars.reduce((s, c) => s + ctx.measureText(c).width, 0) + spacing * (chars.length - 1);
  let cx = align === "center" ? x - width / 2 : align === "right" ? x - width : x;
  const prev = ctx.textAlign;
  ctx.textAlign = "left";
  for (const c of chars) {
    ctx.fillText(c, cx, y);
    cx += ctx.measureText(c).width + spacing;
  }
  ctx.textAlign = prev;
}

/** Draws the whole card. `phase` moves the liquid surface so the preview can gently animate. */
export function drawFocusCard(ctx: CanvasRenderingContext2D, d: FocusCardData, phase = 0) {
  const serif = "'Newsreader', Georgia, serif";
  const sans = "'Montserrat', 'Hanken Grotesk', sans-serif";
  ctx.clearRect(0, 0, W, H);

  // Background: deep teal with two soft lights and a faint dotted lattice.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#041b1c");
  bg.addColorStop(0.55, "#072a2b");
  bg.addColorStop(1, "#0b3a3c");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (const [x, y, r, c] of [
    [880, 260, 520, "rgba(95,207,203,0.20)"],
    [140, 1500, 600, "rgba(226,191,98,0.10)"],
  ] as const) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.fillStyle = "rgba(95,207,203,0.07)";
  for (let y = 40; y < H; y += 48) for (let x = 40; x < W; x += 48) ctx.fillRect(x, y, 3, 3);

  // Header: wordmark and date.
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#f3fbfb";
  ctx.font = `italic 500 76px ${serif}`;
  ctx.textAlign = "left";
  ctx.fillText("elixir", 90, 170);
  ctx.fillStyle = "#5fcfcb";
  ctx.font = `600 24px ${sans}`;
  const date = d.date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }).toUpperCase();
  spaced(ctx, date, W - 90, 160, 5, "right");
  ctx.fillStyle = "rgba(95,207,203,0.25)";
  ctx.fillRect(90, 214, W - 180, 2);

  // Focus time.
  ctx.fillStyle = "#5fcfcb";
  ctx.font = `700 26px ${sans}`;
  spaced(ctx, "TODAY'S FOCUS", W / 2, 320, 12, "center");
  ctx.fillStyle = "#f3fbfb";
  ctx.textAlign = "center";
  ctx.font = `500 172px ${serif}`;
  ctx.fillText(formatFocusDuration(d.seconds), W / 2, 500);

  // The vial: a round-bottom flask that fills towards the day's goal.
  const cx = W / 2;
  const cy = 940;
  const R = 230;
  const neckW = 128;
  const neckTop = 590;
  const fill = Math.max(0, Math.min(1, d.seconds / (GOAL_HOURS * 3600)));
  const body = new Path2D();
  const a = Math.asin(neckW / 2 / R);
  body.moveTo(cx - neckW / 2, neckTop);
  body.lineTo(cx - neckW / 2, cy - R * Math.cos(a));
  body.arc(cx, cy, R, -Math.PI / 2 - a, -Math.PI / 2 + a, true);
  body.lineTo(cx + neckW / 2, neckTop);
  body.closePath();
  // Glow behind the glass.
  const glow = ctx.createRadialGradient(cx, cy + 40, 40, cx, cy, R + 140);
  glow.addColorStop(0, `rgba(95,207,203,${0.18 + fill * 0.3})`);
  glow.addColorStop(1, "rgba(95,207,203,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(cx - R - 160, cy - R - 160, (R + 160) * 2, (R + 160) * 2);
  ctx.fillStyle = "rgba(243,251,251,0.04)";
  ctx.fill(body);
  // Liquid.
  ctx.save();
  ctx.clip(body);
  const bottom = cy + R;
  const top = neckTop + 40;
  const level = bottom - (bottom - top) * (0.06 + fill * 0.9);
  const liquid = ctx.createLinearGradient(0, level, 0, bottom);
  liquid.addColorStop(0, "#7fe0db");
  liquid.addColorStop(1, "#178c8e");
  ctx.fillStyle = liquid;
  ctx.beginPath();
  ctx.moveTo(cx - R - 10, bottom + 10);
  for (let x = cx - R - 10; x <= cx + R + 10; x += 6) {
    ctx.lineTo(x, level + Math.sin(x / 38 + phase) * 9 + Math.sin(x / 17 - phase * 1.4) * 4);
  }
  ctx.lineTo(cx + R + 10, bottom + 10);
  ctx.closePath();
  ctx.fill();
  // Bubbles.
  ctx.fillStyle = "rgba(243,251,251,0.35)";
  for (let i = 0; i < 9; i++) {
    const bx = cx - R * 0.6 + ((i * 97) % (R * 1.2));
    const span = bottom - level - 30;
    if (span <= 0) break;
    const by = bottom - 30 - ((i * 61 + phase * 40) % span);
    ctx.beginPath();
    ctx.arc(bx, by, 5 + (i % 3) * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  // Glass outline and highlight.
  ctx.strokeStyle = "rgba(243,251,251,0.75)";
  ctx.lineWidth = 6;
  ctx.stroke(body);
  ctx.strokeStyle = "rgba(243,251,251,0.35)";
  ctx.lineWidth = 10;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.arc(cx, cy, R - 34, Math.PI * 1.08, Math.PI * 1.32);
  ctx.stroke();
  // Golden cork.
  const cork = ctx.createLinearGradient(0, neckTop - 70, 0, neckTop + 6);
  cork.addColorStop(0, "#f1d68a");
  cork.addColorStop(1, "#b88a2e");
  ctx.fillStyle = cork;
  rr(ctx, cx - neckW / 2 - 14, neckTop - 66, neckW + 28, 74, 18);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  rr(ctx, cx - neckW / 2 - 2, neckTop - 56, neckW + 4, 12, 6);
  ctx.fill();

  ctx.fillStyle = "rgba(243,251,251,0.7)";
  ctx.font = `500 28px ${sans}`;
  ctx.textAlign = "center";
  ctx.fillText(`${Math.round(fill * 100)}% of a ${GOAL_HOURS}-hour day`, W / 2, cy + R + 58);

  // Stats.
  const stats: [string, string][] = [
    [String(d.vials), "VIALS SEALED"],
    [String(d.streak), "DAY STREAK"],
    [d.subject, "SUBJECT"],
  ];
  const colW = (W - 180) / 3;
  const sy = 1395;
  rr(ctx, 90, sy - 120, W - 180, 200, 36);
  ctx.fillStyle = "rgba(243,251,251,0.05)";
  ctx.fill();
  ctx.strokeStyle = "rgba(95,207,203,0.25)";
  ctx.lineWidth = 2;
  ctx.stroke();
  stats.forEach(([v, l], i) => {
    const x = 90 + colW * i + colW / 2;
    ctx.fillStyle = "#f3fbfb";
    ctx.textAlign = "center";
    let size = 76;
    ctx.font = `500 ${size}px ${serif}`;
    while (ctx.measureText(v).width > colW - 40 && size > 34) {
      size -= 4;
      ctx.font = `500 ${size}px ${serif}`;
    }
    ctx.fillText(v, x, sy);
    ctx.fillStyle = "#5fcfcb";
    ctx.font = `700 20px ${sans}`;
    spaced(ctx, l, x, sy + 48, 4, "center");
    if (i > 0) {
      ctx.fillStyle = "rgba(95,207,203,0.2)";
      ctx.fillRect(90 + colW * i, sy - 80, 2, 120);
    }
  });

  // Quote of the day.
  const qy = 1545;
  ctx.fillStyle = "#e2bf62";
  ctx.font = `700 22px ${sans}`;
  spaced(ctx, "QUOTE OF THE DAY", W / 2, qy, 8, "center");
  ctx.fillStyle = "#f3fbfb";
  ctx.font = `italic 400 44px ${serif}`;
  const lines = wrap(ctx, `“${d.quote}”`, W - 220, 3);
  lines.forEach((ln, i) => ctx.fillText(ln, W / 2, qy + 70 + i * 56));

  // Footer.
  ctx.fillStyle = "rgba(95,207,203,0.25)";
  ctx.fillRect(90, 1790, W - 180, 2);
  ctx.textAlign = "left";
  ctx.fillStyle = "#f3fbfb";
  ctx.font = `600 30px ${sans}`;
  const who = d.name.trim() ? `Dr. ${d.name.trim().replace(/^Dr\.?\s*/i, "")}` : "Elixir scholar";
  ctx.fillText(who.length > 26 ? `${who.slice(0, 25)}…` : who, 90, 1850);
  if (d.handle) {
    ctx.fillStyle = "rgba(243,251,251,0.55)";
    ctx.font = `500 22px ${sans}`;
    ctx.fillText(`@${d.handle}`, 90, 1884);
  }
  ctx.textAlign = "right";
  ctx.fillStyle = "#5fcfcb";
  ctx.font = `600 24px ${sans}`;
  ctx.fillText("elixir.nirmayacare.com", W - 90, 1856);
}

async function ensureFonts() {
  if (typeof document === "undefined" || !document.fonts) return;
  await Promise.allSettled([
    document.fonts.load("500 172px Newsreader"),
    document.fonts.load("italic 400 44px Newsreader"),
    document.fonts.load("700 26px Montserrat"),
    document.fonts.load("600 30px Montserrat"),
  ]);
}

export function ShareableStudyCardModal({
  userName,
  userHandle,
  todaySeconds,
  completedVials,
  currentStreak = 0,
  currentSubject = "Focus",
  open,
  onOpenChange,
}: ShareableStudyCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [busy, setBusy] = useState(false);
  const data: FocusCardData = {
    name: userName,
    handle: userHandle,
    seconds: todaySeconds,
    vials: completedVials,
    streak: currentStreak,
    subject: currentSubject || "Focus",
    quote: quoteForDay(todayKey()),
    date: new Date(),
  };
  const key = JSON.stringify({ ...data, date: todayKey() });

  // Live preview: the same drawing that is exported, with the liquid gently moving.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || open === false) return;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let alive = true;
    const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    void ensureFonts().then(() => {
      if (!alive) return;
      const t0 = performance.now();
      const loop = (t: number) => {
        drawFocusCard(ctx, data, ((t - t0) / 1000) * 1.6);
        if (!still) raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, open]);

  const exportCard = async (action: "download" | "share") => {
    setBusy(true);
    try {
      await ensureFonts();
      const out = document.createElement("canvas");
      out.width = W;
      out.height = H;
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("Could not draw the card");
      drawFocusCard(ctx, data, 0.8);
      const dataUrl = out.toDataURL("image/png");
      const fileName = `Elixir-Focus-${todayKey()}.png`;
      const text = "My focus today on Elixir";

      if (Capacitor.isNativePlatform()) {
        const base64 = dataUrl.split(",")[1];
        if (!base64) throw new Error("Could not create the image");
        if (action === "download") {
          try {
            await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Documents, recursive: true });
            toast.success("Focus card saved to Documents");
            return;
          } catch {
            /* fall through to the share sheet so the user can save it */
          }
        }
        const file = await Filesystem.writeFile({ path: fileName, data: base64, directory: Directory.Cache, recursive: true });
        await Share.share({ title: "Elixir focus card", text, url: file.uri, dialogTitle: "Share your focus card" });
        return;
      }

      if (action === "share" && typeof navigator !== "undefined" && navigator.canShare) {
        try {
          const blob = await (await fetch(dataUrl)).blob();
          const file = new File([blob], fileName, { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: "Elixir focus card", text });
            return;
          }
        } catch (e) {
          if ((e as Error)?.name === "AbortError") return;
        }
      }
      const link = document.createElement("a");
      link.download = fileName;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
      toast.success("Focus card downloaded");
    } catch (e) {
      toast.error((e as Error)?.message || "Could not create the focus card");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog {...(open === undefined ? {} : { open })} {...(onOpenChange === undefined ? {} : { onOpenChange })}>
      <DialogContent className="max-h-[94vh] max-w-[min(26rem,94vw)] overflow-y-auto border-[#0e4547] bg-[#051f20] p-5 text-[#f3fbfb] no-scrollbar">
        <DialogHeader className="text-left">
          <DialogTitle className="flex items-center gap-2 font-display text-xl text-[#f3fbfb]">
            <Sparkles className="h-4 w-4 text-[#5fcfcb]" /> Your focus card
          </DialogTitle>
          <DialogDescription className="text-xs text-[#f3fbfb]/65">
            A story-sized card of today, with Elixir's quote of the day.
          </DialogDescription>
        </DialogHeader>
        <div className="focus-card-stage relative mx-auto mt-1 w-full max-w-[19rem]">
          <span aria-hidden className="focus-card-halo" />
          <canvas
            ref={canvasRef}
            aria-label="Preview of your focus card"
            className="focus-card-canvas relative block aspect-[9/16] w-full rounded-[1.4rem] shadow-[0_30px_70px_-30px_rgba(95,207,203,0.55)] ring-1 ring-[#5fcfcb]/25"
          />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button
            onClick={() => void exportCard("download")}
            disabled={busy}
            variant="outline"
            className="gap-2 border-[#5fcfcb]/40 bg-transparent font-semibold text-[#9be7e3] hover:bg-[#0e4547] hover:text-[#f3fbfb]"
          >
            <Download className="h-4 w-4" /> Save
          </Button>
          <Button
            onClick={() => void exportCard("share")}
            disabled={busy}
            className="gap-2 bg-[#5fcfcb] font-bold text-[#072a2b] hover:bg-[#7fe0db]"
          >
            <Share2 className="h-4 w-4" /> Share
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export function ShareableStudyCard({
  onClose,
  todayFocusHours,
  sealedVialsCount,
  currentStreak,
  currentSubject,
}: {
  onClose: () => void;
  todayFocusHours: number;
  sealedVialsCount: number;
  currentStreak?: number;
  currentSubject?: string;
}) {
  const { user } = useAuth();
  const live = useStreak(user?.id);
  const [profile, setProfile] = useState<{ full_name?: string | null; handle?: string | null } | null>(null);
  useEffect(() => {
    if (!user?.id) return;
    let live = true;
    void supabase
      .from("profiles")
      .select("full_name, handle")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }) => {
        if (live) setProfile((data as typeof profile) ?? null);
      });
    return () => {
      live = false;
    };
  }, [user?.id]);
  const meta = (user?.user_metadata ?? {}) as { full_name?: string; name?: string };
  return (
    <ShareableStudyCardModal
      userName={profile?.full_name || meta.full_name || meta.name || ""}
      userHandle={profile?.handle}
      todaySeconds={Math.round((Number.isFinite(todayFocusHours) ? todayFocusHours : 0) * 3600)}
      completedVials={sealedVialsCount}
      mcqsSolvedToday={0}
      currentStreak={currentStreak ?? live.streak.current}
      currentSubject={currentSubject || "Focus"}
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    />
  );
}
