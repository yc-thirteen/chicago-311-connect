import { Flag } from "lucide-react";
import { cn } from "@/lib/utils";

/** DESIGN.md: a small flag-red pill with a white flag glyph and the word "Urgent". */
export function UrgentFlag({ className }: { className?: string | undefined }) {
  return (
    <span className={cn("inline-flex h-5 shrink-0 items-center gap-1 rounded-chip bg-flag-red px-1.5 text-[11px] font-semibold text-white", className)}>
      <Flag className="size-3" strokeWidth={2.5} aria-hidden="true" />
      Urgent
    </span>
  );
}
