import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WARD_MENU_BUDGET, type Category } from "@/lib/demo-content";
import { BLOCKS, type Block } from "@/lib/ward";
import { useReports } from "@/lib/reports-store";
import { rankReports } from "@/lib/priority";
import { priorityInputsFor } from "@/lib/priority-seed";
import { useWardWeights } from "@/lib/ward-weights";
import { blockOfReport, draftFor, useDraftsVersion, usePrecomputeDrafts, warmDrafts } from "@/lib/drafts";
import { WARD } from "@/lib/config";
import { densityScore, pickFill, type Candidate } from "@/lib/fill-by-priority";
import { addToPlan, clearPlan, fillByPriority, getPlan, plannedTotal, publishPlan, removeFromPlan, restorePlan, usePlan } from "@/lib/plan-store";
import { useAiCalls } from "@/lib/ai/client";
import { BudgetBar } from "@/components/fix311/BudgetBar";
import { ReportMap } from "@/components/fix311/ReportMap";
import { WorkOrderPanel } from "@/components/fix311/WorkOrderPanel";
import { ReportPanel } from "@/components/fix311/ReportPanel";
import { PriorityList, type RankedRow } from "@/components/fix311/PriorityList";
import { PlanCart } from "@/components/fix311/PlanCart";
import { BlockPopover } from "@/components/fix311/BlockPopover";
import { PublishDialog } from "@/components/fix311/PublishDialog";
import { MonitorStrip } from "@/components/fix311/MonitorStrip";
import { FilterMenu } from "@/components/fix311/FilterMenu";

