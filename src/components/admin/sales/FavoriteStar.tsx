import { Star } from "lucide-react";
import { cn } from "@/lib/utils";
import { useFavorites } from "@/lib/sales/favorites";

/** Star button to add or remove a student from your own favourites. */
export function FavoriteStar({ studentId, className }: { studentId: string; className?: string }) {
  const fav = useFavorites();
  const on = fav.has(studentId);
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); fav.toggle(studentId); }}
      aria-pressed={on}
      aria-label={on ? "Remove from my favourites" : "Add to my favourites"}
      title={on ? "Remove from my favourites" : "Add to my favourites"}
      className={cn("inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-muted", on ? "text-amber-500" : "text-muted-foreground", className)}
    >
      <Star className={cn("h-4 w-4", on && "fill-current")} />
    </button>
  );
}
