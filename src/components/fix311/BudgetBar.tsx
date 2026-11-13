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
 */
export function BudgetBar({
  total,
  projects,
  className,
}: {
  total: number;
  projects: BudgetProject[];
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
  return (
    <TooltipProvider delayDuration={100}>
      <div className={cn("w-full", className)}>
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-caption text-steel">{money(total)} menu budget</p>
            <p className="text-data-xl text-ink">
              <NumberFlow
                value={remaining}
                format={{ style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 }}
              />
              <span className="ml-2 text-title-2 font-semibold text-steel">left</span>
            </p>
          </div>
          <HonestyTag kind="simulated" className="mb-2" />
        </div>

        <div
          ref={bar}
          className="mt-3 flex h-7 w-full gap-0.5"
          role="img"
          aria-label={`${money(spent)} of ${money(total)} funded across ${projects.length} projects; ${money(remaining)} left`}
        >
          {projects.map((p) => {
            const pct = (p.amount / total) * 100;
            return (
              <Tooltip key={p.id}>
                <TooltipTrigger asChild>
                  <motion.button
                    type="button"
                    layout
                    initial={{ width: 0 }}
                    animate={{ width: `${pct}%` }}
                    transition={{ type: "spring", stiffness: 170, damping: 26 }}
                    className="flex h-full shrink-0 items-center overflow-hidden rounded-[4px] bg-flag-blue px-2 text-left text-caption font-semibold whitespace-nowrap text-ink"
                    aria-label={`${p.name}: ${money(p.amount)}`}
                  >
                    {(pct / 100) * width >= 52 ? money(p.amount) : null}
                  </motion.button>
                </TooltipTrigger>
                <TooltipContent>
                  {p.name}: {money(p.amount)}
                </TooltipContent>
              </Tooltip>
            );
          })}
          <motion.span layout className="h-full min-w-0 flex-1 rounded-[4px] bg-sky" aria-hidden="true" />
        </div>

        <ol className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-caption text-steel" aria-label="Funded projects in bar order">
          {projects.map((p) => (
            <li key={p.id} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="size-2 rounded-[2px] bg-flag-blue" />
              {p.name}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2 rounded-[2px] bg-sky ring-1 ring-flag-blue/40 ring-inset" />
            Not yet funded
          </li>
        </ol>
      </div>
    </TooltipProvider>
  );
}
