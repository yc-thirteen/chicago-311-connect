import { cn } from "@/lib/utils";
import { ChicagoStar } from "./ChicagoStar";

/**
 * Marks a value the AI filled. Every AI output carries one (CLAUDE.md).
 * After the user edits the value, the chip reads "Edited" in steel.
 */
export function AiChip({ edited = false, className }: { edited?: boolean; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-chip px-2 text-caption font-semibold",
        edited ? "bg-muted text-steel" : "bg-white text-lake ring-1 ring-flag-blue/45 ring-inset",
        className,
      )}
    >
      {edited ? null : <ChicagoStar className="size-3" />}
      {edited ? "Edited" : "AI"}
      <span className="sr-only">{edited ? "by you" : "filled this in"}</span>
    </span>
  );
}
