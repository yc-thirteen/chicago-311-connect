import { cn } from "@/lib/utils";
import type { PriorityTier } from "@/lib/fill-by-priority";

const TIER: Record<Exclude<PriorityTier, "normal">, { label: string; className: string }> = {
  urgent: { label: "Urgent", className: "bg-flag-red" },
  high: { label: "High", className: "bg-lake" },
};

/**
 * Small priority dot for console rows: flag-red = Urgent, lake = High, nothing for normal (a blank
 * spacer keeps rows aligned). Never color alone: the dot has an accessible name and a hover title,
 * and the plan list shows a legend. `decorative` drops the name (for the legend, next to its word).
 */
export function PriorityDot({ tier, decorative = false, className }: { tier: PriorityTier; decorative?: boolean; className?: string | undefined }) {
  const base = "inline-block size-2.5 shrink-0 rounded-full";
  if (tier === "normal") return <span aria-hidden="true" className={cn(base, className)} />;
  const t = TIER[tier];
  return decorative ? (
    <span aria-hidden="true" className={cn(base, t.className, className)} />
  ) : (
    <span role="img" aria-label={`${t.label} priority`} title={`${t.label} priority`} className={cn(base, t.className, className)} />
  );
}

/** One-line legend: "● Urgent ● High". */
export function PriorityLegend({ className }: { className?: string | undefined }) {
  return (
    <p className={cn("flex items-center gap-3 text-caption text-steel", className)}>
      <span className="sr-only">Priority dots:</span>
      {(["urgent", "high"] as const).map((t) => (
        <span key={t} className="inline-flex items-center gap-1.5">
          <PriorityDot tier={t} decorative />
          {TIER[t].label}
        </span>
      ))}
    </p>
  );
}
