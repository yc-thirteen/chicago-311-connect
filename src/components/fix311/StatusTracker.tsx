import { motion } from "motion/react";
import { AlertTriangle, Check, CheckCheck, Flag, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { label: "Reported", icon: Flag, color: "bg-flag-red", text: "text-white" },
  { label: "Crew assigned", icon: Wrench, color: "bg-ink", text: "text-white" },
  { label: "City says done", icon: Check, color: "bg-flag-blue", text: "text-ink" },
  { label: "Neighbors confirm", icon: CheckCheck, color: "bg-fixed-green", text: "text-ink" },
] as const;

/**
 * Reported → Crew assigned → City says done → Neighbors confirm.
 * `step` is the last reached step (0–3). `disputed` turns the final step into "Still broken".
 */
export function StatusTracker({
  step,
  disputed = false,
  dates,
  className,
}: {
  step: 0 | 1 | 2 | 3;
  disputed?: boolean;
  /** Hazards (ice, snow, flooding): Reported → Neighbors confirm → Cleared. Implemented by Subagent A. */
  hazard?: boolean | undefined;
  dates?: (string | undefined)[];
  className?: string;
}) {
  const reached = disputed ? 3 : step;
  return (
    <ol className={cn("grid grid-cols-4", className)} aria-label="Report status">
      {STEPS.map((s, i) => {
        const done = i <= reached;
        const isDispute = disputed && i === 3;
        const Icon = isDispute ? AlertTriangle : s.icon;
        const label = isDispute ? "Still broken" : s.label;
        return (
          <li key={s.label} className="relative flex flex-col items-start" aria-current={i === reached ? "step" : undefined}>
            {i < 3 ? (
              <span aria-hidden="true" className="absolute top-[13px] right-0 left-7 h-0.5 rounded-full bg-hairline">
                <motion.span
                  className="block h-full origin-left rounded-full bg-ink"
                  initial={false}
                  animate={{ scaleX: i < reached ? 1 : 0 }}
                  transition={{ duration: 0.6, ease: "easeInOut" }}
                />
              </span>
            ) : null}
            <motion.span
              initial={false}
              animate={done ? { scale: [1, 1.12, 1] } : { scale: 1 }}
              transition={{ duration: 0.22, delay: done ? 0.45 : 0 }}
              className={cn(
                "relative z-10 inline-flex size-7 items-center justify-center rounded-full",
                done ? (isDispute ? "bg-flag-red text-white" : cn(s.color, s.text)) : "bg-white text-steel ring-2 ring-hairline ring-inset",
              )}
            >
              <Icon className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
            </motion.span>
            <span className={cn("mt-2 pr-2 text-caption leading-tight", done ? "font-semibold text-ink" : "text-steel", isDispute && "text-flag-red")}>
              {label}
            </span>
            {dates?.[i] && done ? <span className="text-caption text-steel">{dates[i]}</span> : null}
            <span className="sr-only">{done ? "done" : "not yet"}</span>
          </li>
        );
      })}
    </ol>
  );
}
