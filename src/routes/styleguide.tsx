import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  FUNDED_PROJECTS,
  HYDE_PARK_MARKERS,
  NEIGHBORS,
  NEXT_PROJECT,
  POTHOLE_FIELDS,
  WARD_MENU_BUDGET,
  YOU,
} from "@/lib/demo-content";
import { AiChip } from "@/components/fix311/AiChip";
import { AiFieldReveal } from "@/components/fix311/AiFieldReveal";
import { StatusTracker } from "@/components/fix311/StatusTracker";
import { MapMarker, STATUS_LABEL } from "@/components/fix311/MapMarker";
import { ReportMap } from "@/components/fix311/ReportMap";
import { ReportSheet } from "@/components/fix311/ReportSheet";
import { BeforeAfter } from "@/components/fix311/BeforeAfter";
import { BudgetBar } from "@/components/fix311/BudgetBar";
import { StatFigure } from "@/components/fix311/StatFigure";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { NeighborStack } from "@/components/fix311/NeighborStack";
import { ActivityTimeline } from "@/components/fix311/ActivityTimeline";
import { CityReply } from "@/components/fix311/CityReply";
import { FixedTogether } from "@/components/fix311/FixedTogether";
import { ImpactFlow } from "@/components/fix311/ImpactFlow";
import { DemoPhoto } from "@/components/fix311/DemoPhoto";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";

