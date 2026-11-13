import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import type { BudgetProject } from "@/lib/demo-content";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { HonestyTag } from "./HonestyTag";

/**
 * One bar for the ward's menu budget (SPEC §7.1). Funded projects are flag-blue blocks
 * (blue = the City is spending), separated by 2 px gaps; the unfunded rest is a sky track.
 * Funding a project grows its block from the edge of the free space and rolls the remaining figure.
 * `preview` draws a not-yet-funded project as a hatched block; once it's funded (moves into
 * `projects` with the same id) the same block turns solid.
 */

// Three significant digits, always en-US: "$852K", "$1.50M", "$1.09M" (never "$852.36K" or
// "US$96.4萬" when the browser language isn't English). Matches money() for amounts ≥ $100K.
const MONEY_FORMAT = {
  style: "currency",
  currency: "USD",
  notation: "compact",
  minimumSignificantDigits: 3,
  maximumSignificantDigits: 3,
} as const;

// Zero reads "$0", not "$0.00" (significant-digit rounding pads zeros).
const ZERO_FORMAT = { style: "currency", currency: "USD", maximumFractionDigits: 0 } as const;
const fmt = (v: number) => (v === 0 ? ZERO_FORMAT : MONEY_FORMAT);

// 45° hatch: a texture that reads "proposed", not a decorative gradient (dataviz: texture fill).
const HATCH =
  "repeating-linear-gradient(135deg, var(--flag-blue) 0 5px, color-mix(in oklch, var(--flag-blue) 28%, white) 5px 10px)";
export function BudgetBar({
  total,
  projects,
  preview,
  figure = true,
  compact = false,
  text = false,
  className,
}: {
  total: number;
  projects: BudgetProject[];
  /** A proposed project, drawn hatched after the funded ones. */
  preview?: BudgetProject | undefined;
  /** Full variant only: hide the "left" figure when the parent shows its own big number. */
  figure?: boolean | undefined;
  /** One row for the console strip: figure, bar, tag. Project names move to tooltips. */
  compact?: boolean | undefined;
  /** Compact only: three text figures ("$1.50M budget", "$412K planned", "$1.09M left") around the bar. */
  text?: boolean | undefined;
  className?: string | undefined;
}) {
  const spent = projects.reduce((s, p) => s + p.amount, 0);
  const bar = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e?.contentRect.width ?? 0));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const remaining = total - spent;
  const showPreview = preview && !projects.some((p) => p.id === preview.id);
  // Clamp: the segments never add up to more than 100% of the bar, whatever the inputs.
  let used = 0;
  const segments = [...projects.map((p) => ({ p, proposed: false })), ...(showPreview ? [{ p: preview, proposed: true }] : [])].map(
    (seg) => {
      const pct = Math.max(0, Math.min((seg.p.amount / total) * 100, 100 - used));
      used += pct;
      return { ...seg, pct };
    },
  );
  const blocks = (
    <div
      ref={bar}
      className={cn("flex h-11 w-full items-center gap-0.5 overflow-hidden", compact ? "min-w-0 flex-1" : figure && "mt-3")}
      role="group"
      aria-label={`Budget bar: ${money(spent)} of ${money(total)} planned across ${projects.length} projects; ${money(remaining)} left`}
    >
      {segments.map(({ p, proposed, pct }) => {
        return (
          <Tooltip key={p.id}>
            <TooltipTrigger asChild>
              <motion.button
                type="button"
                layout
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ type: "spring", stiffness: 170, damping: 26 }}
                // 44 px hit area; the visible block stays 28 px (DESIGN: tall segmented bar ≤ 28 px).
                className="flex h-11 shrink-0 items-center overflow-hidden text-left"
                aria-label={`${p.name}: ${money(p.amount)}${proposed ? ", proposed" : ""}`}
              >
                <span
                  className="flex h-7 w-full items-center overflow-hidden rounded-[4px] bg-flag-blue px-2 text-caption font-semibold whitespace-nowrap text-ink"
                  style={proposed ? { backgroundImage: HATCH } : {}}
                >
                  {(pct / 100) * width >= 52 ? (
                    <span className={cn(proposed && "rounded-[3px] bg-white/90 px-1")}>{money(p.amount)}</span>
                  ) : null}
                </span>
              </motion.button>
            </TooltipTrigger>
            <TooltipContent>
              {p.name}: {money(p.amount)}
              {proposed ? " (proposed)" : ""}
            </TooltipContent>
          </Tooltip>
        );
      })}
      <motion.span layout className="h-7 min-w-0 flex-1 rounded-[4px] bg-sky" aria-hidden="true" />
    </div>
  );

  if (compact && text) {
    return (
      <TooltipProvider delayDuration={100}>
        <div className={cn("flex w-full items-center gap-4", className)}>
          <p className="shrink-0 text-body text-steel">
            <span className="font-semibold text-ink">{money(total)}</span> budget
          </p>
          <p className="shrink-0 text-body text-steel">
            <span className="font-semibold text-ink">
              <NumberFlow value={spent} format={fmt(spent)} locales="en-US" />
            </span>{" "}
            planned
          </p>
          {blocks}
          <p className="shrink-0 text-body text-steel">
            <span className="font-semibold text-ink">
              <NumberFlow value={remaining} format={fmt(remaining)} locales="en-US" />
            </span>{" "}
            left
          </p>
          <HonestyTag kind="simulated" />
        </div>
      </TooltipProvider>
    );
  }

  if (compact) {
    return (
      <TooltipProvider delayDuration={100}>
        <div className={cn("flex w-full items-center gap-4", className)}>
          <div className="shrink-0">
            <p className="text-title-2 leading-none text-ink">
              <NumberFlow value={remaining} format={fmt(remaining)} locales="en-US" />{" "}
              <span className="text-body font-semibold text-steel">left</span>
            </p>
            <p className="mt-1 text-caption text-steel">of {money(total)} menu budget</p>
          </div>
          {blocks}
          <HonestyTag kind="simulated" />
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider delayDuration={100}>
      <div className={cn("w-full", className)}>
        <div className={cn("flex items-end justify-between gap-4", !figure && "hidden")}>
          <div>
            <p className="text-caption text-steel">{money(total)} menu budget</p>
            <p className="text-data-xl text-ink">
              <NumberFlow
                value={remaining}
                locales="en-US"
                format={MONEY_FORMAT}
              />
              <span className="ml-2 text-title-2 font-semibold text-steel">left</span>
            </p>
          </div>
          <HonestyTag kind="simulated" className="mb-2" />
        </div>

        {blocks}

        <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-steel" aria-label="Funded projects in bar order">
          {projects.map((p) => (
            <li key={p.id} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-[2px] bg-flag-blue" />
              {p.name}
            </li>
          ))}
          {showPreview ? (
            <li className="flex items-center gap-1.5 font-semibold text-ink">
              <span aria-hidden="true" className="size-2 rounded-[2px]" style={{ backgroundImage: HATCH }} />
              {preview.name} (this repair)
            </li>
          ) : null}
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-[2px] bg-sky ring-1 ring-flag-blue/40 ring-inset" />
            Not yet funded
          </li>
        </ol>
      </div>
    </TooltipProvider>
  );
}
