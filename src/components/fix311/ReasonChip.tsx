import type { Reason } from "@/lib/priority";
import { cn } from "@/lib/utils";
import { AiChip } from "./AiChip";

/**
 * One reason chip: "Safety risk", "Petition · 8 neighbors", "Waiting 23 days", "Marked complete but
 * still broken". Only reasons whose value came from an AI call (photo severity, AI safety score)
 * carry the AiChip. The detail and the source are in the tooltip and the accessible name.
 */
export function ReasonChip({ reason, className }: { reason: Reason; className?: string | undefined }) {
  const full = `${reason.text}${reason.detail ? `: ${reason.detail}` : ""} (${reason.sourceLabel})`;
  return (
    <span
      title={full}
      className={cn("inline-flex h-6 max-w-full min-w-0 items-center gap-1 rounded-chip bg-muted px-2 text-[11px] leading-none font-semibold text-ink", className)}
    >
      {reason.ai ? <AiChip className="h-4 shrink-0 px-1 text-[10px]" /> : null}
      <span className="truncate">{reason.text}</span>
      <span className="sr-only">{`${reason.detail ? `, ${reason.detail}` : ""}, ${reason.sourceLabel}`}</span>
    </span>
  );
}
