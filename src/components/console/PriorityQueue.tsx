import { useState, type ReactNode } from "react";
import NumberFlow from "@number-flow/react";
import { CheckCheck, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useAiCallsToday } from "@/lib/ai/client";
import { URGENT_SCORE } from "@/lib/priority";
import type { Project, SelectionSummary } from "@/lib/priority-queue";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { PriorityWeights } from "@/components/fix311/PriorityWeights";
import { LiveDot } from "@/components/fix311/MonitorStrip";
import { QueueRow } from "./QueueRow";
import { WhyRanked } from "./WhyRanked";

const USD = { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 } as const;

/**
 * The AI Priority Queue (right column of the Government Console): every candidate repair project,
 * ranked by urgency score, with AI predicted cost and time. Checking a project adds it to the
 * repair schedule; "AI auto-select urgent" checks every project scoring 70 or more. No cap.
 */
export function PriorityQueue({
  projects,
  totalProjects,
  selected,
  publishedIds,
  openId,
  summary,
  why,
  autoOn,
  aiCallsWhilePlanning,
  status,
  onToggle,
  onAuto,
  onOpen,
  onPublish,
  onClear,
  footerSlot,
}: {
  projects: Project[];
  totalProjects: number;
  selected: Set<string>;
  publishedIds: Set<string>;
  openId: string | null;
  summary: SelectionSummary;
  why: string[];
  autoOn: boolean;
  aiCallsWhilePlanning: number;
  status: "empty" | "draft" | "published";
  onToggle: (id: string, on: boolean) => void;
  onAuto: (on: boolean) => void;
  onOpen: (id: string) => void;
  onPublish: () => void;
  onClear: () => void;
  /** Collapsible extras under the list (the prediction accuracy card). */
  footerSlot?: ReactNode;
}) {
  const today = useAiCallsToday();
  const filtered = projects.length !== totalProjects;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="border-b border-hairline px-4 pt-3 pb-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-title-2 whitespace-nowrap text-ink">
              AI Priority Queue <HonestyTag kind="simulated" />
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 text-caption text-steel">
              {filtered
                ? `${projects.length.toLocaleString("en-US")} of ${totalProjects.toLocaleString("en-US")} projects match the filter`
                : `${totalProjects.toLocaleString("en-US")} repair projects, most urgent first`}
              <LiveDot />
            </p>
          </div>
          <PriorityWeights />
        </div>
        <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 rounded-input">
          <Switch checked={autoOn} onCheckedChange={onAuto} aria-describedby="auto-urgent-help" className="data-[state=checked]:bg-lake" />
          <span className="min-w-0">
            <span className="block text-body-strong text-ink">AI auto-select urgent</span>
            <span id="auto-urgent-help" className="block text-[11px] text-steel">
              Checks every project scoring {URGENT_SCORE}+. Any box stays editable.
            </span>
          </span>
        </label>
      </div>

      {/* Summary bar: totals of the selected projects. No cap. */}
      <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 border-b border-hairline bg-sky px-4 py-2 text-caption text-steel" aria-live="polite">
        <span>
          <span className="text-body-strong text-ink tabular-nums">
            <NumberFlow value={summary.count} locales="en-US" />
          </span>{" "}
          {summary.count === 1 ? "project" : "projects"} selected
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Total predicted cost{" "}
          <span className="text-body-strong text-ink tabular-nums">
            <NumberFlow value={summary.cost} locales="en-US" format={USD} />
          </span>
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Total predicted crew time{" "}
          <span className="text-body-strong text-ink tabular-nums">
            <NumberFlow value={summary.crewDays} locales="en-US" />
          </span>{" "}
          {summary.crewDays === 1 ? "day" : "days"}
        </span>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <WhyRanked sentences={why} />
        {projects.length === 0 ? (
          <p className="px-4 py-8 text-center text-caption text-steel">No repair projects match the filter. Pick another type.</p>
        ) : (
          <ol aria-label="Repair projects, most urgent first" className="divide-y divide-hairline">
            {projects.map((p) => (
              <QueueRow
                key={p.id}
                project={p}
                checked={selected.has(p.id)}
                published={publishedIds.has(p.id)}
                open={p.id === openId}
                onToggle={(on) => onToggle(p.id, on)}
                onOpen={() => onOpen(p.id)}
              />
            ))}
          </ol>
        )}
        <p className="border-t border-hairline px-4 py-2 text-[11px] text-steel">
          Ranked by a public formula. AI read the photos and predicts cost and time from past City repairs.
        </p>
        {footerSlot}
      </div>

      <div className="border-t border-hairline px-4 py-2.5">
        <div className="flex gap-2">
          <Button className="h-11 flex-1" disabled={status !== "draft"} onClick={onPublish}>
            {status === "published" ? (
              <>
                <CheckCheck aria-hidden="true" /> Repair schedule published
              </>
            ) : (
              "Publish repair schedule"
            )}
          </Button>
          <Button variant="outline" className="h-11" disabled={status === "empty"} onClick={onClear}>
            Clear
          </Button>
        </div>
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-steel">
          <span>
            AI calls while planning: <span className="font-semibold text-ink tabular-nums">{aiCallsWhilePlanning.toLocaleString("en-US")}</span>
          </span>
          <span title="All AI calls today: photo reads, safety checks, drafts, briefs">
            AI calls today: <span className="font-semibold text-ink tabular-nums">{today.label}</span>
          </span>
        </p>
      </div>
    </div>
  );
}

/** A collapsible section under the queue list (closed by default). */
export function QueueSection({ title, children, defaultOpen = false }: { title: string; children: ReactNode; defaultOpen?: boolean | undefined }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="border-t border-hairline">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex min-h-11 w-full items-center justify-between gap-2 px-4 text-left text-body-strong text-ink"
      >
        {title}
        <ChevronDown className={cn("size-4 shrink-0 text-steel transition-transform", open && "rotate-180")} aria-hidden="true" />
      </button>
      {open ? <div className="px-2 pb-3">{children}</div> : null}
    </section>
  );
}
