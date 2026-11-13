import { COMPONENT_META, type Reason } from "@/lib/priority";
import { AiChip } from "./AiChip";

/**
 * One reason with its source. Only danger (read from the photo at intake) carries the AiChip;
 * every other reason says where the fact comes from. Wraps to 2 lines at most; the full
 * sentence is in the tooltip.
 */
export function ReasonChip({ reason }: { reason: Reason }) {
  const ai = reason.component === "danger";
  const source = ai ? "AI read the photo" : COMPONENT_META[reason.component].sourceLabel;
  return (
    <span
      title={`${reason.text} (${source})`}
      className="flex max-w-full items-start gap-1.5 rounded-chip bg-muted px-2 py-1 text-[11px] leading-[15px]"
    >
      {ai ? <AiChip className="mt-px h-4 shrink-0 px-1 text-[10px]" /> : null}
      <span className="line-clamp-2 min-w-0">
        <span className="text-ink">{reason.text}</span> <span className="text-steel">{source}</span>
      </span>
    </span>
  );
}
