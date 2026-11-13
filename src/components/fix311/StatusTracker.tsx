import { motion } from "motion/react";
import { AlertTriangle, Check, CheckCheck, Flag, Wrench } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReportStatus } from "@/lib/demo-content";

type StepDef = { label: string; icon: typeof Flag; color: string; text: string };

const STEPS: StepDef[] = [
  { label: "Reported", icon: Flag, color: "bg-flag-red", text: "text-white" },
  { label: "Crew assigned", icon: Wrench, color: "bg-ink", text: "text-white" },
  { label: "City says done", icon: Check, color: "bg-flag-blue", text: "text-ink" },
  { label: "Neighbors confirm", icon: CheckCheck, color: "bg-fixed-green", text: "text-ink" },
];

/** Hazards (ice, snow, flooding) have no crew step: neighbors keep confirming until it's cleared. */
const HAZARD_STEPS: StepDef[] = [
  { label: "Reported", icon: Flag, color: "bg-flag-red", text: "text-white" },
  { label: "Neighbors confirm", icon: CheckCheck, color: "bg-flag-blue", text: "text-ink" },
  { label: "Cleared", icon: Check, color: "bg-fixed-green", text: "text-ink" },
];

const STATUS_STEP: Record<ReportStatus, 0 | 1 | 2 | 3> = {
  reported: 0,
  crew_assigned: 1,
  city_complete: 2,
  verified_fixed: 3,
  disputed: 2,
};

/**
 * StatusTracker props for a report, so every screen draws the same tracker:
 * `<StatusTracker {...trackerProps(m)} />`. Hazards: Reported → Neighbors confirm (once anyone
 * besides the reporter is on it) → Cleared (verified_fixed).
 */
export function trackerProps(m: {
  status: ReportStatus;
  hazard?: boolean | undefined;
  neighbors?: number | undefined;
}): { step: 0 | 1 | 2 | 3; disputed: boolean; hazard: boolean } {
  if (m.hazard) {
    const step = m.status === "verified_fixed" ? 3 : (m.neighbors ?? 0) > 1 ? 1 : 0;
    return { step, disputed: false, hazard: true };
  }
  return { step: STATUS_STEP[m.status], disputed: m.status === "disputed", hazard: false };
}

/**
 * Reported → Crew assigned → City says done → Neighbors confirm.
 * `step` is the last reached step (0–3). `disputed` turns the final step into "Still broken".
 * `hazard` draws 3 steps instead: Reported → Neighbors confirm → Cleared. With `hazard`, step 0 is
 * Reported, 1–2 Neighbors confirm, 3 Cleared (so the 4-step numbers still work).
 */
export function StatusTracker({
  step,
  disputed = false,
  hazard = false,
  dates,
  className,
}: {
  step: 0 | 1 | 2 | 3;
  disputed?: boolean;
  /** Hazards (ice, snow, flooding): Reported → Neighbors confirm → Cleared. */
  hazard?: boolean | undefined;
  dates?: (string | undefined)[];
  className?: string;
}) {
  const steps = hazard ? HAZARD_STEPS : STEPS;
  const last = steps.length - 1;
  const isDisputed = disputed && !hazard;
  const reached = hazard ? (step >= 3 ? 2 : step >= 1 ? 1 : 0) : isDisputed ? 3 : step;
  return (
    <ol className={cn("grid", hazard ? "grid-cols-3" : "grid-cols-4", className)} aria-label="Report status">
      {steps.map((s, i) => {
        const done = i <= reached;
        const isDispute = isDisputed && i === last;
        const Icon = isDispute ? AlertTriangle : s.icon;
        const label = isDispute ? "Still broken" : s.label;
        return (
          <li key={s.label} className="relative flex flex-col items-start" aria-current={i === reached ? "step" : undefined}>
            {i < last ? (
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
