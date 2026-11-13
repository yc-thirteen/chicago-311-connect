import { useState } from "react";
import { Check, ChevronRight, Clock, HardHat, MessageSquare, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { DemoMarker, DemoPhotoKey } from "@/lib/demo-content";
import { AI_DRAFT_TREATMENTS, CALIBRATION, CONTINGENCY, CREW, UNIT_COST_SOURCE, estimate, totalReports, type Block, type UnitKey } from "@/lib/blocks";
import { useBlockDraft } from "@/lib/drafts";
import type { PlanItem } from "@/lib/plan-store";
import { chipReason } from "@/lib/priority";
import { formatCostRange, formatTime, usePrediction, type Prediction } from "@/lib/prediction";
import { predictionInputFor, type Project } from "@/lib/priority-queue";
import { AiChip } from "./AiChip";
import { HonestyTag } from "./HonestyTag";
import { DemoPhoto } from "./DemoPhoto";
import { ReasonChip } from "./ReasonChip";
import { STATUS_LABEL } from "./MapMarker";
import { UrgentFlag } from "./UrgentFlag";
import { TypeLabel } from "@/components/console/TypeLabel";
import { WhyUrgent } from "@/components/console/WhyUrgent";

const PHOTO_STRIP: Record<string, DemoPhotoKey[]> = {
  "b-woodlawn-5800": ["potholeBefore", "neighbor1", "neighbor2", "neighbor3"],
  "b-ellis-5500": ["tilePothole"],
  "b-dorchester-5600": ["tileStreetlight", "tilePothole"],
  "b-53rd-1500": ["tileTrash", "tileGraffiti"],
  "b-university-5900": ["tileRats"],
  "b-lakepark-5500": ["tileIce", "tilePothole"],
  "b-60th-ellis-woodlawn": ["tileStreetlight"],
  "b-harper-5600": ["tileStreetlight"],
};

const CATEGORY_LABEL: Record<string, string> = {
  pothole: "Potholes",
  sidewalk: "Sidewalks",
  streetlight: "Streetlights",
  trash: "Dumped trash",
  graffiti: "Graffiti",
  rodents: "Rats",
  ice: "Ice",
  tree: "Trees",
};

const CONFIDENCE: Record<Prediction["confidence"], string> = { high: "High confidence", medium: "Medium confidence", low: "Low confidence" };

const monthYear = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/**
 * Engineering work order card (opens on block click). On top, the AI predicted cost and time from
 * similar past City repairs (src/lib/prediction.ts) with its basis and the 3 most similar jobs.
 * Below, the engineering estimate: quantities × unit costs (prices from the unit cost table, never
 * from a model), crew, days on site and work window. Quantities are editable; editing them
 * re-predicts and marks the AI values "Edited".
 */
export function WorkOrderPanel({
  block,
  project,
  totalProjects,
  item,
  onAdd,
  onRemove,
  reports,
  onOpenReport,
}: {
  block: Block;
  project?: Project | undefined;
  /** Projects in the queue (for "ranked #N of M" in the urgency brief). */
  totalProjects?: number | undefined;
  item: PlanItem | undefined;
  onAdd: (amount: number, quantities: Record<string, number>) => void;
  onRemove: () => void;
  /** Resident reports on this block; each opens its details and conversation (official replies). */
  reports?: DemoMarker[] | undefined;
  onOpenReport?: ((id: string) => void) | undefined;
}) {
  const [allReports, setAllReports] = useState(false);
  const draft = useBlockDraft(block.id);
  const ai = draft?.source === "ai";
  const treatment = draft?.treatment ?? block.draft.treatment;
  const baseQty: Partial<Record<UnitKey, number>> = draft
    ? Object.fromEntries(draft.estimate.lines.map((l) => [l.key, l.qty]))
    : block.draft.quantities;
  const [qty, setQty] = useState<Partial<Record<UnitKey, number>>>(
    (item?.quantities as Partial<Record<UnitKey, number>> | undefined) ?? baseQty,
  );
  const edited = (Object.keys(qty) as UnitKey[]).some((k) => qty[k] !== baseQty[k]);
  const est = estimate(treatment, qty);
  const cal = CALIBRATION[treatment];
  const rationale = ai && draft ? draft.rationale : block.draft.rationale;
  const photos = PHOTO_STRIP[block.id] ?? [];
  const prediction = usePrediction(predictionInputFor(block, edited ? qty : undefined));
  const daysOnSite = draft?.daysOnSite ?? block.draft.daysOnSite;
  // Street work can go to CDOT's pothole crews; streetlights, trees and sidewalks can't.
  const isRoad = treatment === "resurface" || treatment === "patch";
  const aiDraftable = AI_DRAFT_TREATMENTS.includes(block.draft.treatment);
  const reason = project ? chipReason(project.urgency) : undefined;

  return (
    <div className="flex min-h-full flex-col">
      <div className="border-b border-hairline px-5 pt-3 pb-3">
        <h2 className="text-title-1 text-ink">{block.label ?? block.name}</h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          {project ? (
            <>
              <TypeLabel type={project.type} />
              <span className="text-caption text-steel">
                Score <span className="font-semibold text-ink tabular-nums">{project.urgency.score.toLocaleString("en-US")}</span> of 100
              </span>
              {project.urgency.urgent ? <UrgentFlag /> : null}
              {reason ? <ReasonChip reason={reason} /> : null}
            </>
          ) : null}
        </div>
        <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-caption text-steel">
          <li>
            <span className="font-semibold text-ink">{totalReports(block).toLocaleString("en-US")}</span> reports
          </li>
          <li className="flex items-center gap-1">
            <Clock className="size-3.5" aria-hidden="true" />
            <span className="font-semibold text-ink">{block.avgDaysWaiting.toLocaleString("en-US")} days</span> avg wait
          </li>
          <li className="flex items-center gap-1">
            <Users className="size-3.5" aria-hidden="true" />
            <span className="font-semibold text-ink">{block.residents.toLocaleString("en-US")}</span> residents
          </li>
        </ul>
      </div>

      <div className="space-y-5 px-5 py-4">
        {project ? <WhyUrgent project={project} total={totalProjects ?? project.rank} /> : null}
        <div>
          <ul className="flex flex-wrap gap-1.5">
            {Object.entries(block.reports).map(([cat, n]) => (
              <li key={cat} className="inline-flex h-7 items-center gap-1.5 rounded-chip bg-muted pr-2 pl-1 text-caption font-semibold text-ink">
                <img src={`/icons/${cat}.png`} alt="" className="size-5" />
                {CATEGORY_LABEL[cat] ?? cat} <span className="font-normal text-ink">{n}</span>
              </li>
            ))}
            <li>
              <HonestyTag kind="simulated" className="h-7" />
            </li>
          </ul>
          {photos.length ? (
            <div className="mt-3 grid grid-cols-4 gap-1.5">
              {photos.map((p, i) => (
                <DemoPhoto key={p + i} photo={p} showLabel={false} className="aspect-square w-full rounded-tile" />
              ))}
            </div>
          ) : null}
        </div>

        {reports?.length && onOpenReport ? (
          <section aria-labelledby={`wo-reports-${block.id}`}>
            <h3 id={`wo-reports-${block.id}`} className="mb-1 text-caption font-semibold text-steel">
              Reports on this block <span className="font-normal">· open one to reply as the City</span>
            </h3>
            <ul className="divide-y divide-hairline rounded-card ring-1 ring-hairline ring-inset">
              {(allReports ? reports : reports.slice(0, 3)).map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    onClick={() => onOpenReport(r.id)}
                    className="flex min-h-11 w-full items-center gap-2.5 px-3 py-1.5 text-left transition-colors first:rounded-t-card last:rounded-b-card hover:bg-sky focus-visible:bg-sky"
                  >
                    <img src={`/icons/${r.category}.png`} alt="" className="size-6 shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-caption font-semibold text-ink">{r.title}</span>
                      <span className="block truncate text-[11px] text-steel">
                        {r.hazard ? "Hazard" : STATUS_LABEL[r.status]}, {r.age} · {r.address}
                      </span>
                    </span>
                    <MessageSquare className="size-4 shrink-0 text-steel" aria-hidden="true" />
                    <ChevronRight className="size-4 shrink-0 text-steel" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
            {reports.length > 3 ? (
              <Button variant="ghost" className="mt-1 h-11 px-2 text-caption text-lake" aria-expanded={allReports} onClick={() => setAllReports((v) => !v)}>
                {allReports ? "Show fewer" : `Show all ${reports.length.toLocaleString("en-US")} reports`}
              </Button>
            ) : null}
          </section>
        ) : null}

        {/* AI predicted: nearest neighbors over completed City repairs (a model output). */}
        {prediction ? (
          <section aria-labelledby="ai-predicted" className="rounded-card bg-sky p-3.5">
            <div className="flex items-start justify-between gap-2">
              <p id="ai-predicted" className="text-caption font-semibold text-steel">
                AI predicted cost and time
              </p>
              <span className="flex shrink-0 items-center gap-1">
                <HonestyTag kind="simulated" />
                <AiChip edited={edited} />
              </span>
            </div>
            <p className="mt-0.5 text-data-xl text-ink tabular-nums">{formatCostRange(prediction)}</p>
            <p className="text-body text-ink">
              Most likely <span className="font-semibold">{money(prediction.costMid)}</span>, {formatTime(prediction)}
            </p>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-caption text-steel">
              <span
                className={cn(
                  "inline-flex h-5 items-center rounded-chip px-1.5 text-[11px] font-semibold",
                  prediction.confidence === "high" ? "bg-white text-lake" : "bg-white text-steel",
                )}
              >
                {CONFIDENCE[prediction.confidence]}
              </span>
              {prediction.basis}
            </p>
            {prediction.similar.length ? (
              <table className="mt-2.5 w-full table-fixed text-caption">
                <caption className="mb-1 text-left text-[11px] font-semibold text-steel">Most similar past repairs</caption>
                <colgroup>
                  <col />
                  <col className="w-[64px]" />
                  <col className="w-[60px]" />
                </colgroup>
                <thead className="sr-only">
                  <tr>
                    <th>Location and completion month</th>
                    <th>Actual cost</th>
                    <th>Actual days on site</th>
                  </tr>
                </thead>
                <tbody>
                  {prediction.similar.map((r) => (
                    <tr key={r.id} className="border-t border-white">
                      <td className="py-1.5 pr-2 text-ink">
                        <span className="block truncate" title={r.location}>
                          {r.location}
                        </span>
                        <span className="block text-[11px] text-steel">Completed {monthYear(r.completedOn)}</span>
                      </td>
                      <td className="py-1.5 text-right font-semibold whitespace-nowrap text-ink tabular-nums">{money(r.actualCost)}</td>
                      <td className="py-1.5 text-right whitespace-nowrap text-steel tabular-nums">
                        {r.actualDays.toLocaleString("en-US")} {r.actualDays === 1 ? "day" : "days"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </section>
        ) : null}

        <section aria-labelledby="eng-estimate">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p id="eng-estimate" className="text-caption font-semibold text-steel">
                Engineering estimate (unit costs)
              </p>
              <p className="mt-0.5 text-title-2 text-ink">{draft?.treatmentLabel ?? block.draft.treatmentLabel}</p>
            </div>
            {ai ? <AiChip edited={edited} /> : null}
          </div>
          <p className="text-[11px] text-steel">
            {ai
              ? `AI picked the treatment and quantities from ${block.residentPhotos.toLocaleString("en-US")} resident photos + ${block.cityReports.toLocaleString("en-US")} City reports`
              : aiDraftable
                ? "Treatment and quantities from the formula draft"
                : "Treatment and quantities from the engineering formula (no AI draft for this repair type)"}
          </p>
          <ul className="mt-1.5 space-y-0.5">
            {rationale.map((r) => (
              <li key={r} className="flex gap-2 text-caption text-ink">
                <span aria-hidden="true" className="mt-1.5 size-1 shrink-0 rounded-full bg-lake" />
                {r}
              </li>
            ))}
          </ul>

          <table className="mt-2 w-full text-body">
            <caption className="sr-only">Line items: quantity times unit cost</caption>
            <thead>
              <tr className="border-b border-hairline text-left text-caption text-steel">
                <th className="pb-1.5 font-medium">Item</th>
                <th className="pb-1.5 text-right font-medium">Qty</th>
                <th className="pb-1.5 text-right font-medium">Unit cost</th>
                <th className="pb-1.5 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {est.lines.map((l) => (
                <tr key={l.key} className="border-b border-hairline">
                  <td className="py-2 pr-2 text-ink">{l.label}</td>
                  <td className="py-1.5 text-right">
                    <label className="sr-only" htmlFor={`q-${l.key}`}>
                      {l.label} quantity, {l.unit}
                    </label>
                    <input
                      id={`q-${l.key}`}
                      type="number"
                      min={0}
                      inputMode="numeric"
                      disabled={!!item}
                      value={l.qty}
                      onChange={(e) => setQty((q) => ({ ...q, [l.key]: Math.max(0, Number(e.target.value) || 0) }))}
                      className={cn(
                        "h-11 w-20 rounded-input border px-2 text-right text-data text-ink disabled:border-transparent disabled:bg-transparent",
                        qty[l.key] !== baseQty[l.key] ? "border-lake bg-white" : "border-hairline bg-sky/60",
                      )}
                    />
                    <span className="block text-[11px] text-steel">{l.unit}</span>
                  </td>
                  <td className="py-2 text-right text-data text-steel">${l.unitCost.toLocaleString("en-US")}</td>
                  <td className="py-2 text-right text-data text-ink">${l.total.toLocaleString("en-US")}</td>
                </tr>
              ))}
              <tr className="border-b border-hairline text-steel">
                <td className="py-2" colSpan={3}>
                  Contingency {Math.round(CONTINGENCY * 100)}%
                </td>
                <td className="py-2 text-right text-data">${est.contingency.toLocaleString("en-US")}</td>
              </tr>
              <tr className="border-b border-hairline text-steel">
                <td className="py-2" colSpan={3}>
                  Calibration from {cal.jobs.toLocaleString("en-US")} finished jobs
                </td>
                <td className="py-2 text-right text-data">×{cal.factor.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="py-2 font-semibold text-ink" colSpan={3}>
                  Engineering estimate
                </td>
                <td className="py-2 text-right text-data font-semibold whitespace-nowrap text-ink">
                  {money(est.low)}–{money(est.high)}
                </td>
              </tr>
            </tbody>
          </table>
          <p className="mt-1 flex items-center gap-2 text-caption text-steel">
            Prices: {UNIT_COST_SOURCE.toLowerCase()} <HonestyTag kind="assumption" />
          </p>
        </section>

        <dl className="grid grid-cols-3 gap-2 rounded-card border border-hairline px-3.5 py-2.5">
          <div className="min-w-0">
            <dt className="text-[11px] text-steel">Crew</dt>
            <dd className="flex items-center gap-1 text-caption font-semibold text-ink">
              <HardHat className="size-3.5 shrink-0 text-steel" aria-hidden="true" />
              <span className="truncate" title={CREW[treatment]}>
                {CREW[treatment]}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-steel">On site</dt>
            <dd className="text-caption font-semibold text-ink">
              {daysOnSite.toLocaleString("en-US")} {daysOnSite === 1 ? "day" : "days"}
            </dd>
          </div>
          <div>
            <dt className="text-[11px] text-steel">Window</dt>
            <dd className="text-caption font-semibold text-ink">
              {draft?.window ?? block.draft.window}, {item?.month ?? draft?.month ?? block.draft.month}
            </dd>
          </div>
        </dl>
      </div>

      <div className="sticky bottom-0 mt-auto space-y-2 border-t border-hairline bg-card px-5 py-3">
        {item ? (
          <div className="flex items-center justify-between gap-3 rounded-card bg-sky py-1 pr-1 pl-3.5">
            <p className="flex items-center gap-2 text-body-strong text-ink">
              <Check className="size-4 text-lake" strokeWidth={3} aria-hidden="true" />
              In the repair schedule, {item.month}
            </p>
            <Button variant="ghost" className="h-11" onClick={onRemove}>
              Remove
            </Button>
          </div>
        ) : (
          <Button className="h-11 w-full" disabled={!prediction} onClick={() => prediction && onAdd(prediction.costMid, qty as Record<string, number>)}>
            Add to repair schedule
          </Button>
        )}
        {isRoad ? (
          <Button
            variant="outline"
            className="h-11 w-full"
            onClick={() => toast("Sent to CDOT for patching", { description: "Simulated. No real request was sent." })}
          >
            Send to CDOT for patching
          </Button>
        ) : null}
      </div>
    </div>
  );
}
