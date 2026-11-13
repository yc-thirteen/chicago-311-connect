import type { Reason } from "@/lib/priority";
import { AiChip } from "./AiChip";

/**
 * One reason with its source. Only reasons whose value came from an AI call carry the AiChip
 * (danger, read from the photo or the safety check); every other reason says where the fact comes
 * from. Wraps to 2 lines at most; the full sentence is in the tooltip.
 */
export function ReasonChip({ reason }: { reason: Reason }) {
  return (
    <span
      title={`${reason.text} (${reason.sourceLabel})`}
      className="flex max-w-full items-start gap-1.5 rounded-chip bg-muted px-2 py-1 text-[11px] leading-[15px]"
    >
      {reason.ai ? <AiChip className="mt-px h-4 shrink-0 px-1 text-[10px]" /> : null}
      <span className="line-clamp-2 min-w-0">
        <span className="text-ink">{reason.text}</span> <span className="text-steel">{reason.sourceLabel}</span>
      </span>
    </span>
  );
}
