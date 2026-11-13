import { COMPONENTS, COMPONENT_META, type Component } from "@/lib/priority";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * Score bar colors (DESIGN.md "Priority ranking"): a categorical set used only for the six score
 * components, in this order. Red is not in the set; it stays for problems and the Urgent flag.
 */
export const SCORE_COLORS: Record<Component, string> = {
  danger: "#5E4BA8",
  trust: "#B24C8E",
  overdue: "#7A9A2E",
  place: "#0086A0",
  community: "#C07514",
  hazard: "#1F7FC4",
};

/** Thin stacked bar of score components; hover/focus shows each component's points. */
export function ScoreBar({ points, score }: { points: Record<Component, number>; score: number }) {
  const parts = COMPONENTS.filter((c) => points[c] > 0);
  const label = parts.map((c) => `${COMPONENT_META[c].label} ${Math.round(points[c])} pts`).join(", ");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          role="img"
          aria-label={`Score ${score} of 100: ${label || "no points"}`}
          className="flex h-1.5 w-full gap-px overflow-hidden rounded-full bg-muted outline-offset-2"
        >
          {parts.map((c) => (
            <span key={c} className="h-full rounded-full ring-1 ring-white" style={{ width: `${points[c]}%`, background: SCORE_COLORS[c] }} />
          ))}
        </span>
      </TooltipTrigger>
      <TooltipContent className="text-caption">
        <p className="font-semibold">Score {score} of 100</p>
        <ul className="mt-1 space-y-0.5">
          {COMPONENTS.map((c) => (
            <li key={c} className="flex items-center gap-2">
              <span className="size-2 rounded-[2px]" style={{ background: SCORE_COLORS[c] }} aria-hidden="true" />
              <span className="flex-1">{COMPONENT_META[c].label}</span>
              <span className="tabular-nums">{Math.round(points[c])} pts</span>
            </li>
          ))}
        </ul>
      </TooltipContent>
    </Tooltip>
  );
}
