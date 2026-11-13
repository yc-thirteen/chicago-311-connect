import { useEffect, useMemo, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { TooltipProvider } from "@/components/ui/tooltip";
import { WARD_MENU_BUDGET, type Category } from "@/lib/demo-content";
import { BLOCKS, type Block } from "@/lib/ward";
import { useReports } from "@/lib/reports-store";
import { rankReports } from "@/lib/priority";
import { priorityInputsFor } from "@/lib/priority-seed";
import { useWardWeights } from "@/lib/ward-weights";
import { blockOfReport, draftFor, warmDrafts } from "@/lib/drafts";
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

const center = (b: Block) => ({ lng: (b.bbox[0] + b.bbox[2]) / 2, lat: (b.bbox[1] + b.bbox[3]) / 2 });

function Console() {
  const reports = useReports();
  const weights = useWardWeights();
  const plan = usePlan();
  const reduce = useReducedMotion();
  const aiCalls = useAiCalls();
  const mountedAt = useRef(Date.now());

  const [filters, setFilters] = useState<string[]>(FILTERS.map((f) => f.key));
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

  const visibleCats = FILTERS.filter((f) => filters.includes(f.key)).flatMap((f) => f.cats);
  const urgentIds = rows.filter((r) => r.urgent).map((r) => r.id);
  const petitionBlockIds = [...new Set(reports.filter((r) => r.petition && r.petition.signatures > 0).map((r) => blockOfReport(r)?.id).filter((x): x is string => !!x))];
  const aiCallsWhilePlanning = aiCalls.filter((c) => c.at >= mountedAt.current).length;

  const openBlock = (blockId: string, reportId: string | null = null) => {
    setPop({ blockId, reportId });
    setSelectedReport(reportId);
  };
  const selectReport = (id: string) => {
    const r = reports.find((x) => x.id === id);
    if (!r) return;
    const b = blockOfReport(r);
    setSelectedReport(id);
    setFlyToId(id);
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
      action: { label: "Undo", onClick: () => restorePlan(snapshot) },
    });
  };

  const popBlock = pop ? BLOCKS.find((b) => b.id === pop.blockId) : undefined;
  const popRow = pop?.reportId ? rowById.get(pop.reportId) : undefined;
  const popReport = pop?.reportId ? reports.find((r) => r.id === pop.reportId) : undefined;
  // Anchor on the block (it's a block popup); a report outside any block anchors on its pin.
  const anchor = popBlock ? center(popBlock) : popReport ? { lng: popReport.lng, lat: popReport.lat } : null;
  const signaturesFor = (b: Block) =>
    reports.filter((r) => blockOfReport(r)?.id === b.id).reduce((m, r) => Math.max(m, r.petition?.signatures ?? 0), 0);

  const detailBlock = details ? BLOCKS.find((b) => b.id === details.blockId) : undefined;
  const detailReport = details?.reportId ? reports.find((r) => r.id === details.reportId) : undefined;
  const detailItem = detailBlock ? plan.items.find((i) => i.blockId === detailBlock.id) : undefined;

  return (
    <TooltipProvider delayDuration={100}>
      <main className="flex h-[calc(100dvh-3.5rem)] min-h-[640px] flex-col">
        {/* Budget bar: always visible under the navy header (SPEC §7.1) */}
        <div className="shrink-0 border-b border-hairline bg-card px-5 py-2.5">
          <BudgetBar compact text total={WARD_MENU_BUDGET} projects={projects} preview={preview} />
        </div>

        <div className="flex min-h-0 flex-1">
          <aside aria-label="Priorities" className="w-[320px] shrink-0 border-r border-hairline bg-card">
            <PriorityList
              rows={rows}
              selectedId={selectedReport}
              onSelect={(r) => selectReport(r.id)}
              onHover={(r) => setHoverBlock(r ? (blockOfReport(r.report)?.id ?? null) : null)}
            />
          </aside>

          <section aria-label="Ward map" className="flex min-w-0 flex-1 flex-col">
            <div className="flex shrink-0 flex-col gap-2 border-b border-hairline bg-canvas px-3 py-2">
              <div className="flex items-start justify-between gap-2">
                <MonitorStrip reports={reports} className="pointer-events-auto" />
                <ToggleGroup
                  type="single"
                  value={view}
                  onValueChange={(v) => v && setView(v as "now" | "after")}
                  aria-label="Map view"
                  className="gap-1 rounded-card bg-white p-1 ring-1 ring-hairline ring-inset"
                >
                  {(["now", "after"] as const).map((v) => (
                    <ToggleGroupItem key={v} value={v} className="h-8 rounded-button px-3 text-caption font-semibold data-[state=on]:bg-ink data-[state=on]:text-white">
                      {v === "now" ? "Now" : "After plan"}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
              </div>
              <div className="flex items-start justify-between gap-2">
                <ToggleGroup
                  type="multiple"
                  value={filters}
                  onValueChange={setFilters}
                  aria-label="Show report types"
                  className="flex-wrap justify-start gap-1 rounded-card bg-white p-1 ring-1 ring-hairline ring-inset"
                >
                  {FILTERS.map((f) => (
                    <ToggleGroupItem
                      key={f.key}
                      value={f.key}
                      aria-label={f.label}
                      className="h-7 gap-1.5 rounded-button px-2 text-caption font-semibold text-steel data-[state=on]:bg-sky data-[state=on]:text-ink"
                    >
                      <img src={`/icons/${f.icon}.png`} alt="" className="size-4" />
                      {f.label}
                    </ToggleGroupItem>
                  ))}
                </ToggleGroup>
                <button
                  type="button"
                  aria-pressed={density}
                  onClick={() => setDensity((d) => !d)}
                  className={cn(
                    "inline-flex h-9 shrink-0 items-center gap-2 rounded-card bg-white px-3 text-caption font-semibold ring-1 ring-hairline ring-inset",
                    density ? "text-ink" : "text-steel",
                  )}
                >
                  <span aria-hidden="true" className="flex gap-px">
                    {["#FCE7C4", "#F7C77E", "#F2A541", "#D9822B"].map((c) => (
                      <span key={c} className="h-3 w-2 first:rounded-l-[2px] last:rounded-r-[2px]" style={{ background: density ? c : "var(--hairline)" }} />
                    ))}
                  </span>
                  Reports per block
                </button>
              </div>
            </div>
            <div className="relative min-h-0 flex-1">
            <ReportMap
              mode="city"
              className="absolute inset-0"
              categories={visibleCats}
              selectedReportId={selectedReport}
              onSelectReport={selectReport}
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

          <aside aria-label="2027 plan" className="w-[360px] shrink-0 border-l border-hairline bg-card">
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
                toast("Plan cleared", { action: { label: "Undo", onClick: () => restorePlan(snapshot) } });
              }}
            />
          </aside>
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

        <Sheet open={!!detailBlock} onOpenChange={(o) => !o && setDetails(null)}>
          <SheetContent side="right" className="w-[480px] overflow-y-auto p-0 sm:max-w-[480px]">
            <SheetTitle className="sr-only">{detailBlock?.name ?? "Work order"}</SheetTitle>
            <SheetDescription className="sr-only">Work order details with line items</SheetDescription>
            {detailReport ? <ReportPanel marker={detailReport} /> : null}
            {detailBlock ? (
              <WorkOrderPanel
                key={detailBlock.id}
                block={detailBlock}
                item={detailItem}
                left={left + (detailItem?.amount ?? 0)}
                onAdd={(amount, quantities, variant) => add(detailBlock.id, variant, amount, quantities)}
                onRemove={() => removeFromPlan(detailBlock.id)}
                onClose={() => setDetails(null)}
              />
            ) : null}
          </SheetContent>
        </Sheet>
      </main>
    </TooltipProvider>
  );
}
