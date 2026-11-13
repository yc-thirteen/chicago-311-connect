import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { money } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { FUNDED_PROJECTS, HYDE_PARK_MARKERS, WARD_MENU_BUDGET, type Category } from "@/lib/demo-content";
import { BLOCKS, totalReports } from "@/lib/ward";
import { resetPlan, useWardPlan } from "@/lib/ward-plan";
import { BudgetBar } from "@/components/fix311/BudgetBar";
import { CityMap } from "@/components/fix311/CityMap";
import { WorkOrderPanel } from "@/components/fix311/WorkOrderPanel";
import { ReportPanel } from "@/components/fix311/ReportPanel";
import { HonestyTag } from "@/components/fix311/HonestyTag";

export const Route = createFileRoute("/city/")({
  head: () => ({
    meta: [
      { title: "Ward console — Fix311" },
      { name: "description", content: "Every resident report, photo and dollar in your ward on one map." },
      { property: "og:title", content: "Ward console — Fix311" },
      { property: "og:description", content: "Every resident report, photo and dollar in your ward on one map." },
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

const DENSITY_KEY = [
  { label: "1–6", color: "#FCE7C4" },
  { label: "7–12", color: "#F7C77E" },
  { label: "13–20", color: "#F2A541" },
  { label: "21+", color: "#D9822B" },
];

function Console() {
  const plan = useWardPlan();
  const [selected, setSelected] = useState<string | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<string | null>(null);
  // A block and a report are never both open: picking one clears the other.
  const pickBlock = (id: string | null) => {
    setSelected(id);
    if (id) setSelectedMarker(null);
  };
  const pickMarker = (id: string) => {
    setSelectedMarker(id);
    setSelected(null);
  };
  const [filters, setFilters] = useState<string[]>(FILTERS.map((f) => f.key));
  const [view, setView] = useState<"now" | "after">("now");

  const projects = useMemo(
    () => [
      ...FUNDED_PROJECTS,
      ...plan.funded.map((f) => ({ id: f.blockId, name: BLOCKS.find((b) => b.id === f.blockId)?.name ?? f.blockId, amount: f.amount })),
    ],
    [plan.funded],
  );
  const visibleCats = new Set(FILTERS.filter((f) => filters.includes(f.key)).flatMap((f) => f.cats));
  const markers = HYDE_PARK_MARKERS.filter((m) => visibleCats.has(m.category));
  const ranked = [...BLOCKS].sort((a, b) => totalReports(b) - totalReports(a));
  const block = BLOCKS.find((b) => b.id === selected);
  const report = HYDE_PARK_MARKERS.find((m) => m.id === selectedMarker);
  const openReports = BLOCKS.reduce((s, b) => s + totalReports(b), 0);
  const fundedIds = plan.funded.map((f) => f.blockId);

  return (
    <main className="flex h-[calc(100dvh-3.5rem)] min-h-[640px] flex-col">
      {/* Top strip: one budget bar, not six cards (SPEC §7.1) */}
      <div className="flex shrink-0 items-center gap-6 border-b border-hairline bg-card px-5 py-3">
        <BudgetBar compact text total={WARD_MENU_BUDGET} projects={projects} className="min-w-0 flex-1" />
        <dl className="flex shrink-0 items-center gap-5 border-l border-hairline pl-5">
          <div>
            <dt className="text-caption text-steel">Open reports</dt>
            <dd className="text-title-2 text-ink">{openReports}</dd>
          </div>
          <div>
            <dt className="text-caption text-steel">Funded blocks</dt>
            <dd className="text-title-2 text-ink">{plan.funded.length}</dd>
          </div>
        </dl>
      </div>

      <div className="flex min-h-0 flex-1">
        <section aria-label="Ward map" className="relative min-w-0 flex-1">
          <CityMap
            className="size-full"
            markers={markers}
            selectedBlock={selected}
            onSelectBlock={pickBlock}
            selectedMarker={selectedMarker}
            onSelectMarker={pickMarker}
            fundedIds={fundedIds}
            afterPlan={view === "after"}
          />

          <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-wrap items-start justify-between gap-3">
            <ToggleGroup
              type="multiple"
              value={filters}
              onValueChange={setFilters}
              aria-label="Show report types"
              className="pointer-events-auto flex-wrap justify-start gap-1 rounded-card bg-white p-1 shadow-float"
            >
              {FILTERS.map((f) => (
                <ToggleGroupItem
                  key={f.key}
                  value={f.key}
                  aria-label={f.label}
                  className="h-8 gap-1.5 rounded-button px-2.5 text-caption font-semibold text-steel data-[state=on]:bg-sky data-[state=on]:text-ink"
                >
                  <img src={`/icons/${f.icon}.png`} alt="" className="size-5" />
                  {f.label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
            <ToggleGroup
              type="single"
              value={view}
              onValueChange={(v) => v && setView(v as "now" | "after")}
              aria-label="Map view"
              className="pointer-events-auto gap-1 rounded-card bg-white p-1 shadow-float"
            >
              <ToggleGroupItem value="now" className="h-8 rounded-button px-3 text-caption font-semibold data-[state=on]:bg-ink data-[state=on]:text-white">
                Now
              </ToggleGroupItem>
              <ToggleGroupItem value="after" className="h-8 rounded-button px-3 text-caption font-semibold data-[state=on]:bg-ink data-[state=on]:text-white">
                After plan
              </ToggleGroupItem>
            </ToggleGroup>
          </div>

          <div className="pointer-events-none absolute right-4 bottom-4 rounded-card bg-white px-3 py-2.5 shadow-float">
            <p className="flex items-center justify-between gap-3 text-caption font-semibold text-ink">
              Reports per block <HonestyTag kind="simulated" />
            </p>
            <ul className="mt-1.5 flex gap-0.5">
              {DENSITY_KEY.map((d) => (
                <li key={d.label} className="w-12">
                  <span className="block h-2 rounded-[2px]" style={{ background: d.color }} aria-hidden="true" />
                  <span className="mt-1 block text-[11px] text-steel">{d.label}</span>
                </li>
              ))}
              {view === "after" ? (
                <li className="ml-2 w-14">
                  <span className="block h-2 rounded-[2px] bg-flag-blue" aria-hidden="true" />
                  <span className="mt-1 block text-[11px] text-steel">Funded</span>
                </li>
              ) : null}
            </ul>
          </div>
        </section>

        <aside aria-label={block ? "Block" : report ? "Report" : "Blocks"} className="w-[420px] shrink-0 overflow-y-auto border-l border-hairline bg-card">
          {block ? (
            <WorkOrderPanel key={block.id} block={block} plan={plan} onClose={() => setSelected(null)} />
          ) : report ? (
            <ReportPanel key={report.id} marker={report} plan={plan} onClose={() => setSelectedMarker(null)} />
          ) : (
            <div className="px-5 py-4">
              <h2 className="text-title-1 text-ink">Blocks that need you</h2>
              <p className="mt-0.5 text-body text-steel">Most reports first. Pick one to draft its work order.</p>
              <ol className="mt-4 divide-y divide-hairline">
                {ranked.map((b) => {
                  const t = totalReports(b);
                  const f = plan.funded.find((x) => x.blockId === b.id);
                  return (
                    <li key={b.id}>
                      <button type="button" onClick={() => pickBlock(b.id)} className="flex w-full items-center gap-3 py-3 text-left">
                        <span
                          aria-hidden="true"
                          className="size-4 shrink-0 rounded-[4px]"
                          style={{ background: DENSITY_KEY[t > 20 ? 3 : t > 12 ? 2 : t > 6 ? 1 : 0]!.color }}
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-body-strong text-ink">{b.name}</span>
                          <span className="block text-caption text-steel">
                            {t} reports, {b.avgDaysWaiting} days avg wait
                          </span>
                        </span>
                        {f ? (
                          <span className="shrink-0 rounded-chip bg-sky px-2 py-1 text-caption font-semibold text-lake">Funded {money(f.amount)}</span>
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ol>
              <Button variant="ghost" size="sm" className="mt-4 text-steel" onClick={() => resetPlan()}>
                Reset demo plan
              </Button>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
