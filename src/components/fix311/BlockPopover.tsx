import { useEffect, useRef, useState } from "react";
import { Clock, Loader2, Users, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { Draft } from "@/lib/drafts";
import { openProblems } from "@/lib/drafts";
import type { Block } from "@/lib/blocks";
import type { PlanItem } from "@/lib/plan-store";
import { getPriorityBrief, type BriefResult } from "@/lib/ai/client";
import { AiChip } from "./AiChip";
import { HonestyTag } from "./HonestyTag";
import { ReasonChip } from "./ReasonChip";
import { UrgentFlag } from "./UrgentFlag";
import type { RankedRow } from "./PriorityList";

/**
 * "Why is this urgent?" — one sentence, saved and reused until the report changes; never
 * automatic. The source label sits above the sentence; the sentence is clamped to 2 lines.
 */
export function WhyUrgent({ row, compact = false }: { row: RankedRow; compact?: boolean | undefined }) {
  const [state, setState] = useState<{ loading: boolean; result: BriefResult | null }>({ loading: false, result: null });
  const [more, setMore] = useState(false);
  if (state.result) {
    const ai = state.result.source !== "fallback";
    return (
      <div className="w-full rounded-input bg-sky px-2.5 py-2">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold text-steel">
          {ai ? <AiChip className="h-4 px-1 text-[10px]" /> : null}
          {ai ? "Why it's urgent" : "Why it's urgent, from the formula"}
        </p>
        <p className={cn("mt-0.5 text-caption text-ink", !more && "line-clamp-2")}>{state.result.sentence}</p>
        {state.result.sentence.length > 90 ? (
          <button
            type="button"
            onClick={() => setMore((m) => !m)}
            className="-my-2 -ml-2 inline-flex min-h-11 min-w-11 items-center px-2 text-caption font-semibold text-lake"
          >
            {more ? "Less" : "More"}
          </button>
        ) : null}
      </div>
    );
  }
  return (
    <Button
      variant="ghost"
      className={cn("-ml-2.5 h-11 px-2.5 text-caption font-semibold text-lake", compact && "-my-1.5")}
      disabled={state.loading}
      onClick={async (e) => {
        e.stopPropagation();
        setState({ loading: true, result: null });
        try {
          const result = await getPriorityBrief(row, { title: row.report.title, address: row.report.address });
          setState({ loading: false, result });
        } catch {
          setState({ loading: false, result: { sentence: row.urgentRules[0] ?? row.reasons[0]?.text ?? "Urgent by a hard rule.", source: "fallback" } });
        }
      }}
    >
      {state.loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {compact ? "Why urgent?" : "Why is this urgent?"}
    </Button>
  );
}

/**
 * The block popup anchored on the map (SPEC §7.3). Reads the saved draft, so it opens instantly
 * with zero AI calls. Hovering it previews the cost on the budget bar.
 */
export function BlockPopover({
  block,
  draft,
  row,
  item,
  left,
  signatures,
  onAdd,
  onRemove,
  onDetails,
  onPreview,
  onClose,
}: {
  block: Block;
  draft: Draft | null;
  row?: RankedRow | undefined;
  item?: PlanItem | undefined;
  left: number;
  signatures: number;
  onAdd: (variant: "full" | "patch") => void;
  onRemove: () => void;
  onDetails: () => void;
  onPreview: (on: boolean) => void;
  onClose: () => void;
}) {
  const problems = openProblems(block);
  const total = draft?.estimate.total ?? 0;
  const over = !item && total > left;
  const patchFits = !!draft?.patch && draft.patch.cost <= left;
  // Move focus to the heading on open so keyboard and screen-reader users land in the popup.
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [block.id]);
  // Escape closes the popup (it is a non-modal floating panel over the map).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div
      role="dialog"
      aria-labelledby={`pop-${block.id}`}
      className="relative p-3.5"
      onMouseEnter={() => onPreview(true)}
      onMouseLeave={() => onPreview(false)}
    >
      <Button variant="ghost" size="icon" className="absolute top-0.5 right-0.5 size-11 text-steel" aria-label="Close" onClick={onClose}>
        <X />
      </Button>

      {row ? (
        <div className="mb-2.5 space-y-1 border-b border-hairline pb-2 pr-9">
          <p className="flex items-center gap-1.5 text-caption font-semibold text-ink">
            <img src={`/icons/${row.report.category}.png`} alt="" className="size-5" />
            <span className="truncate">{row.report.title}</span>
            {row.urgent ? <UrgentFlag /> : null}
          </p>
          {row.urgent ? (
            <WhyUrgent key={row.id} row={row} />
          ) : row.reasons[0] ? (
            <ReasonChip reason={row.reasons[0]} />
          ) : null}
        </div>
      ) : null}

      <h3
        ref={heading}
        tabIndex={-1}
        id={`pop-${block.id}`}
        className={cn("text-title-2 text-ink outline-none", !row && "pr-9")}
      >
        {block.label ?? block.name}
      </h3>
      <p className="mt-1.5 flex items-center gap-1.5 text-caption text-ink">
        <span className="flex shrink-0 -space-x-1">
          {problems.categories.slice(0, 3).map((c) => (
            <img key={c} src={`/icons/${c}.png`} alt="" className="size-5 rounded-full bg-white ring-1 ring-white" />
          ))}
        </span>
        {problems.text}
      </p>
      <p className="mt-1 flex items-center gap-1.5 text-caption text-steel">
        <Clock className="size-3.5" aria-hidden="true" />
        Oldest {(block.oldestDays ?? block.avgDaysWaiting).toLocaleString("en-US")} days, average {block.avgDaysWaiting.toLocaleString("en-US")}
      </p>
      {signatures > 0 ? (
        <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-chip bg-marigold-tint px-2 py-0.5 text-caption font-semibold text-marigold-ink">
          <Users className="size-3.5" aria-hidden="true" />
          {signatures.toLocaleString("en-US")} neighbors signed
        </p>
      ) : null}

      {draft ? (
        <div className="mt-3 rounded-input bg-sky px-3 py-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-caption whitespace-nowrap text-steel">
              Estimated repair{draft.source === "ai" ? "" : ", from the formula"}
            </p>
            <span className="flex shrink-0 items-center gap-1">
              <HonestyTag kind="simulated" />
              {draft.source === "ai" ? <AiChip /> : null}
            </span>
          </div>
          <p className="mt-0.5 text-body-strong text-ink">
            {money(draft.estimate.low)}–{money(draft.estimate.high)}, most likely {money(draft.estimate.total)}
          </p>
          <p className="text-caption text-steel">
            {draft.daysOnSite} {draft.daysOnSite === 1 ? "day" : "days"} on site, {draft.treatmentLabel.toLowerCase()}
          </p>
          {draft.source === "ai" ? (
            <>
              {draft.rationale.length ? (
                <p className="mt-1 line-clamp-2 text-caption text-ink">{draft.rationale.slice(0, 2).join(". ")}.</p>
              ) : null}
              <p className="mt-0.5 text-[11px] text-steel">
                Drafted from {draft.residentPhotos.toLocaleString("en-US")} resident photos + {draft.cityReports.toLocaleString("en-US")} City reports
              </p>
            </>
          ) : (
            <p className="mt-0.5 text-[11px] text-steel">Unit costs × quantities for this treatment, plus 10%</p>
          )}
        </div>
      ) : (
        <p className="mt-3 text-caption text-steel">No open reports, so no repair drafted.</p>
      )}

      {over ? (
        <p className="mt-2 text-caption font-semibold text-flag-red">Over by {money(total - left)}</p>
      ) : null}

      {draft ? (
        <div className="mt-3 grid gap-1.5">
          <div className="flex gap-1.5">
            {item ? (
              <Button className="h-11 flex-1" variant="outline" onClick={onRemove}>
                Remove from plan
              </Button>
            ) : (
              <Button className="h-11 flex-1" disabled={over} onClick={() => onAdd("full")}>
                Add to plan
              </Button>
            )}
            <Button variant="ghost" className="h-11" onClick={onDetails}>
              {row ? "Report details" : "Cost details"}
            </Button>
          </div>
          {over && patchFits && draft.patch ? (
            <Button variant="outline" className="h-11" onClick={() => onAdd("patch")}>
              Add patch only, {money(draft.patch.cost)}
            </Button>
          ) : null}
          {item?.variant === "patch" ? <p className="text-caption text-steel">In the plan as a patch only</p> : null}
        </div>
      ) : null}
    </div>
  );
}
