import { useEffect, useId, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { cn } from "@/lib/utils";
import { BLOCKS, type Block } from "@/lib/blocks";
import { usePlan } from "@/lib/plan-store";
import { formatCostRange, inputForBlock, predictRepair, type Prediction } from "@/lib/prediction";
import {
  accuracyByQuarter,
  addCompletedRepair,
  getRepairHistory,
  useRepairHistory,
  type RepairType,
} from "@/lib/repair-history";

/**
 * "Mark a project completed" (demo): pick a project in the repair schedule (or a demo block when it is
 * empty), see what the model predicted, enter the actual cost and days on site. The completion is
 * added to the repair history (src/lib/repair-history.ts), so the accuracy chart, the calibration
 * factor and every later prediction recompute. Saved on this device; also in the database only
 * when docs/sql/009_repair_history.sql is applied (one is_demo row).
 */

type Project = {
  key: string;
  block: Block;
  variant: "full" | "patch";
  prediction: Prediction;
  label: string;
};

const CREW: Record<RepairType, string> = {
  road: "CDOT Paving Crew 2",
  streetlights: "CDOT Electrical Crew 3",
  trees: "Streets & San Forestry Crew 4",
  sidewalks: "CDOT Sidewalk Crew 1",
};

/** Today in Chicago as yyyy-mm-dd (event handlers only). */
function chicagoToday() {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function minusDays(iso: string, days: number) {
  return new Date(Date.parse(`${iso}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
}
/** "118500" / "$118,500" / "118.5k" → 118500; NaN if not a number. */
function parseMoney(raw: string): number {
  const s = raw
    .trim()
    .toLowerCase()
    .replace(/[$,\s]/g, "");
  if (!s) return Number.NaN;
  const m = /^(\d+(?:\.\d+)?)(k|m)?$/.exec(s);
  if (!m) return Number.NaN;
  return Math.round(Number(m[1]) * (m[2] === "m" ? 1_000_000 : m[2] === "k" ? 1_000 : 1));
}
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
const days = (n: number) => `${n.toLocaleString("en-US")} ${n === 1 ? "day" : "days"}`;

export function MarkCompletedDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const plan = usePlan();
  const history = useRepairHistory();
  const ids = useId();

  const fromPlan = plan.items.length > 0;
  const projects = useMemo<Project[]>(() => {
    const rows = fromPlan
      ? plan.items.flatMap((i) => {
          const block = BLOCKS.find((b) => b.id === i.blockId);
          return block ? [{ block, variant: i.variant }] : [];
        })
      : BLOCKS.map((block) => ({ block, variant: "full" as const }));
    return rows.map(({ block, variant }) => ({
      key: `${block.id}:${variant}`,
      block,
      variant,
      prediction: predictRepair(inputForBlock(block, variant), history),
      label: variant === "patch" ? "Patch only" : block.draft.treatmentLabel,
    }));
  }, [fromPlan, plan.items, history]);
  const completedAreas = useMemo(
    () => new Set(history.filter((r) => r.origin === "demo").map((r) => r.areaId)),
    [history],
  );

  const [selected, setSelected] = useState<string | null>(null);
  const [cost, setCost] = useState("");
  const [dayCount, setDayCount] = useState("");
  const [tried, setTried] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelected((s) => (s && projects.some((p) => p.key === s) ? s : (projects[0]?.key ?? null)));
    setCost("");
    setDayCount("");
    setTried(false);
    // Reset only when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const project = projects.find((p) => p.key === selected) ?? null;
  const costValue = parseMoney(cost);
  const daysValue = Number(dayCount.trim());
  const costError = !cost.trim()
    ? "Enter the actual cost"
    : !Number.isFinite(costValue)
      ? "Use a dollar amount, like 118,500"
      : costValue < 100 || costValue > 10_000_000
        ? "Between $100 and $10,000,000"
        : null;
  const daysError = !dayCount.trim()
    ? "Enter the days on site"
    : !Number.isFinite(daysValue)
      ? "Use a number, like 3"
      : daysValue < 0.5 || daysValue > 365 || (daysValue * 2) % 1 !== 0
        ? "Between 0.5 and 365, in half days"
        : null;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!project || costError || daysError) return;
    const { block, prediction: p } = project;
    const input = inputForBlock(block, project.variant);
    const [w, s, east, n] = block.bbox;
    const today = chicagoToday();
    const before = accuracyByQuarter(history).at(-1);
    addCompletedRepair({
      type: input.type,
      location: block.label ?? block.name,
      areaId: block.id,
      lat: +((s + n) / 2).toFixed(5),
      lng: +((w + east) / 2).toFixed(5),
      crew: CREW[input.type],
      size: input.size,
      sizeUnit: input.type === "road" ? "sq yd" : input.type === "sidewalks" ? "sq ft" : input.type,
      quantities:
        project.variant === "patch"
          ? { patch: 1 }
          : Object.fromEntries(
              Object.entries(block.draft.quantities).filter(
                (e): e is [string, number] => typeof e[1] === "number",
              ),
            ),
      reportedOn: minusDays(
        today,
        Math.max(block.oldestDays ?? 30, Math.ceil((p.workingDaysTotal * 7) / 5) + 1),
      ),
      startedOn: minusDays(today, Math.ceil((p.workingDaysTotal * 7) / 5)),
      completedOn: today,
      predictedCost: p.costMid,
      actualCost: costValue,
      predictedDays: p.daysOnSite,
      actualDays: daysValue,
      verifiedByResidents: false,
    });
    onOpenChange(false);
    const after = accuracyByQuarter(getRepairHistory()).at(-1);
    const pct = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
    toast.success("Model updated with 1 new completed repair", {
      description:
        before && after && before.quarter === after.quarter
          ? `${after.quarter} cost error ${pct(before.costErrorPct)} → ${pct(after.costErrorPct)}, time error ${pct(before.timeErrorPct)} → ${pct(after.timeErrorPct)}.`
          : `${block.label ?? block.name}: actual ${usd(costValue)}.`,
    });
  }

  const showErrors = tried;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-card">
        <form onSubmit={submit} noValidate>
          <DialogHeader>
            <DialogTitle className="text-title-1">Mark a project completed</DialogTitle>
            <DialogDescription className="text-body text-steel">
              Enter what it really cost and how long the crew was on site. The next predictions
              learn from it.
            </DialogDescription>
          </DialogHeader>

          <fieldset className="mt-4">
            <legend className="flex items-center gap-2 text-caption text-steel">
              {fromPlan
                ? "Projects in the repair schedule"
                : "No projects in the repair schedule yet. Pick a demo block."}
              <HonestyTag kind="simulated" />
            </legend>
            <div className="mt-1.5 max-h-56 overflow-y-auto rounded-input border border-hairline">
              {projects.map((pr) => {
                const checked = pr.key === selected;
                return (
                  <label
                    key={pr.key}
                    className={cn(
                      "flex min-h-11 cursor-pointer items-center gap-3 border-b border-hairline px-3 py-2 last:border-b-0",
                      checked ? "bg-sky" : "hover:bg-muted",
                    )}
                  >
                    <input
                      type="radio"
                      name={`${ids}-project`}
                      value={pr.key}
                      checked={checked}
                      onChange={() => setSelected(pr.key)}
                      className="size-4 accent-lake"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-body-strong text-ink">
                        {pr.block.label ?? pr.block.name}
                      </span>
                      <span className="block truncate text-caption text-steel">
                        {pr.label}
                        {completedAreas.has(pr.block.id) ? " · marked completed" : ""}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-data text-ink">
                      {formatCostRange(pr.prediction)}
                      <span className="block text-caption text-steel">
                        {days(pr.prediction.daysOnSite)} on site
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {project ? (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <p className="col-span-2 text-caption text-steel">
                Predicted{" "}
                <span className="font-semibold text-ink">{usd(project.prediction.costMid)}</span>{" "}
                and{" "}
                <span className="font-semibold text-ink">
                  {days(project.prediction.daysOnSite)}
                </span>{" "}
                on site. {project.prediction.basis}.
              </p>
              <div>
                <label htmlFor={`${ids}-cost`} className="text-caption text-steel">
                  Actual cost
                </label>
                <Input
                  id={`${ids}-cost`}
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={`e.g. ${project.prediction.costMid.toLocaleString("en-US")}`}
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  onBlur={() =>
                    Number.isFinite(parseMoney(cost)) &&
                    setCost(parseMoney(cost).toLocaleString("en-US"))
                  }
                  aria-invalid={showErrors && !!costError}
                  aria-describedby={`${ids}-cost-err`}
                  className="mt-1 h-10 rounded-input text-body tabular-nums"
                />
                <p
                  id={`${ids}-cost-err`}
                  className="mt-1 min-h-4 text-caption text-flag-red"
                  aria-live="polite"
                >
                  {showErrors ? costError : null}
                </p>
              </div>
              <div>
                <label htmlFor={`${ids}-days`} className="text-caption text-steel">
                  Actual days on site
                </label>
                <Input
                  id={`${ids}-days`}
                  type="number"
                  inputMode="decimal"
                  min={0.5}
                  max={365}
                  step={0.5}
                  placeholder={`e.g. ${project.prediction.daysOnSite.toLocaleString("en-US")}`}
                  value={dayCount}
                  onChange={(e) => setDayCount(e.target.value)}
                  aria-invalid={showErrors && !!daysError}
                  aria-describedby={`${ids}-days-err`}
                  className="mt-1 h-10 rounded-input text-body tabular-nums"
                />
                <p
                  id={`${ids}-days-err`}
                  className="mt-1 min-h-4 text-caption text-flag-red"
                  aria-live="polite"
                >
                  {showErrors ? daysError : null}
                </p>
              </div>
            </div>
          ) : null}

          <DialogFooter className="mt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              className="h-11"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" className="h-11" disabled={!project}>
              Save completion
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
