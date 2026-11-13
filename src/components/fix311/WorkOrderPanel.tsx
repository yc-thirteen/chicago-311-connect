import { useState } from "react";
import { Check, Clock, Users, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import type { DemoPhotoKey } from "@/lib/demo-content";
import { CALIBRATION, CONTINGENCY, UNIT_COST_SOURCE, estimate, totalReports, type Block, type UnitKey } from "@/lib/blocks";
import { useBlockDraft } from "@/lib/drafts";
import type { PlanItem } from "@/lib/plan-store";
import { AiChip } from "./AiChip";
import { HonestyTag } from "./HonestyTag";
import { DemoPhoto } from "./DemoPhoto";

const PHOTO_STRIP: Record<string, DemoPhotoKey[]> = {
  "b-woodlawn-5800": ["potholeBefore", "neighbor1", "neighbor2", "neighbor3"],
  "b-ellis-5500": ["tilePothole"],
  "b-dorchester-5600": ["tileStreetlight", "tilePothole"],
  "b-53rd-1500": ["tileTrash", "tileGraffiti"],
  "b-university-5900": ["tileRats"],
  "b-lakepark-5500": ["tileIce", "tilePothole"],
};

const CATEGORY_LABEL: Record<string, string> = {
  pothole: "Potholes",
  sidewalk: "Sidewalks",
  streetlight: "Streetlights",
  trash: "Dumped trash",
  graffiti: "Graffiti",
  rodents: "Rats",
  ice: "Ice",
};

/**
 * "Cost details": the full work-order panel (SPEC §7.3a). Reads the block's saved draft: the AI
 * draft (treatment + quantities, AiChip) when one exists, else the formula draft (no AiChip).
 * Prices always come from the unit cost table; the range from calibration. Quantities are
 * editable; "Add to plan" / "Remove from plan" use the edited quantities.
 */
export function WorkOrderPanel({
  block,
  item,
  left,
  onAdd,
  onRemove,
  onClose,
}: {
  block: Block;
  item: PlanItem | undefined;
  /** Budget left before this block. */
  left: number;
  onAdd: (amount: number, quantities: Record<string, number>, variant: "full" | "patch") => void;
  onRemove: () => void;
  onClose?: (() => void) | undefined;
}) {
  const funded = item;
  const draft = useBlockDraft(block.id);
  const ai = draft?.source === "ai";
  const treatment = draft?.treatment ?? block.draft.treatment;
  const baseQty: Partial<Record<UnitKey, number>> = draft
    ? Object.fromEntries(draft.estimate.lines.map((l) => [l.key, l.qty]))
    : block.draft.quantities;
  const [qty, setQty] = useState<Partial<Record<UnitKey, number>>>(
    (funded?.quantities as Partial<Record<UnitKey, number>> | undefined) ?? baseQty,
  );
  const edited = (Object.keys(qty) as UnitKey[]).some((k) => qty[k] !== baseQty[k]);
  const est = estimate(treatment, qty);
  const cal = CALIBRATION[treatment];
  const over = !funded && est.total > left;
  const patch = draft?.patch ?? (block.draft.alternative.label.toLowerCase().startsWith("patch") ? block.draft.alternative : null);
  const patchFits = !!patch && patch.cost <= left;
  const alternative = draft?.patch ?? block.draft.alternative;
  const rationale = ai && draft ? draft.rationale : block.draft.rationale;
  const photos = PHOTO_STRIP[block.id] ?? [];

  return (
    <div className="flex flex-col">
      <div className="flex items-start justify-between gap-3 border-b border-hairline px-5 pt-4 pb-4">
        <div className="min-w-0">
          <h2 className="text-title-1 text-ink">{block.name}</h2>
          <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-caption text-steel">
            <li className="flex items-center gap-1">
              <span className="font-semibold text-ink">{totalReports(block)}</span> reports
            </li>
            <li className="flex items-center gap-1">
              <Clock className="size-3.5" aria-hidden="true" />
              <span className="font-semibold text-ink">{block.avgDaysWaiting} days</span> avg wait
            </li>
            <li className="flex items-center gap-1">
              <Users className="size-3.5" aria-hidden="true" />
              <span className="font-semibold text-ink">{block.residents}</span> residents
            </li>
          </ul>
        </div>
        {onClose ? (
          <Button variant="ghost" size="icon" aria-label="Close cost details" onClick={onClose}>
            <X />
          </Button>
        ) : null}
      </div>

      <div className="space-y-5 px-5 py-4">
        <div>
          <ul className="flex flex-wrap gap-1.5">
            {Object.entries(block.reports).map(([cat, n]) => (
              <li key={cat} className="inline-flex h-7 items-center gap-1.5 rounded-chip bg-muted pr-2 pl-1 text-caption font-semibold text-ink">
                <img src={`/icons/${cat}.png`} alt="" className="size-5" />
                {CATEGORY_LABEL[cat] ?? cat} <span className="text-steel">{n}</span>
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

        <div className="rounded-card bg-sky p-3.5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-caption text-steel">
                {ai
                  ? `Drafted from ${block.residentPhotos.toLocaleString("en-US")} resident photos + ${block.cityReports.toLocaleString("en-US")} City reports`
                  : "From the formula: this block's treatment and quantities"}
              </p>
              <p className="mt-0.5 text-title-2 text-ink">{draft?.treatmentLabel ?? block.draft.treatmentLabel}</p>
            </div>
            {ai ? <AiChip edited={edited} /> : null}
          </div>
          <ul className="mt-2 space-y-0.5">
            {rationale.map((r) => (
              <li key={r} className="flex gap-2 text-body text-ink">
                <span aria-hidden="true" className="mt-2 size-1 shrink-0 rounded-full bg-lake" />
                {r}
              </li>
            ))}
          </ul>
        </div>

        <table className="w-full text-body">
          <caption className="sr-only">Line items</caption>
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
                    disabled={!!funded}
                    value={l.qty}
                    onChange={(e) => setQty((q) => ({ ...q, [l.key]: Math.max(0, Number(e.target.value) || 0) }))}
                    className={cn(
                      "h-11 w-20 rounded-input border px-2 text-right text-data text-ink disabled:bg-transparent disabled:border-transparent",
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
            <tr className="text-steel">
              <td className="py-2" colSpan={3}>
                Calibration from {cal.jobs} finished jobs
              </td>
              <td className="py-2 text-right text-data">×{cal.factor.toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
        <p className="-mt-3 flex items-center gap-2 text-caption text-steel">
          Prices: {UNIT_COST_SOURCE.toLowerCase()} <HonestyTag kind="assumption" />
        </p>

        <div>
          <p className="text-caption text-steel">Estimate</p>
          <p className="text-data-xl text-ink">
            {money(est.low)}–{money(est.high)}
          </p>
          <p className="text-body text-ink">
            Most likely <span className="font-semibold">{money(est.total)}</span>, {draft?.daysOnSite ?? block.draft.daysOnSite}{" "}
            {(draft?.daysOnSite ?? block.draft.daysOnSite) === 1 ? "day" : "days"} on site, {draft?.window ?? block.draft.window} window
          </p>
        </div>

        <div className="rounded-card border border-hairline px-3.5 py-3">
          <p className="text-body-strong text-ink">
            {alternative.label} ≈ {money(alternative.cost)}
          </p>
          <p className="text-caption text-steel">{alternative.note}</p>
        </div>
      </div>

      <div className="sticky bottom-0 mt-auto space-y-2 border-t border-hairline bg-card px-5 py-3">
        {funded ? (
          <div className="flex items-center justify-between gap-3 rounded-card bg-sky px-3.5 py-2.5">
            <p className="flex items-center gap-2 text-body-strong text-ink">
              <Check className="size-4 text-lake" strokeWidth={3} aria-hidden="true" />
              In the 2027 plan, {funded.month}
            </p>
            <Button variant="ghost" onClick={onRemove}>
              Remove from plan
            </Button>
          </div>
        ) : over ? (
          <>
            <Button className="w-full" disabled>
              Add to plan
            </Button>
            <p className="text-caption font-semibold text-flag-red">Over by {money(est.total - left)}</p>
            {patchFits && patch ? (
              <Button variant="outline" className="w-full" onClick={() => onAdd(patch.cost, { patch: 1 }, "patch")}>
                Add patch only, {money(patch.cost)}
              </Button>
            ) : null}
          </>
        ) : (
          <Button className="w-full" onClick={() => onAdd(est.total, qty as Record<string, number>, "full")}>
            Add to plan
          </Button>
        )}
        <Button
          variant="outline"
          className="w-full"
          onClick={() => toast("Asked CDOT to patch now", { description: "Simulated. No real request was sent." })}
        >
          Ask CDOT to patch now
        </Button>
      </div>

    </div>
  );
}
