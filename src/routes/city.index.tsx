import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronRight, X } from "lucide-react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Button } from "@/components/ui/button";
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Category } from "@/lib/demo-content";
import { BLOCKS, type Block } from "@/lib/blocks";
import { useReports } from "@/lib/reports-store";
import { isSafetyRisk, rankReports, URGENT_SCORE } from "@/lib/priority";
import { priorityInputsFor } from "@/lib/priority-seed";
import { usePriorityWeights } from "@/lib/priority-weights";
import { draftFor, useDraftsVersion, usePrecomputeDrafts, warmDrafts } from "@/lib/drafts";
import { autoSelectIds, blockIdOf, buildQueue, selectionSummary, whySentences, type Project } from "@/lib/priority-queue";
import { useRepairHistory, type RepairType } from "@/lib/repair-history";
import { addManyToPlan, addToPlan, clearPlan, getPlan, publishPlan, removeFromPlan, removeManyFromPlan, restorePlan, usePlan } from "@/lib/plan-store";
import { useAiCalls } from "@/lib/ai/client";
import { ReportMap } from "@/components/fix311/ReportMap";
import { WorkOrderPanel } from "@/components/fix311/WorkOrderPanel";
import { ReportPanel } from "@/components/fix311/ReportPanel";
import { PublishDialog } from "@/components/fix311/PublishDialog";
import { FilterMenu } from "@/components/fix311/FilterMenu";
import { PriorityQueue, QueueSection } from "@/components/console/PriorityQueue";
import { KpiStrip } from "@/components/console/KpiStrip";
import { CompareCard, type CompareRow } from "@/components/console/CompareCard";
import { PredictionAccuracyCard } from "@/components/console/PredictionAccuracyCard";