export const Route = createFileRoute("/styleguide")({
  head: () => ({
    meta: [
      { title: "Styleguide — Fix311" },
      { name: "description", content: "Fix311 tokens and core components." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Styleguide,
});

function Section({ id, title, note, children }: { id: string; title: string; note: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="border-t border-hairline py-10 first:border-t-0">
      <h2 id={`${id}-h`} className="text-title-1 text-ink">
        {title}
      </h2>
      <p className="mt-1 max-w-[60ch] text-body text-steel">{note}</p>
      <div className="mt-6">{children}</div>
    </section>
  );
}

/** A themed surface. Resident frames are phone-width; city frames take the room they get. */
function Frame({ theme, children, className }: { theme: "resident" | "city"; children: React.ReactNode; className?: string }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-caption font-semibold text-steel">{theme === "resident" ? "Resident app" : "City console"}</p>
      <div
        className={cn(
          theme === "resident" ? "theme-resident w-full max-w-[390px] rounded-sheet p-4" : "theme-city w-full rounded-card p-4",
          "ring-1 ring-hairline ring-inset",
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

const SWATCHES = [
  ["lake", "#0E6E9E", "bg-lake", "Buttons, links"],
  ["flag-blue", "#41B6E6", "bg-flag-blue", "The City"],
  ["marigold", "#F2A541", "bg-marigold", "Neighbors"],
  ["fixed-green", "#2FA36B", "bg-fixed-green", "Fixed together"],
  ["flag-red", "#E4002B", "bg-flag-red", "A problem"],
  ["ink", "#14213D", "bg-ink", "Text, city header"],
  ["steel", "#5B6B82", "bg-steel", "Secondary text"],
  ["sky", "#E6F5FC", "bg-sky", "AI-filled rows"],
] as const;

function useReplay(delay = 900) {
  const [run, setRun] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const t = setTimeout(() => setReady(true), delay);
    return () => clearTimeout(t);
  }, [run, delay]);
  return { ready, run, replay: () => setRun((r) => r + 1) };
}

function Styleguide() {
  const ai = useReplay();
  const [trackerStep, setTrackerStep] = useState<0 | 1 | 2 | 3>(1);
  const [selected, setSelected] = useState<string | null>("m1");
  const [funded, setFunded] = useState(false);
  const [joined, setJoined] = useState(false);
  const [flowKey, setFlowKey] = useState(0);
  const sel = HYDE_PARK_MARKERS.find((m) => m.id === selected);

  return (
    <div className="theme-resident min-h-dvh">
      <div className="mx-auto max-w-[1200px] px-4 pb-24 sm:px-8">
        <header className="flex flex-wrap items-end justify-between gap-4 pt-10 pb-6">
          <div>
            <p className="flex items-center gap-1.5 text-title-2 text-ink">
              <ChicagoStar className="size-5 text-flag-red" />
              Fix311
            </p>
            <h1 className="mt-3 text-display text-ink">Design system</h1>
            <p className="mt-2 max-w-[52ch] text-body text-steel">
              Blue is the City, marigold is neighbors, green is fixed together, red is a problem. Rules in docs/DESIGN.md.
            </p>
          </div>
        </header>

        <Section id="color" title="Color and type" note="Public Sans only. Tabular numbers everywhere.">
          <div className="grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-4">
            {SWATCHES.map(([name, hex, bg, use]) => (
              <div key={name} className="flex items-center gap-3">
                <span className={cn("size-11 shrink-0 rounded-tile ring-1 ring-ink/10 ring-inset", bg)} aria-hidden="true" />
                <span className="min-w-0">
                  <span className="block text-body-strong text-ink">{use}</span>
                  <span className="block text-caption text-steel">
                    {name} {hex}
                  </span>
                </span>
              </div>
            ))}
          </div>
          <div className="mt-8 grid gap-6 lg:grid-cols-2">
            <Frame theme="resident" className="space-y-2">
              <p className="text-display text-ink">Sent.</p>
              <p className="text-title-1 text-ink">What's wrong?</p>
              <p className="text-title-2 text-ink">Here's what we'll send</p>
              <p className="text-body text-ink">We'll ask neighbors to confirm when the City marks it done.</p>
              <p className="text-caption text-steel">Estimated from the curb height</p>
              <p className="mt-2 text-data-xl text-ink">8 neighbors</p>
            </Frame>
            <Frame theme="city" className="space-y-2">
              <p className="text-title-1 text-ink">E 57th St, 1100 block</p>
              <p className="text-title-2 text-ink">Work order draft</p>
              <p className="text-body text-ink">Drafted from 6 resident photos and 19 City reports.</p>
              <p className="text-caption text-steel">Avg 23 days waiting</p>
              <p className="mt-2 text-data-xl text-ink">$104K–$121K</p>
              <p className="text-data text-ink">1,284 sq yd × $42 = $53,928</p>
            </Frame>
          </div>
        </Section>

        <Section id="ai" title="AI fills the 311 request" note="Fields resolve one at a time. Tap any field to change it.">
          <div className="grid gap-6 lg:grid-cols-[390px_1fr]">
            <div className="theme-resident w-full max-w-[390px] overflow-hidden rounded-sheet ring-1 ring-hairline ring-inset">
              <DemoPhoto photo="potholeBefore" className="h-40 w-full" />
              <div className="relative -mt-6 rounded-t-sheet bg-card px-4 pt-3 pb-4">
                <span aria-hidden="true" className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-hairline" />
                <div className="flex items-center justify-between">
                  <h3 className="text-title-2 text-ink">Here's what we'll send</h3>
                  <Button variant="ghost" size="sm" onClick={ai.replay} aria-label="Replay the AI fill">
                    <RotateCcw /> Replay
                  </Button>
                </div>
                <AiFieldReveal key={ai.run} fields={POTHOLE_FIELDS} ready={ai.ready} className="mt-3" />
                <Button size="lg" className="mt-4">
                  Send to 311
                </Button>
              </div>
            </div>
            <div className="flex flex-col gap-6">
              <Frame theme="resident">
                <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-3">
                  <dt><AiChip /></dt>
                  <dd className="text-body text-ink">The AI filled this in. Tap to change it.</dd>
                  <dt><AiChip edited /></dt>
                  <dd className="text-body text-ink">You changed it. The tint goes away.</dd>
                </dl>
              </Frame>
              <Frame theme="city">
                <div className="flex items-center gap-3">
                  <AiChip />
                  <span className="text-body text-ink">Drafted from 6 resident photos and 19 City reports</span>
                </div>
              </Frame>
            </div>
          </div>
        </Section>

        <Section id="status" title="Status tracker" note="Reported, crew assigned, City says done, neighbors confirm.">
          <div className="grid gap-6 lg:grid-cols-2">
            <Frame theme="resident">
              <StatusTracker step={trackerStep} dates={["Nov 3", "Nov 11", "Nov 16", "Nov 17"]} />
              <div className="mt-5 flex gap-2">
                <Button size="sm" variant="secondary" onClick={() => setTrackerStep((s) => (s < 3 ? ((s + 1) as 0 | 1 | 2 | 3) : 0))}>
                  Advance status
                </Button>
              </div>
            </Frame>
            <Frame theme="city">
              <StatusTracker step={2} disputed dates={["Oct 20", "Oct 28", "Nov 2", "Nov 9"]} />
              <p className="mt-4 text-caption text-steel">Disputed: the City marked it done, 3 neighbors sent "still broken" photos.</p>
            </Frame>
          </div>
        </Section>

        <Section id="map" title="Map" note="CARTO Voyager, centered on Hyde Park. Select a marker to fly to it.">
          <div className="grid gap-6 lg:grid-cols-[1fr_300px]">
            <ReportMap
              className="h-[440px] rounded-card ring-1 ring-hairline"
              markers={HYDE_PARK_MARKERS}
              selectedId={selected}
              onSelect={setSelected}
            />
            <div className="flex flex-col gap-4">
              {sel ? (
                <div className="rounded-card bg-card p-4 ring-1 ring-hairline ring-inset">
                  <p className="text-title-2 text-ink">{sel.title}</p>
                  <p className="text-caption text-steel">{sel.address}</p>
                  <NeighborStack people={NEIGHBORS.slice(0, Math.min(sel.neighbors, 4))} total={sel.neighbors} size={26} className="mt-3" />
                </div>
              ) : null}
              <ul className="grid grid-cols-2 gap-x-3 gap-y-5 rounded-card bg-card p-4 pb-5 ring-1 ring-hairline ring-inset">
                {(["reported", "crew_assigned", "city_complete", "verified_fixed", "disputed"] as const).map((s) => (
                  <li key={s} className="flex items-center gap-3">
                    <MapMarker category="pothole" status={s} age="23d" label={STATUS_LABEL[s]} />
                    <span className="text-caption font-semibold text-ink">{STATUS_LABEL[s]}</span>
                  </li>
                ))}
                <li className="flex items-center gap-3">
                  <MapMarker category="ice" status="reported" age="2h left" hazard label="Ice hazard" />
                  <span className="text-caption font-semibold text-ink">Hazard</span>
                </li>
              </ul>
            </div>
          </div>
        </Section>

        <Section id="sheet" title="Report sheet" note="Bottom sheet for the duplicate case. The button says what happens.">
          <Frame theme="resident">
            <ReportSheet trigger={<Button size="lg">Open the report sheet</Button>} />
          </Frame>
        </Section>

        <Section id="neighbors" title="Neighbors" note="Wherever a report appears, the people on it appear too.">
          <div className="grid gap-6 lg:grid-cols-2">
            <Frame theme="resident">
              <div className="rounded-card bg-marigold-tint p-3.5">
                <NeighborStack people={joined ? [...NEIGHBORS.slice(0, 4), YOU] : NEIGHBORS.slice(0, 5)} total={joined ? 9 : 8} />
              </div>
              <Button size="lg" className="mt-4" onClick={() => setJoined((j) => !j)}>
                {joined ? "Undo my +1" : "Add my +1"}
              </Button>
            </Frame>
            <Frame theme="city">
              <NeighborStack people={NEIGHBORS.slice(0, 5)} total={8} size={28} />
              <CityReply className="mt-4" time="Wed, Nov 11" message="Thanks, everyone. CDOT has this on the patch list for Nov 16." />
            </Frame>
          </div>
        </Section>

        <Section id="timeline" title="Activity timeline" note="The same story in both apps. Residents verify; staff reply.">
          <div className="grid gap-6 lg:grid-cols-2">
            <Frame theme="resident">
              <ActivityTimeline audience="resident" />
            </Frame>
            <Frame theme="city">
              <ActivityTimeline audience="city" />
            </Frame>
          </div>
        </Section>

        <Section id="photos" title="Before and after" note="Drag to compare. Fixed together closes the story with names.">
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="grid gap-4 sm:grid-cols-2">
              <BeforeAfter />
              <BeforeAfter disputed after="neighbor2" />
            </div>
            <FixedTogether className="max-w-[390px] self-start" />
          </div>
        </Section>

        <Section id="budget" title="Budget and savings" note="Money moves when you fund work. Every figure carries its source.">
          <Frame theme="city">
            <BudgetBar total={WARD_MENU_BUDGET} projects={funded ? [...FUNDED_PROJECTS, NEXT_PROJECT] : FUNDED_PROJECTS} />
            <div className="mt-4 flex gap-2">
              <Button onClick={() => setFunded(true)} disabled={funded}>
                {funded ? "Funded" : "Fund $112K"}
              </Button>
              {funded ? (
                <Button variant="ghost" onClick={() => setFunded(false)}>
                  Undo
                </Button>
              ) : null}
            </div>
            <div className="mt-8 grid gap-8 border-t border-hairline pt-6 md:grid-cols-3">
              <StatFigure label="Crew trips saved" value={11} before={14} after={3} unit="trips" tag="assumption" />
              <StatFigure label="Reports staff triage" value={100} before={312} after={100} unit="a month" tag="simulated" />
              <StatFigure label="Staff hours saved" value={53} suffix=" h" before={78} after={25} unit="h a month" tag="assumption" />
            </div>
          </Frame>
        </Section>

        <Section id="impact" title="Impact flow" note="The one landing-page animation. It never blocks the two doors.">
          <div className="max-w-[560px]">
            <ImpactFlow key={flowKey} />
            <Button variant="ghost" size="sm" className="mt-4" onClick={() => setFlowKey((k) => k + 1)}>
              <RotateCcw /> Replay
            </Button>
          </div>
        </Section>

        <Section id="tags" title="Honesty tags" note="On every simulated or assumed number, record, or image.">
          <div className="grid gap-6 lg:grid-cols-2">
            <Frame theme="resident">
              <div className="flex flex-wrap gap-2">
                <HonestyTag kind="simulated" />
                <HonestyTag kind="assumption" />
                <HonestyTag kind="city-data" />
              </div>
            </Frame>
            <Frame theme="city">
              <div className="flex flex-wrap gap-2">
                <HonestyTag kind="simulated" />
                <HonestyTag kind="assumption" />
                <HonestyTag kind="city-data" />
              </div>
            </Frame>
          </div>
        </Section>
      </div>
    </div>
  );
}