export const Route = createFileRoute("/city/")({
  head: () => ({
    meta: [
      { title: "Ward console — Fix311 for Ward Offices" },
      { name: "description", content: "Rank what to fix, plan the year's repairs within budget, and publish the plan to residents." },
      { property: "og:title", content: "Ward console — Fix311 for Ward Offices" },
      { property: "og:description", content: "Rank what to fix, plan the year's repairs within budget, and publish the plan to residents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Console,
});

const FILTERS: { key: string; label: string; icon: Category; cats: Category[] }[] = [
  { key: "road", label: "Road", icon: "pothole", cats: ["pothole"] },
  { key: "lights", label: "Streetlights", icon: "streetlight", cats: ["streetlight"] },
  { key: "trees", label: "Trees", icon: "tree", cats: ["tree"] },
  { key: "sidewalks", label: "Sidewalks", icon: "sidewalk", cats: ["sidewalk"] },
  { key: "hazards", label: "Hazards", icon: "ice", cats: ["ice", "snow", "flooding"] },
  { key: "sanitation", label: "Sanitation", icon: "trash", cats: ["trash", "rodents", "graffiti"] },
];

/**
 * Popover anchor: the block's north edge, a little past it, so the popup (placed above when it
 * fits) leaves the whole block and its markers visible below it (QA-W #4).
 */
const northEdge = (b: Block) => ({ lng: (b.bbox[0] + b.bbox[2]) / 2, lat: b.bbox[3] + (b.bbox[3] - b.bbox[1]) * 0.12 });

function useReducedMotionSafe() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduce(mq.matches);
    const on = () => setReduce(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduce;
}

function Console() {
  const reports = useReports();
  const weights = useWardWeights();
  const plan = usePlan();
  const reduce = useReducedMotionSafe();
  // AI drafts (draft-work-order) replace formula drafts as they arrive; precompute runs once.
  useDraftsVersion();
  usePrecomputeDrafts();
  const aiCalls = useAiCalls();
  const mountedAt = useRef(Date.now());

  // Empty = All (FilterMenu convention).
  const [filters, setFilters] = useState<string[]>([]);
  const [view, setView] = useState<"now" | "after">("now");
  const [density, setDensity] = useState(true);
  const [pop, setPop] = useState<{ blockId: string; reportId: string | null } | null>(null);
  const [selectedReport, setSelectedReport] = useState<string | null>(null);
  const [flyToId, setFlyToId] = useState<string | null>(null);
  const [hoverBlock, setHoverBlock] = useState<string | null>(null);
  const [details, setDetails] = useState<{ blockId: string; reportId: string | null } | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);

  // Seed time: draft every block once (no AI). The popover then opens instantly.
  useEffect(() => {
    warmDrafts();
  }, []);

  // Ranking: a public formula over every open report (no AI). Re-sorts live when weights change.
  const rows: RankedRow[] = useMemo(() => {
    const byId = new Map(reports.map((r) => [r.id, r]));
    return rankReports(priorityInputsFor(reports), weights)
      .map((r) => ({ ...r, report: byId.get(r.id)! }))
      .filter((r) => r.report);
  }, [reports, weights]);
  const rowById = useMemo(() => new Map(rows.map((r) => [r.id, r])), [rows]);

  // Block priority for Fill by priority: the block's best report (urgent first), else density.
  const candidates: Candidate[] = useMemo(
    () =>
      BLOCKS.flatMap((b) => {
        const d = draftFor(b);
        if (!d) return [];
        const inBlock = rows.filter((r) => blockOfReport(r.report)?.id === b.id);
        const best = inBlock[0];
        return [{ blockId: b.id, amount: d.estimate.total, urgent: inBlock.some((r) => r.urgent), score: Math.max(best?.score ?? 0, densityScore(b)) }];
      }),
    [rows],
  );

  const planned = plannedTotal(plan);
  const left = WARD_MENU_BUDGET - planned;
  const planIds = plan.items.map((i) => i.blockId);
  const blockName = (id: string) => {
    const b = BLOCKS.find((x) => x.id === id);
    return b?.label ?? b?.name ?? id;
  };
  const projects = plan.items.map((i) => ({ id: i.blockId, name: blockName(i.blockId), amount: i.amount }));
  const previewBlock = hoverBlock && !planIds.includes(hoverBlock) ? hoverBlock : null;
  const previewDraft = previewBlock ? draftFor(previewBlock) : null;
  const preview = previewBlock && previewDraft ? { id: previewBlock, name: blockName(previewBlock), amount: previewDraft.estimate.total } : undefined;

  const visibleCats = (filters.length ? FILTERS.filter((f) => filters.includes(f.key)) : FILTERS).flatMap((f) => f.cats);
  const urgentIds = rows.filter((r) => r.urgent).map((r) => r.id);
  // A petition block whose report is already flagged urgent shows ONE badge on that marker
  // (QA-W #3); block flags remain for petitions without an urgent marker.
  const petitionBlockIds = [
    ...new Set(
      reports
        .filter((r) => r.petition && r.petition.signatures > 0 && !urgentIds.includes(r.id))
        .map((r) => blockOfReport(r)?.id)
        .filter((x): x is string => !!x),
    ),
  ];
  // Planning (add, remove, fill, publish) never calls AI; the one-time precompute isn't planning.
  const aiCallsWhilePlanning = aiCalls.filter((c) => c.at >= mountedAt.current && !c.report_id.startsWith("precompute")).length;

  const openBlock = (blockId: string, reportId: string | null = null) => {
    setPop({ blockId, reportId });
    setSelectedReport(reportId);
  };
  // From the list: fly to the report (it may be off screen). From the map: it's already in view,
  // so don't move the map; the popup then opens above the block instead of covering it.
  const selectReport = (id: string, fly = true) => {
    const r = reports.find((x) => x.id === id);
    if (!r) return;
    const b = blockOfReport(r);
    setSelectedReport(id);
    if (fly) setFlyToId(id);
    if (b) setPop({ blockId: b.id, reportId: id });
    else setPop(null);
  };

  const add = (blockId: string, variant: "full" | "patch", amount?: number, quantities?: Record<string, number>) => {
    const b = BLOCKS.find((x) => x.id === blockId);
    const d = draftFor(blockId);
    if (!b || !d) return;
    const cost = amount ?? (variant === "patch" && d.patch ? d.patch.cost : d.estimate.total);
    if (cost > WARD_MENU_BUDGET - plannedTotal(getPlan())) return; // never past 100%
    addToPlan({
      blockId,
      amount: cost,
      quantities: quantities ?? (variant === "patch" ? { patch: 1 } : Object.fromEntries(d.estimate.lines.map((l) => [l.key, l.qty]))),
      month: d.month,
      variant,
    });
    setHoverBlock(null);
    toast(`Added to plan: ${blockName(blockId)}`, { description: `${variant === "patch" ? "Patch only, " : ""}${money(cost)}, ${d.month}` });
  };

  const fill = () => {
    const pick = pickFill(candidates, new Set(planIds), left);
    if (!pick.length) {
      toast("Nothing else fits", { description: `${money(left)} left in the budget.` });
      return;
    }
    const items = pick.map((c) => {
      const d = draftFor(c.blockId)!;
      return { blockId: c.blockId, amount: c.amount, quantities: Object.fromEntries(d.estimate.lines.map((l) => [l.key, l.qty])), month: d.month, variant: "full" as const };
    });
    const snapshot = fillByPriority(items, { staggerMs: reduce ? 0 : 150 });
    const sum = pick.reduce((s, c) => s + c.amount, 0);
    toast(`Added ${pick.length} ${pick.length === 1 ? "repair" : "repairs"} by priority`, {
      description: `${money(sum)}. No AI calls.`,
      // Fill animates in over ~1.5 s; leave time to undo after it settles.
      duration: 10_000,
      action: { label: "Undo", onClick: () => restorePlan(snapshot) },
    });
  };

  const popBlock = pop ? BLOCKS.find((b) => b.id === pop.blockId) : undefined;
  const popRow = pop?.reportId ? rowById.get(pop.reportId) : undefined;
  const popReport = pop?.reportId ? reports.find((r) => r.id === pop.reportId) : undefined;
  // Anchor on the block (it's a block popup); a report outside any block anchors on its pin.
  const anchor = popBlock ? northEdge(popBlock) : popReport ? { lng: popReport.lng, lat: popReport.lat } : null;
  const signaturesFor = (b: Block) =>
    reports.filter((r) => blockOfReport(r)?.id === b.id).reduce((m, r) => Math.max(m, r.petition?.signatures ?? 0), 0);

  // Escape closes the details panel wherever focus is (it covers the plan column).
  useEffect(() => {
    if (!details) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDetails(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [details]);
  const detailBlock = details ? BLOCKS.find((b) => b.id === details.blockId) : undefined;
  const detailReport = details?.reportId ? reports.find((r) => r.id === details.reportId) : undefined;
  const detailItem = detailBlock ? plan.items.find((i) => i.blockId === detailBlock.id) : undefined;

  return (
    <TooltipProvider delayDuration={100}>
      <main className="flex h-[calc(100dvh-3.5rem)] min-h-[640px] flex-col overflow-clip">
        <h1 className="sr-only">Ward {WARD} console</h1>
        {/* Budget bar: always visible under the navy header (SPEC §7.1) */}
        <div className="shrink-0 border-b border-hairline bg-card px-5 py-1">
          <BudgetBar compact text total={WARD_MENU_BUDGET} projects={projects} preview={preview} />
        </div>

        <div className="relative flex min-h-0 flex-1 overflow-clip">
          <aside aria-label="Priorities" className="flex min-h-0 w-[280px] shrink-0 flex-col overflow-clip border-r border-hairline bg-card xl:w-[320px]">
            <PriorityList
              rows={rows}
              selectedId={selectedReport}
              onSelect={(r) => selectReport(r.id)}
              onHover={(r) => setHoverBlock(r ? (blockOfReport(r.report)?.id ?? null) : null)}
            />
          </aside>

          <section aria-label="Ward map" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-clip">
            {/* Toolbar above the map (not over it): live counts, then the map controls. */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-hairline bg-canvas px-3 py-2">
              <MonitorStrip reports={reports} className="mr-auto" />
              <FilterMenu
                options={FILTERS.map((f) => ({ value: f.key, label: f.label, icon: `/icons/${f.icon}.png` }))}
                value={filters}
                onChange={setFilters}
                allLabel="All reports"
                className="shadow-none ring-1 ring-hairline ring-inset"
              />
              <button
                type="button"
                aria-pressed={density}
                onClick={() => setDensity((d) => !d)}
                title="Density: shade each block by how many reports it has"
                aria-label="Density, reports per block"
                className={cn(
                  "inline-flex h-11 shrink-0 items-center gap-2 rounded-button bg-white px-2.5 text-caption font-semibold ring-1 ring-hairline ring-inset transition-colors hover:bg-sky",
                  density ? "text-ink" : "text-steel",
                )}
              >
                <span aria-hidden="true" className="flex gap-px">
                  {["#FCE7C4", "#F7C77E", "#F2A541", "#D9822B"].map((c) => (
                    <span key={c} className="h-3 w-2 first:rounded-l-[2px] last:rounded-r-[2px]" style={{ background: density ? c : "var(--hairline)" }} />
                  ))}
                </span>
                <span className="hidden xl:inline">Density</span>
              </button>
              <ToggleGroup
                type="single"
                value={view}
                onValueChange={(v) => v && setView(v as "now" | "after")}
                aria-label="Map view"
                className="h-11 gap-0 overflow-hidden rounded-button bg-white ring-1 ring-hairline ring-inset"
              >
                {(["now", "after"] as const).map((v) => (
                  <ToggleGroupItem
                    key={v}
                    value={v}
                    className="h-11 min-w-11 rounded-none px-3 text-caption font-semibold text-steel data-[state=on]:bg-ink data-[state=on]:text-white"
                  >
                    {v === "now" ? "Now" : "After plan"}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            {/* overflow-clip: markers and the popover never draw outside the map, and nothing can
                scroll the layout when a control inside takes focus (QA-D #1). */}
            <div className="relative min-h-0 flex-1 overflow-clip">
            <ReportMap
              mode="city"
              className="absolute inset-0"
              categories={visibleCats}
              selectedReportId={selectedReport}
              onSelectReport={(id) => selectReport(id, false)}
              selectedBlockId={pop?.blockId ?? null}
              onSelectBlock={(id) => (id ? openBlock(id) : (setPop(null), setSelectedReport(null)))}
              onHoverBlock={setHoverBlock}
              showDensity={density}
              afterPlan={view === "after"}
              planBlockIds={planIds}
              urgentIds={urgentIds}
              petitionBlockIds={petitionBlockIds}
              flyToId={flyToId}
              popover={
                popBlock && anchor
                  ? {
                      ...anchor,
                      content: (
                        <BlockPopover
                          key={`${popBlock.id}-${pop?.reportId ?? ""}`}
                          block={popBlock}
                          draft={draftFor(popBlock)}
                          row={popRow}
                          item={plan.items.find((i) => i.blockId === popBlock.id)}
                          left={left}
                          signatures={signaturesFor(popBlock)}
                          onAdd={(variant) => add(popBlock.id, variant)}
                          onRemove={() => removeFromPlan(popBlock.id)}
                          onDetails={() => setDetails({ blockId: popBlock.id, reportId: pop?.reportId ?? null })}
                          onPreview={(on) => setHoverBlock(on ? popBlock.id : null)}
                          onClose={() => {
                            setPop(null);
                            setSelectedReport(null);
                          }}
                        />
                      ),
                    }
                  : null
              }
            />

            </div>
          </section>

          <aside aria-label="2027 plan" className="flex min-h-0 w-[300px] shrink-0 flex-col overflow-clip border-l border-hairline bg-card xl:w-[340px]">
            <PlanCart
              plan={plan}
              selectedBlockId={pop?.blockId ?? null}
              aiCallsWhilePlanning={aiCallsWhilePlanning}
              onOpen={(id) => {
                openBlock(id);
                setFlyToId(id);
              }}
              onRemove={removeFromPlan}
              onHover={setHoverBlock}
              onFill={fill}
              onPublish={() => setPublishOpen(true)}
              onClear={() => {
                const snapshot = getPlan();
                clearPlan();
                toast("Plan cleared", { duration: 10_000, action: { label: "Undo", onClick: () => restorePlan(snapshot) } });
              }}
            />
          </aside>
        {/* "Report details" / "Cost details": a non-modal panel over the plan column; the map,
              list and budget bar stay usable. Escape or × closes it (QA-W #8). */}
          <AnimatePresence>
            {detailBlock ? (
              <motion.section
                key={detailBlock.id + (details?.reportId ?? "")}
                role="dialog"
                aria-label={detailReport ? `Report details: ${detailReport.title}` : `Cost details: ${detailBlock.name}`}
                initial={reduce ? false : { x: 24, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { x: 24, opacity: 0 }}
                transition={{ duration: 0.18 }}
                  className="absolute inset-y-0 right-0 z-40 flex w-[min(460px,100%)] flex-col border-l border-hairline bg-card shadow-float"
              >
                <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-hairline pr-1 pl-5">
                  <p className="text-body-strong text-ink">{detailReport ? "Report details" : "Cost details"}</p>
                  <Button variant="ghost" size="icon" aria-label="Close details" onClick={() => setDetails(null)}>
                    <X />
                  </Button>
                </div>
                <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                  {detailReport ? <ReportPanel marker={detailReport} /> : null}
                  <WorkOrderPanel
                    key={detailBlock.id}
                    block={detailBlock}
                    item={detailItem}
                    left={left + (detailItem?.amount ?? 0)}
                    onAdd={(amount, quantities, variant) => add(detailBlock.id, variant, amount, quantities)}
                    onRemove={() => removeFromPlan(detailBlock.id)}
                  />
                </div>
              </motion.section>
            ) : null}
          </AnimatePresence>
        </div>

        <PublishDialog
          open={publishOpen}
          onOpenChange={setPublishOpen}
          count={plan.items.length}
          total={planned}
          onConfirm={() => {
            publishPlan();
            toast("Plan published", { description: "Residents on these blocks now see the month of their repair." });
          }}
        />


      </main>
    </TooltipProvider>
  );
}
