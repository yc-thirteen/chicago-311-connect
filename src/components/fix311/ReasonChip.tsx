import { COMPONENT_META, type Reason } from "@/lib/priority";
import { AiChip } from "./AiChip";

/**
 * One reason with its source. Only danger (read from the photo at intake) carries the AiChip;
 * every other reason says where the fact comes from.
 */
export function ReasonChip({ reason }: { reason: Reason }) {
  const ai = reason.component === "danger";
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-chip bg-muted px-1.5 py-0.5 text-[11px] leading-tight">
      {ai ? <AiChip className="h-4 px-1 text-[10px]" /> : null}
      <span className="truncate text-ink">{reason.text}</span>
      <span className="shrink-0 text-steel">{ai ? "AI read the photo" : COMPONENT_META[reason.component].sourceLabel}</span>
    </span>
  );
}
