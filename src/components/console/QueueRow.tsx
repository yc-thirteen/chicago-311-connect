import { useState } from "react";
import { motion } from "motion/react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { chipReason } from "@/lib/priority";
import { formatCostRange, formatTime } from "@/lib/prediction";
import type { Project } from "@/lib/priority-queue";
import { ReasonChip } from "@/components/fix311/ReasonChip";
import { UrgentFlag } from "@/components/fix311/UrgentFlag";
import { AiChip } from "@/components/fix311/AiChip";
import { TypeLabel } from "./TypeLabel";
import { ScoreMeter } from "./ScoreMeter";
import { ScoreBreakdown } from "./ScoreBreakdown";

/**
 * One project in the AI Priority Queue: checkbox, rank, location, type, score meter, AI predicted
 * cost and time, one reason chip. The chevron expands each component's points.
 */
export function QueueRow({
  project,
  checked,
  published,
  open,
  onToggle,
  onOpen,
}: {
  project: Project;
  checked: boolean;
  published: boolean;
  open: boolean;
  onToggle: (on: boolean) => void;
  onOpen: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { block, urgency, prediction } = project;
  const name = block.label ?? block.name;
  const reason = chipReason(urgency);
  const breakdownId = `breakdown-${project.id}`;
  return (
    <motion.li
      layout="position"
      transition={{ type: "spring", stiffness: 170, damping: 26 }}
      className={cn("px-2 py-2", open ? "bg-sky" : checked ? "bg-[#F3F9FC]" : "bg-card")}
    >
      <div className="flex items-start gap-1">
        <label className="flex size-11 shrink-0 cursor-pointer items-center justify-center" title={checked ? "Remove from the repair schedule" : "Add to the repair schedule"}>
          <Checkbox
            checked={checked}
            onCheckedChange={(v) => onToggle(v === true)}
            aria-label={`${checked ? "Selected" : "Select"}: ${name}`}
            className="size-5 rounded-[5px] border-steel data-[state=checked]:border-lake"
          />
        </label>
        <div className="min-w-0 flex-1 pt-1">
          <div className="flex items-start gap-2">
            <span className="w-5 shrink-0 pt-px text-caption font-semibold text-steel tabular-nums" aria-label={`Rank ${project.rank}`}>
              {project.rank}
            </span>
            <button
              type="button"
              onClick={onOpen}
              aria-current={open ? "true" : undefined}
              className="-my-2 min-h-11 min-w-0 flex-1 rounded-input py-2 text-left"
              title={`Open the work order: ${name}`}
            >
              <span className="line-clamp-2 text-body-strong leading-tight text-ink">{name}</span>
            </button>
            <span className="flex shrink-0 items-center gap-2 pt-0.5">
              <ScoreMeter score={urgency.score} className="w-14" />
              <span className="w-7 text-right text-title-2 leading-none text-ink tabular-nums">
                {urgency.score.toLocaleString("en-US")}
                <span className="sr-only"> of 100</span>
              </span>
            </span>
          </div>
          <div className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 pl-7">
            <TypeLabel type={project.type} />
            {urgency.urgent ? <UrgentFlag /> : null}
            {reason ? <ReasonChip reason={reason} className="min-w-0" /> : null}
            {published ? <span className="text-[11px] font-semibold text-lake">Published</span> : null}
          </div>
          <p className="mt-1 pl-7 text-caption text-steel">
            <AiChip className="mr-1.5 inline-flex h-4 px-1 align-[-2px] text-[10px]" />
            <span className="sr-only">predicted </span>
            <span className="mr-1.5 font-semibold whitespace-nowrap text-ink tabular-nums">{formatCostRange(prediction)}</span>
            {formatTime(prediction)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
          aria-controls={breakdownId}
          aria-label={`${expanded ? "Hide" : "Show"} score breakdown for ${name}`}
          className="flex size-11 shrink-0 items-center justify-center rounded-button text-steel hover:bg-canvas"
        >
          <ChevronDown className={cn("size-4 transition-transform", expanded && "rotate-180")} aria-hidden="true" />
        </button>
      </div>
      {expanded ? (
        <div id={breakdownId} className="mt-1.5 mr-1 ml-[52px]">
          <ScoreBreakdown urgency={urgency} />
        </div>
      ) : null}
    </motion.li>
  );
}
