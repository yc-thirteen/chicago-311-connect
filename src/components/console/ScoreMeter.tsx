import { cn } from "@/lib/utils";
import { URGENT_SCORE } from "@/lib/priority";

/**
 * Urgency score 0–100 as a meter (dataviz "Meter"): one hue (lake) on a lighter step of the same
 * ramp (sky), fully rounded, with a hairline tick at the Urgent threshold (70).
 */
export function ScoreMeter({ score, className }: { score: number; className?: string | undefined }) {
  const pct = Math.max(0, Math.min(100, score));
  return (
    <span
      role="img"
      aria-label={`Urgency score ${score.toLocaleString("en-US")} of 100`}
      className={cn("relative block h-1.5 w-full rounded-full bg-sky", className)}
    >
      <span className="absolute inset-y-0 left-0 rounded-full bg-lake" style={{ width: `${pct}%` }} />
      <span
        aria-hidden="true"
        title={`Urgent at ${URGENT_SCORE}`}
        className="absolute -inset-y-0.5 w-0.5 rounded-full bg-ink/50"
        style={{ left: `calc(${URGENT_SCORE}% - 1px)` }}
      />
    </span>
  );
}
