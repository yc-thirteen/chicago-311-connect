import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Slider } from "@/components/ui/slider";
import { COMPONENTS, COMPONENT_META, DEFAULT_WEIGHTS, normalizeWeights } from "@/lib/priority";
import { setPriorityWeights, usePriorityWeights } from "@/lib/priority-weights";
import { SCORE_COLORS } from "./ScoreBar";

/** "Priority weights": weight sliders. The list re-sorts live with no AI calls. */
export function PriorityWeights() {
  const weights = usePriorityWeights();
  const share = normalizeWeights(weights);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" className="h-11 gap-1.5 px-2.5 text-caption font-semibold text-steel">
          <SlidersHorizontal className="size-3.5" aria-hidden="true" />
          Priority weights
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 rounded-card p-4 shadow-float">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-title-2 text-ink">Priority weights</p>
            <p className="text-caption text-steel">Drag to change what ranks first. No AI involved.</p>
          </div>
          <span className="inline-flex h-5 shrink-0 items-center rounded-chip bg-sky px-1.5 text-[11px] font-semibold text-lake">Your settings</span>
        </div>
        <ul className="mt-4 space-y-3.5">
          {COMPONENTS.map((c) => (
            <li key={c}>
              <div className="mb-1.5 flex items-center justify-between text-caption">
                <span className="flex items-center gap-1.5 font-semibold text-ink">
                  <span className="size-2 rounded-[2px]" style={{ background: SCORE_COLORS[c] }} aria-hidden="true" />
                  {COMPONENT_META[c].label}
                </span>
                <span className="text-steel tabular-nums">{Math.round(share[c])}%</span>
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
          Reset to defaults
        </Button>
      </PopoverContent>
    </Popover>
  );
}
