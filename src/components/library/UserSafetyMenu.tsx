import { MoreHorizontal, Flag, Ban, ShieldCheck, UserX } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/** Compact "⋯" menu with Report / Block (and optional Remove) for another user. */
export function UserSafetyMenu({
  name,
  isBlocked,
  onReport,
  onToggleBlock,
  onRemove,
  reportLabel = "Report",
  className,
}: {
  name: string;
  isBlocked: boolean;
  onReport: () => void;
  onToggleBlock: () => void;
  onRemove?: (() => void) | undefined;
  reportLabel?: string | undefined;
  className?: string | undefined;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`More options for ${name}`}
          className={cn(
            "inline-flex h-6 w-6 items-center justify-center rounded text-[#f3fbfb]/45 hover:text-[#5fcfcb] hover:bg-[#0e4547] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#5fcfcb]",
            className,
          )}
        >
          <MoreHorizontal className="h-3.5 w-3.5" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="min-w-[168px] bg-[#072a2b] border border-[#0e4547] text-[#f3fbfb] p-1"
      >
        <DropdownMenuItem
          onSelect={onReport}
          className="gap-2 text-xs cursor-pointer focus:bg-[#0e4547] focus:text-[#5fcfcb]"
        >
          <Flag className="h-3.5 w-3.5" /> {reportLabel}
        </DropdownMenuItem>
        <DropdownMenuItem
          onSelect={onToggleBlock}
          className={cn(
            "gap-2 text-xs cursor-pointer focus:bg-[#0e4547]",
            isBlocked ? "focus:text-[#5fcfcb]" : "text-red-300 focus:text-red-300",
          )}
        >
          {isBlocked ? <ShieldCheck className="h-3.5 w-3.5" /> : <Ban className="h-3.5 w-3.5" />}
          {isBlocked ? `Unblock ${name}` : `Block ${name}`}
        </DropdownMenuItem>
        {onRemove && (
          <>
            <DropdownMenuSeparator className="bg-[#0e4547]" />
            <DropdownMenuItem
              onSelect={onRemove}
              className="gap-2 text-xs cursor-pointer text-red-300 focus:bg-[#0e4547] focus:text-red-300"
            >
              <UserX className="h-3.5 w-3.5" /> Remove from group
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
