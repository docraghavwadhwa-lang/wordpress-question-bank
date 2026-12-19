import type { Cover as CoverT } from "@/lib/graphite/types";
import { isDarkPaper } from "@/lib/graphite/types";

export function coverStyle(c: CoverT): React.CSSProperties {
  const light = isDarkPaper(c.color) ? "rgba(255,255,255,0.14)" : "rgba(10,46,48,0.12)";
  const bg = c.color;
  switch (c.pattern) {
    case "stripes":
      return {
        background: `repeating-linear-gradient(135deg, ${bg} 0 14px, ${light} 14px 18px), ${bg}`,
        backgroundColor: bg,
      };
    case "dots":
      return {
        backgroundColor: bg,
        backgroundImage: `radial-gradient(${light} 1.6px, transparent 1.7px)`,
        backgroundSize: "12px 12px",
      };
    case "grid":
      return {
        backgroundColor: bg,
        backgroundImage: `linear-gradient(${light} 1px, transparent 1px), linear-gradient(90deg, ${light} 1px, transparent 1px)`,
        backgroundSize: "14px 14px",
      };
    case "linen":
      return {
        backgroundColor: bg,
        backgroundImage: `repeating-linear-gradient(0deg, ${light} 0 1px, transparent 1px 3px), repeating-linear-gradient(90deg, ${light} 0 1px, transparent 1px 3px)`,
      };
    default:
      return {
        background: `linear-gradient(160deg, ${bg}, ${bg} 60%, ${light})`,
        backgroundColor: bg,
      };
  }
}

/** Notebook cover with a spine and a title label. */
export function CoverArt({
  cover,
  title,
  className = "",
}: {
  cover: CoverT;
  title?: string;
  className?: string;
}) {
  const dark = isDarkPaper(cover.color);
  return (
    <div
      className={`relative overflow-hidden rounded-r-lg rounded-l-sm shadow-md ring-1 ring-black/10 ${className}`}
      style={coverStyle(cover)}
    >
      <span className="absolute inset-y-0 left-0 w-[9%] bg-black/15" />
      <span className="absolute inset-y-0 left-[9%] w-px bg-white/20" />
      {title !== undefined && (
        <span
          className={`absolute left-[18%] right-[8%] top-[18%] rounded px-2 py-1.5 text-center font-display text-[13px] leading-tight shadow-sm line-clamp-3 ${dark ? "bg-white/90 text-[#0a2e30]" : "bg-[#0a2e30]/85 text-white"}`}
        >
          {title || "Untitled"}
        </span>
      )}
    </div>
  );
}
