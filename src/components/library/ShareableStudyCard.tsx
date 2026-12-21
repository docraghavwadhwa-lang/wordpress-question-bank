import React, { useRef, useState } from "react";
import { formatFocusDuration } from "@/lib/apothecary";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Flame, CheckCircle2, FlaskConical, Share2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export interface ShareableStudyCardProps {
  userName: string;
  userHandle?: string | null | undefined;
  college?: string | null | undefined;
  todaySeconds: number;
  completedVials: number;
  mcqsSolvedToday: number;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

export function ShareableStudyCardModal({
  userName,
  userHandle,
  college,
  todaySeconds,
  completedVials,
  mcqsSolvedToday,
  open,
  onOpenChange,
}: ShareableStudyCardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const handleShareOrDownload = async (action: "download" | "share" = "download") => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    setIsExporting(true);
    const toastId = toast.loading("Generating your high-res Apothecary card...");

    try {
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Could not initialize 2D canvas context");

      // Set fixed 9:16 Instagram Story dimensions: 1080 x 1920
      const width = 1080;
      const height = 1920;
      canvas.width = width;
      canvas.height = height;

      // 1. Deep Medical Apothecary Background Gradient
      const bgGradient = ctx.createLinearGradient(0, 0, width, height);
      bgGradient.addColorStop(0, "#0b3a3c");
      bgGradient.addColorStop(0.4, "#072a2b");
      bgGradient.addColorStop(1, "#05252a");
      ctx.fillStyle = bgGradient;
      ctx.fillRect(0, 0, width, height);

      // 2. Subtle Decorative Glow Rings
      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, 420, 360, 0, 2 * Math.PI);
      ctx.strokeStyle = "rgba(67, 169, 175, 0.12)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(width / 2, 420, 280, 0, 2 * Math.PI);
      ctx.strokeStyle = "rgba(75, 160, 159, 0.16)";
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();

      // 3. Header & Brand Title
      ctx.textAlign = "center";
      ctx.fillStyle = "#5fcfcb";
      ctx.font = "bold 32px 'Montserrat', sans-serif";
      ctx.letterSpacing = "4px";
      ctx.fillText("ELIXIR • NIRMAYA CARE", width / 2, 130);

      ctx.fillStyle = "#2aa3a4";
      ctx.font = "600 24px 'Montserrat', sans-serif";
      ctx.letterSpacing = "6px";
      ctx.fillText("APOTHECARY FOCUS ARCHIVE", width / 2, 175);

      // 4. User Identity & College
      ctx.fillStyle = "#f3fbfb";
      ctx.font = "bold 64px 'Montserrat', sans-serif";
      const displayName = userName?.trim() ? `Dr. ${userName.replace(/^Dr\.\s*/i, "")}` : "Dr. Medical Scholar";
      ctx.fillText(displayName, width / 2, 280);

      const subLine = [
        userHandle ? `@${userHandle}` : null,
        college ? college : "Medical College",
      ]
        .filter(Boolean)
        .join("  •  ");

      ctx.fillStyle = "rgba(247, 245, 240, 0.75)";
      ctx.font = "28px 'Montserrat', sans-serif";
      ctx.fillText(subLine, width / 2, 330);

      // 5. Hero Circle: Total Focus Time
      const heroY = 620;
      ctx.save();
      ctx.beginPath();
      ctx.arc(width / 2, heroY, 210, 0, 2 * Math.PI);
      ctx.fillStyle = "#0c3638";
      ctx.fill();
      ctx.strokeStyle = "#2aa3a4";
      ctx.lineWidth = 6;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(247, 245, 240, 0.8)";
      ctx.font = "600 24px 'Montserrat', sans-serif";
      ctx.fillText("TODAY'S FOCUS DURATION", width / 2, heroY - 70);

      ctx.fillStyle = "#f3fbfb";
      ctx.font = "bold 88px 'Montserrat', monospace";
      const durationStr = formatFocusDuration(todaySeconds);
      ctx.fillText(durationStr, width / 2, heroY + 25);

      ctx.fillStyle = "#2aa3a4";
      ctx.font = "bold 26px 'Montserrat', sans-serif";
      ctx.fillText("SEALED IN APOTHECARY", width / 2, heroY + 95);
      ctx.restore();

      // 6. Metrics Tiles (Vials Sealed & MCQs Solved)
      const tileY = 960;
      const tileW = 430;
      const tileH = 200;
      const spacing = 40;
      const startX = (width - (tileW * 2 + spacing)) / 2;

      // Tile 1: Sealed Vials
      drawStatTile(
        ctx,
        startX,
        tileY,
        tileW,
        tileH,
        "#0b3a3c",
        "COMPLETED VIALS",
        String(completedVials),
        "#2aa3a4"
      );

      // Tile 2: MCQs Mastered
      drawStatTile(
        ctx,
        startX + tileW + spacing,
        tileY,
        tileW,
        tileH,
        "#0b3a3c",
        "QUESTIONS SOLVED",
        String(mcqsSolvedToday),
        "#5fcfcb"
      );

      // 7. Medical Quote & Discipline Affirmation
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(247, 245, 240, 0.9)";
      ctx.font = "italic 32px 'Newsreader', serif";
      const quoteText = '"Medicine is an art whose practice is guided by science and sealed by discipline."';
      const quoteMaxW = 860;
      const quoteEndY = wrapText(ctx, quoteText, width / 2, 1280, quoteMaxW, 46);

      ctx.font = "24px 'Montserrat', sans-serif";
      ctx.fillStyle = "rgba(247, 245, 240, 0.75)";
      ctx.fillText("— Sir William Osler", width / 2, quoteEndY + 45);

      // 8. Footer Link
      ctx.fillStyle = "#2aa3a4";
      ctx.font = "600 26px 'Montserrat', sans-serif";
      ctx.fillText("elixir.nirmayacare.com", width / 2, 1750);

      const dataUrl = canvas.toDataURL("image/png");
      const fileName = `Elixir-Apothecary-Focus-${new Date().toISOString().split("T")[0]}.png`;

      // 9. Platform-Specific Export (Capacitor Native vs Web)
      if (Capacitor.isNativePlatform()) {
        const base64Data = dataUrl.split(",")[1];
        if (!base64Data) throw new Error("Could not generate image data");

        if (action === "download") {
          // Native Download: Write to Documents
          try {
            await Filesystem.writeFile({
              path: fileName,
              data: base64Data,
              directory: Directory.Documents,
              recursive: true,
            });
            toast.dismiss(toastId);
            toast.success("Focus card saved to your device Documents!");
            return;
          } catch (docErr) {
            console.warn("Could not write to Documents, falling back to Cache with share sheet", docErr);
            const cacheResult = await Filesystem.writeFile({
              path: fileName,
              data: base64Data,
              directory: Directory.Cache,
              recursive: true,
            });
            await Share.share({
              title: "Elixir • Apothecary Focus Progress",
              text: "Today's medical study progress on Elixir Apothecary",
              url: cacheResult.uri,
              dialogTitle: "Save / Download Focus Card",
            });
            toast.dismiss(toastId);
            toast.success("Focus card ready to save!");
            return;
          }
        } else {
          // Native Share: Write to Cache and open Android share sheet
          try {
            const writeResult = await Filesystem.writeFile({
              path: fileName,
              data: base64Data,
              directory: Directory.Cache,
              recursive: true,
            });

            await Share.share({
              title: "Elixir • Apothecary Focus Progress",
              text: "Today's medical study progress on Elixir Apothecary",
              url: writeResult.uri,
              dialogTitle: "Share Today's Focus Card",
            });

            toast.dismiss(toastId);
            toast.success("Card opened in Android share sheet!");
            return;
          } catch (nativeErr: any) {
            console.warn("Capacitor native share error, falling back to download", nativeErr);
          }
        }
      }

      // Web / Browser Export: Check for Web Share API
      if (action === "share" && typeof navigator !== "undefined" && navigator.canShare) {
        try {
          const res = await fetch(dataUrl);
          const blob = await res.blob();
          const file = new File([blob], fileName, { type: "image/png" });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              files: [file],
              title: "Elixir • Apothecary Focus",
              text: "Today's medical study progress on Elixir Apothecary",
            });
            toast.dismiss(toastId);
            toast.success("Focus card shared successfully!");
            return;
          }
        } catch {
          /* ignore and proceed to download */
        }
      }

      // Default Web: Safe <a> download
      const link = document.createElement("a");
      link.download = fileName;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      toast.dismiss(toastId);
      toast.success("Focus card downloaded successfully!");
    } catch (err: any) {
      toast.dismiss(toastId);
      toast.error(err.message || "Failed to generate focus card");
    } finally {
      setIsExporting(false);
    }
  };

  function drawStatTile(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    bg: string,
    label: string,
    value: string,
    accentColor: string
  ) {
    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = "rgba(67, 169, 175, 0.3)";
    ctx.lineWidth = 2;

    // Rounded rectangle
    const r = 24;
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = accentColor;
    ctx.font = "bold 64px 'Montserrat', monospace";
    ctx.fillText(value, x + w / 2, y + 105);

    ctx.fillStyle = "rgba(247, 245, 240, 0.75)";
    ctx.font = "600 20px 'Montserrat', sans-serif";
    ctx.letterSpacing = "2px";
    ctx.fillText(label, x + w / 2, y + 155);

    ctx.restore();
  }

  function wrapText(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    maxWidth: number,
    lineHeight: number
  ) {
    const words = text.split(" ");
    let line = "";
    let curY = y;

    for (let n = 0; n < words.length; n++) {
      const testLine = line + words[n] + " ";
      const metrics = ctx.measureText(testLine);
      const testWidth = metrics.width;
      if (testWidth > maxWidth && n > 0) {
        ctx.fillText(line.trim(), x, curY);
        line = words[n] + " ";
        curY += lineHeight;
      } else {
        line = testLine;
      }
    }
    ctx.fillText(line.trim(), x, curY);
    return curY;
  }

  return (
    <Dialog
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange === undefined ? {} : { onOpenChange })}
    >
      <DialogContent className="max-w-sm sm:max-w-md p-6 bg-[#072a2b] border border-[#0e4547] text-[#f3fbfb] max-h-[90vh] overflow-y-auto no-scrollbar font-sans">
        <DialogHeader className="border-b border-[#0e4547] pb-3 text-center sm:text-left">
          <DialogTitle className="font-sans text-lg text-primary flex items-center justify-center sm:justify-start gap-2">
            <Sparkles className="h-4 w-4 text-[#2aa3a4]" /> Share Today's Study Card
          </DialogTitle>
          <p className="text-xs text-[#f3fbfb]/70">
            Export a high-res story card for Instagram, WhatsApp, or batchmate study groups.
          </p>
        </DialogHeader>

        {/* Live Card Preview */}
        <div className="relative mt-2 rounded-2xl bg-gradient-to-br from-[#0b3a3c] via-[#072a2b] to-[#05252a] p-6 border border-[#2aa3a4]/30 shadow-2xl flex flex-col items-center">
          <div className="text-center">
            <span className="text-[10px] tracking-widest font-bold text-[#5fcfcb] uppercase block">
              Elixir • Nirmaya Care
            </span>
            <span className="text-[9px] tracking-widest font-semibold text-[#2aa3a4] uppercase">
              Apothecary Focus Archive
            </span>
            <h3 className="text-lg font-bold text-[#f3fbfb] mt-1">
              {userName?.trim() ? `Dr. ${userName.replace(/^Dr\.\s*/i, "")}` : "Dr. Medical Scholar"}
            </h3>
            <p className="text-xs text-[#f3fbfb]/70">
              {[userHandle ? `@${userHandle}` : null, college || "Medical College"].filter(Boolean).join(" • ")}
            </p>
          </div>

          <div className="my-5 flex h-32 w-32 flex-col items-center justify-center rounded-full bg-[#0c3638] border-4 border-[#2aa3a4] shadow-inner">
            <span className="text-[10px] uppercase font-semibold text-[#f3fbfb]/70">Focus Time</span>
            <span className="font-mono text-xl font-bold text-[#f3fbfb] tracking-tight">
              {formatFocusDuration(todaySeconds)}
            </span>
            <span className="text-[9px] text-[#2aa3a4] font-semibold mt-0.5">Sealed</span>
          </div>

          <div className="grid w-full grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-[#0b3a3c] p-3 border border-[#2aa3a4]/20">
              <span className="text-xl font-mono font-bold text-[#2aa3a4] block">{completedVials}</span>
              <span className="text-[10px] uppercase font-semibold text-[#f3fbfb]/70">Vials Sealed</span>
            </div>
            <div className="rounded-xl bg-[#0b3a3c] p-3 border border-[#2aa3a4]/20">
              <span className="text-xl font-mono font-bold text-[#5fcfcb] block">{mcqsSolvedToday}</span>
              <span className="text-[10px] uppercase font-semibold text-[#f3fbfb]/70">MCQs Solved</span>
            </div>
          </div>

          <div className="mt-5 max-w-[280px] sm:max-w-xs mx-auto text-center">
            <p className="font-serif italic text-xs text-[#f3fbfb]/85 leading-relaxed break-words">
              "Medicine is an art whose practice is guided by science."
            </p>
            <p className="text-[10px] text-[#f3fbfb]/60 mt-1">— Sir William Osler</p>
          </div>
        </div>

        {/* Hidden canvas for high-resolution 1080x1920 PNG export */}
        <canvas ref={canvasRef} style={{ display: "none" }} />

        {/* Action Buttons: Native/Web Download and Share */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Button
            onClick={() => handleShareOrDownload("download")}
            disabled={isExporting}
            className="w-full gap-2 bg-[#2aa3a4] text-[#072a2b] font-bold hover:bg-[#2aa3a4]/90 shadow-md cursor-pointer"
          >
            <Download className="h-4 w-4" /> Download Card (PNG)
          </Button>

          <Button
            onClick={() => handleShareOrDownload("share")}
            disabled={isExporting}
            className="w-full gap-2 bg-[#5fcfcb] text-[#072a2b] font-bold hover:bg-[#5fcfcb]/90 shadow-md cursor-pointer"
          >
            <Share2 className="h-4 w-4" /> Share to Story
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
  return (
    <ShareableStudyCardModal
      userName="Doctor"
      todaySeconds={Math.round(todayFocusHours * 3600)}
      completedVials={sealedVialsCount}
      mcqsSolvedToday={0}
      open={true}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    />
  );
}
