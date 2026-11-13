import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { COMPONENTS, COMPONENT_META, DEFAULT_WEIGHTS, normalizeWeights } from "@/lib/priority";
import { setPriorityWeights, usePriorityWeights } from "@/lib/priority-weights";

/** "Priority weights": one slider per urgency component. The queue re-sorts live, no AI calls. */
export function PriorityWeights() {
  const weights = usePriorityWeights();
  const share = normalizeWeights(weights);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="h-11 shrink-0 gap-1.5 px-2.5 text-caption font-semibold text-steel" aria-label="Priority weights">
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          <span className="hidden xl:inline">Weights</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 rounded-card p-4 shadow-float">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-title-2 text-ink">Priority weights</p>
            <p className="text-caption text-steel">Drag to change what ranks first. Shares always add up to 100%. No AI involved.</p>
          </div>
          <span className="inline-flex h-5 shrink-0 items-center rounded-chip bg-sky px-1.5 text-[11px] font-semibold text-lake">Your settings</span>
        </div>
        <ul className="mt-4 space-y-3">
          {COMPONENTS.map((c) => (
            <li key={c}>
              <div className="mb-1 flex items-center justify-between text-caption">
                <span className="font-semibold text-ink">{COMPONENT_META[c].label}</span>
                <span className="text-steel tabular-nums">{Math.round(share[c]).toLocaleString("en-US")}%</span>
              </div>
              <Slider
                value={[weights[c]]}
                min={0}
                max={50}
                step={1}
                thumbLabel={`${COMPONENT_META[c].label} weight`}
                onValueChange={([v]) => setPriorityWeights({ ...weights, [c]: v ?? 0 })}
              />
            </li>
          ))}
        </ul>
        <Button variant="ghost" className="mt-3 h-11 text-steel" onClick={() => setPriorityWeights(DEFAULT_WEIGHTS)}>
          Reset to defaults (25, 20, 15, 20, 10, 10)
        </Button>
      </PopoverContent>
    </Popover>
  );
}