export const Route = createFileRoute("/city/")({
  head: () => ({
    meta: [
      { title: "Government Console — Fix311 Government Console" },
      { name: "description", content: "Rank what to fix, plan the year's repairs, and publish the plan to residents." },
      { property: "og:title", content: "Government Console — Fix311 Government Console" },
      { property: "og:description", content: "Rank what to fix, plan the year's repairs, and publish the plan to residents." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Console,
});

/** Map filters. The first four are the repair project types the queue shows. */
const FILTERS: { key: string; label: string; icon: Category; cats: Category[]; type?: RepairType }[] = [
  { key: "road", label: "Road", icon: "pothole", cats: ["pothole"], type: "road" },
  { key: "lights", label: "Streetlights", icon: "streetlight", cats: ["streetlight"], type: "streetlights" },
  { key: "trees", label: "Trees", icon: "tree", cats: ["tree"], type: "trees" },
  { key: "sidewalks", label: "Sidewalks", icon: "sidewalk", cats: ["sidewalk"], type: "sidewalks" },
  { key: "hazards", label: "Hazards", icon: "ice", cats: ["ice", "snow", "flooding"] },
  { key: "sanitation", label: "Sanitation", icon: "trash", cats: ["trash", "rodents", "graffiti"] },
];

type View = "now" | "after" | "compare";
/** One toast for "AI auto-select urgent", dismissed when the switch is turned off. */
const AUTO_TOAST = "auto-select-urgent";
const VIEWS: { value: View; label: string }[] = [
  { value: "now", label: "Now" },
  { value: "after", label: "After plan" },
  { value: "compare", label: "Compare" },
];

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
  const weights = usePriorityWeights();
  const history = useRepairHistory();
  const plan = usePlan();
  const reduce = useReducedMotionSafe();
  // AI drafts (draft-work-order) replace formula drafts as they arrive; precompute runs once.
  useDraftsVersion();
  usePrecomputeDrafts();
  const aiCalls = useAiCalls();
  const mountedAt = useRef(Date.now());

  // Empty = All (FilterMenu convention).
  const [filters, setFilters] = useState<string[]>([]);
  const [view, setView] = useState<View>("now");
  const [density, setDensity] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<string | null>(null);
  // Report details (ReportPanel: status + conversation with the official reply composer). Opened from
  // a map marker ("Back to queue") or from the work order's "Reports on this block" ("Back to work order").
  const [reportPanel, setReportPanel] = useState<{ id: string; from: "map" | "workorder" } | null>(null);
  const [flyToId, setFlyToId] = useState<string | null>(null);
  const [publishOpen, setPublishOpen] = useState(false);
  const [autoOn, setAutoOn] = useState(false);
  const [autoAdded, setAutoAdded] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(true);

  // Seed time: draft every block once (no AI), so the work order opens instantly.
  useEffect(() => {
    warmDrafts();
  }, []);

  const inputs = useMemo(() => priorityInputsFor(reports), [reports]);
  // The queue: every repair project, ranked by the urgency formula (no AI), priced by the prediction.
  const queue: Project[] = useMemo(
    () => buildQueue({ blocks: BLOCKS, markers: reports, inputs, weights, history }),
    [reports, inputs, weights, history],
  );
  const types = filters.length ? FILTERS.filter((f) => filters.includes(f.key) && f.type).map((f) => f.type!) : [];
  const shown = filters.length ? queue.filter((p) => types.includes(p.type)) : queue;

  const selected = useMemo(() => new Set(plan.items.map((i) => i.blockId)), [plan]);
  const publishedIds = useMemo(() => new Set(plan.items.filter((i) => i.status === "published").map((i) => i.blockId)), [plan]);
  const amountOf = (p: Project) => plan.items.find((i) => i.blockId === p.id)?.amount ?? p.prediction.costMid;
  const summary = selectionSummary(queue, selected, amountOf);
  const why = whySentences(queue, selected);
  const urgentProjects = queue.filter((p) => p.urgency.urgent);
  const status: "empty" | "draft" | "published" =
    plan.items.length === 0 ? "empty" : plan.items.every((i) => i.status === "published") ? "published" : "draft";

  // Map flags: markers on urgent projects, and reports that score 70+ themselves.
  const reportScores = useMemo(() => rankReports(inputs, weights), [inputs, weights]);
  const urgentBlockIds = new Set(urgentProjects.map((p) => p.id));
  const urgentIds = reports
    .filter((r) => urgentBlockIds.has(blockIdOf(r, BLOCKS) ?? "") || reportScores.some((s) => s.id === r.id && s.urgent))
    .filter((r) => inputs.some((i) => i.id === r.id))
    .map((r) => r.id);
  // One badge per place: petition flags only on blocks where no marker already shows Urgent.
  const petitionBlockIds = queue
    .filter((p) => p.input.signatures > 0 && !reports.some((r) => urgentIds.includes(r.id) && blockIdOf(r, BLOCKS) === p.id))
    .map((p) => p.id);
  const visibleCats = (filters.length ? FILTERS.filter((f) => filters.includes(f.key)) : FILTERS).flatMap((f) => f.cats);

  // Planning (select, auto-select, publish) never calls AI; the one-time precompute isn't planning.
  const aiCallsWhilePlanning = aiCalls.filter((c) => c.at >= mountedAt.current && !c.report_id.startsWith("precompute")).length;

  const nameOf = (id: string) => {
    const b = BLOCKS.find((x) => x.id === id);
    return b?.label ?? b?.name ?? id;
  };
  const planInput = (p: Project, amount = p.prediction.costMid, quantities?: Record<string, number>) => {
    const d = draftFor(p.block);
    return {
      blockId: p.id,
      amount,
      quantities: quantities ?? Object.fromEntries((d?.estimate.lines ?? []).map((l) => [l.key, l.qty])),
      month: d?.month ?? p.block.draft.month,
      variant: "full" as const,
    };
  };

  const select = (id: string, on: boolean, amount?: number, quantities?: Record<string, number>) => {
    const p = queue.find((x) => x.id === id);
    if (!p) return;
    if (on) {
      addToPlan(planInput(p, amount, quantities));
      toast(`Added to the repair schedule: ${nameOf(id)}`, { description: `AI predicted ${money(amount ?? p.prediction.costMid)}, ${planInput(p).month}` });
    } else {
      removeFromPlan(id);
      setAutoAdded((a) => a.filter((x) => x !== id));
    }
  };

  const auto = (on: boolean) => {
    setAutoOn(on);
    if (on) {
      const ids = autoSelectIds(queue, selected);
      if (!ids.length) {
        toast(`Every project scoring ${URGENT_SCORE} or more is already selected`, { id: AUTO_TOAST });
        setAutoAdded([]);
        return;
      }
      const items = ids.map((id) => planInput(queue.find((p) => p.id === id)!));
      const snapshot = addManyToPlan(items, { staggerMs: reduce ? 0 : 150 });
      setAutoAdded(ids);
      toast(`AI selected ${ids.length.toLocaleString("en-US")} urgent ${ids.length === 1 ? "project" : "projects"}`, {
        description: `${money(items.reduce((s, i) => s + i.amount, 0))} predicted. No AI calls: score ${URGENT_SCORE} or more.`,
        id: AUTO_TOAST,
        duration: 8_000,
        action: {
          label: "Undo",
          onClick: () => {
            restorePlan(snapshot);
            setAutoOn(false);
            setAutoAdded([]);
          },
        },
      });
    } else {
      toast.dismiss(AUTO_TOAST);
      removeManyFromPlan(autoAdded.filter((id) => selected.has(id)));
      setAutoAdded([]);
    }
  };

  const openProject = (id: string, fly = true) => {
    setOpenId(id);
    setSelectedReport(null);
    setReportPanel(null);
    if (fly) setFlyToId(id);
  };
  const closeAll = () => {
    setOpenId(null);
    setSelectedReport(null);
    setReportPanel(null);
  };
  // Map marker: open the report's details (and highlight its block) in the right column.
  const selectReport = (id: string) => {
    const r = reports.find((x) => x.id === id);
    if (!r) return;
    setSelectedReport(id);
    setReportPanel({ id, from: "map" });
    setOpenId(blockIdOf(r, BLOCKS));
  };
  // Work order → "Reports on this block": the report opens over the work order.
  const openReportFromWorkOrder = (id: string) => {
    setSelectedReport(id);
    setReportPanel({ id, from: "workorder" });
  };
  const closeReport = () => {
    if (reportPanel?.from === "workorder") {
      setReportPanel(null);
      setSelectedReport(null);
    } else closeAll();
  };

  // Escape closes the topmost panel (report details, then the work order); they cover the queue column.
  const escRef = useRef<() => boolean>(() => false);
  escRef.current = () => {
    if (reportPanel) closeReport();
    else if (openId) setOpenId(null);
    else return false;
    return true;
  };
  useEffect(() => {
    // Capture phase: a tooltip or other layer that swallows Escape doesn't block closing the panel.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Leave Escape to open modal dialogs, menus and popovers (they close themselves first).
      if (document.querySelector('[role="alertdialog"], [role="menu"], [data-radix-popper-content-wrapper] [role="dialog"], [role="dialog"][data-state="open"]')) return;
      escRef.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);
  // Focus follows the panels: into Report details when it opens (the work order under it goes inert),
  // back to the work order when it closes over one.
  const reportRef = useRef<HTMLElement>(null);
  const workOrderRef = useRef<HTMLElement>(null);
  const reportOpenId = reportPanel?.id ?? null;
  const hadReport = useRef(false);
  useEffect(() => {
    if (reportOpenId) reportRef.current?.focus({ preventScroll: true });
    else if (hadReport.current) workOrderRef.current?.focus({ preventScroll: true });
    hadReport.current = !!reportOpenId;
  }, [reportOpenId]);
  const detailReport = reportPanel ? reports.find((r) => r.id === reportPanel.id) : undefined;
  const detailBlockId = detailReport ? blockIdOf(detailReport, BLOCKS) : null;
  const detailBlock = detailBlockId ? BLOCKS.find((b) => b.id === detailBlockId) : undefined;
  const openBlock: Block | undefined = openId ? BLOCKS.find((b) => b.id === openId) : undefined;
  const openProjectRow = openId ? queue.find((p) => p.id === openId) : undefined;
  const openItem = openBlock ? plan.items.find((i) => i.blockId === openBlock.id) : undefined;

  // Compare: the effect of the selected projects (Now vs After plan), from the same data.
  // Open reports = every report on a project block (block counts + new reports) + open reports elsewhere.
  const outside = inputs.filter((i) => {
    const r = reports.find((x) => x.id === i.id);
    return r ? !blockIdOf(r, BLOCKS) : false;
  }).length;
  const openReports = queue.reduce((s, p) => s + p.input.reports, 0) + outside;
  const fixedReports = queue.filter((p) => selected.has(p.id)).reduce((s, p) => s + p.input.reports, 0);
  const compareRows: CompareRow[] = [
    { label: "Open reports", now: openReports, after: Math.max(0, openReports - fixedReports) },
    { label: `Urgent projects (${URGENT_SCORE}+)`, now: urgentProjects.length, after: urgentProjects.filter((p) => !selected.has(p.id)).length },
    { label: "Safety-risk locations", now: queue.filter((p) => isSafetyRisk(p.input)).length, after: queue.filter((p) => isSafetyRisk(p.input) && !selected.has(p.id)).length },
    { label: "Open neighbor petitions", now: summary.petitionsTotal, after: summary.petitionsTotal - summary.petitionsCovered },
  ];

  return (
    <TooltipProvider delayDuration={100}>
      <main className="flex h-[calc(100dvh-3.5rem)] min-h-[640px] flex-col overflow-clip">
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-b border-hairline bg-card px-4 py-2">
          <h1 className="text-title-1 whitespace-nowrap text-ink">Every repair, priced and prioritized by AI.</h1>
          <KpiStrip
            openReports={openReports}
            urgent={urgentProjects.length}
            selected={summary.count}
            cost={summary.cost}
            crewDays={summary.crewDays}
            status={status}
          />
        </div>

        <div className="relative flex min-h-0 flex-1 overflow-clip">
          <section aria-label="City map" className="flex min-h-0 min-w-0 flex-1 flex-col overflow-clip">
            {/* Toolbar above the map (not over it). */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-hairline bg-canvas px-3 py-2">
              <FilterMenu
                options={FILTERS.map((f) => ({ value: f.key, label: f.label, icon: `/icons/${f.icon}.png` }))}
                value={filters}
                onChange={setFilters}
                allLabel="All types"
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
              <span className="mr-auto hidden items-center gap-1.5 text-caption text-steel lg:inline-flex">
                <span aria-hidden="true" className="h-3 w-4 rounded-[3px] ring-[2.5px] ring-lake ring-inset" />
                Selected
              </span>
              <ToggleGroup
                type="single"
                value={view}
                onValueChange={(v) => {
                  if (!v) return;
                  setView(v as View);
                  if (v === "compare") setCompareOpen(true);
                }}
                aria-label="Map view"
                className="ml-auto h-11 gap-0 overflow-hidden rounded-button bg-white ring-1 ring-hairline ring-inset"
              >
                {VIEWS.map((v) => (
                  <ToggleGroupItem
                    key={v.value}
                    value={v.value}
                    className="h-11 min-w-11 rounded-none px-3 text-caption font-semibold text-steel data-[state=on]:bg-ink data-[state=on]:text-white"
                  >
                    {v.label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </div>
            {/* overflow-clip: markers never draw outside the map, and nothing can scroll the layout. */}
            <div className="relative min-h-0 flex-1 overflow-clip">
              <ReportMap
                mode="city"
                className="absolute inset-0"
                categories={visibleCats}
                selectedReportId={selectedReport}
                onSelectReport={selectReport}
                selectedBlockId={openId}
                onSelectBlock={(id) => (id ? openProject(id, false) : closeAll())}
                showDensity={density}
                afterPlan={view !== "now"}
                planBlockIds={[...selected]}
                urgentIds={urgentIds}
                petitionBlockIds={petitionBlockIds}
                flyToId={flyToId}
              />
              {view === "compare" && compareOpen ? (
                <div className="absolute top-3 left-3 z-20">
                  <CompareCard rows={compareRows} onClose={() => setCompareOpen(false)} />
                </div>
              ) : null}
            </div>
          </section>

          <aside aria-label="AI Priority Queue" className="relative flex min-h-0 w-[380px] shrink-0 flex-col overflow-clip border-l border-hairline bg-card xl:w-[440px]">
            <PriorityQueue
              projects={shown}
              totalProjects={queue.length}
              selected={selected}
              publishedIds={publishedIds}
              openId={openId}
              summary={summary}
              why={why}
              autoOn={autoOn}
              aiCallsWhilePlanning={aiCallsWhilePlanning}
              status={status}
              onToggle={(id, on) => select(id, on)}
              onAuto={auto}
              onOpen={(id) => openProject(id)}
              onPublish={() => setPublishOpen(true)}
              onClear={() => {
                const snapshot = getPlan();
                clearPlan();
                setAutoOn(false);
                setAutoAdded([]);
                toast("Repair schedule cleared", { duration: 10_000, action: { label: "Undo", onClick: () => restorePlan(snapshot) } });
              }}
              footerSlot={
                <QueueSection title="Prediction accuracy">
                  <PredictionAccuracyCard />
                </QueueSection>
              }
            />

            {/* Engineering work order: a panel over the queue column; the map stays usable.
                Escape or × closes it and the queue is back. */}
            <AnimatePresence>
              {openBlock ? (
                <motion.section
                  key={openBlock.id}
                  role="dialog"
                  aria-label={`Work order: ${openBlock.label ?? openBlock.name}`}
                  ref={workOrderRef}
                  tabIndex={-1}
                  // Covered by Report details: out of the tab order and the accessibility tree.
                  inert={!!detailReport}
                  initial={reduce ? false : { x: 24, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { x: 24, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="absolute inset-0 z-40 flex flex-col bg-card outline-none"
                >
                  <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-hairline pr-1 pl-5">
                    <p className="text-body-strong text-ink">Work order</p>
                    <Button variant="ghost" className="h-11 gap-1 text-steel" onClick={() => setOpenId(null)}>
                      Back to queue <X aria-hidden="true" />
                    </Button>
                  </div>
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    <WorkOrderPanel
                      key={openBlock.id}
                      block={openBlock}
                      project={openProjectRow}
                      totalProjects={queue.length}
                      item={openItem}
                      onAdd={(amount, quantities) => select(openBlock.id, true, amount, quantities)}
                      onRemove={() => select(openBlock.id, false)}
                      reports={reports.filter((r) => r.kind !== "road_work" && blockIdOf(r, BLOCKS) === openBlock.id)}
                      onOpenReport={openReportFromWorkOrder}
                    />
                  </div>
                </motion.section>
              ) : null}
            </AnimatePresence>

            {/* Report details: status, neighbors and the conversation, where the City posts official
                replies ("Notify everyone on this report"). Over the work order / queue column. */}
            <AnimatePresence>
              {detailReport ? (
                <motion.section
                  key={detailReport.id}
                  role="dialog"
                  aria-label={`Report details: ${detailReport.title}`}
                  ref={reportRef}
                  tabIndex={-1}
                  initial={reduce ? false : { x: 24, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={reduce ? { opacity: 0 } : { x: 24, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="absolute inset-0 z-50 flex flex-col bg-card outline-none"
                >
                  <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-hairline pr-1 pl-5">
                    <p className="text-body-strong text-ink">Report details</p>
                    <Button
                      variant="ghost"
                      className="h-11 gap-1 text-steel"
                      onClick={closeReport}
                    >
                      {reportPanel?.from === "workorder" ? "Back to work order" : "Back to queue"} <X aria-hidden="true" />
                    </Button>
                  </div>
                  {reportPanel?.from === "map" && detailBlock ? (
                    <button
                      type="button"
                      onClick={() => {
                        setReportPanel(null);
                        setOpenId(detailBlock.id);
                      }}
                      className="flex min-h-11 shrink-0 items-center gap-2 border-b border-hairline bg-sky/60 px-5 text-left text-caption text-steel transition-colors hover:bg-sky"
                    >
                      <span className="min-w-0 flex-1 truncate">
                        Work order: <span className="font-semibold text-ink">{detailBlock.label ?? detailBlock.name}</span>
                      </span>
                      <span className="shrink-0 font-semibold text-lake">Open</span>
                      <ChevronRight className="size-4 shrink-0 text-lake" aria-hidden="true" />
                    </button>
                  ) : null}
                  <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
                    <ReportPanel marker={detailReport} />
                  </div>
                </motion.section>
              ) : null}
            </AnimatePresence>
          </aside>
        </div>

        <PublishDialog
          open={publishOpen}
          onOpenChange={setPublishOpen}
          count={plan.items.length}
          total={plan.items.reduce((s, i) => s + i.amount, 0)}
          onConfirm={() => {
            publishPlan();
            toast("Repair schedule published", { description: "Residents on these blocks now see the month and the predicted cost." });
          }}
        />
      </main>
    </TooltipProvider>
  );
}
