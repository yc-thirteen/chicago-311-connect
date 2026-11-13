import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { WARD } from "@/lib/config";
import { FUNDED_PROJECTS, HYDE_PARK_MARKERS, WARD_MENU_BUDGET } from "@/lib/demo-content";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";
import { DemoPhoto } from "@/components/fix311/DemoPhoto";
import { ImpactFlow } from "@/components/fix311/ImpactFlow";
import { ReportMap } from "@/components/fix311/ReportMap";
import { BudgetBar } from "@/components/fix311/BudgetBar";
import { HonestyTag } from "@/components/fix311/HonestyTag";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Fix311 — Fix your street with your neighbors" },
      { name: "description", content: "Report a problem with one photo. Neighbors back it up. Your ward office sees it all on one map." },
      { property: "og:title", content: "Fix311 — Fix your street with your neighbors" },
      { property: "og:description", content: "Report a problem with one photo. Neighbors back it up. Your ward office sees it all on one map." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});

const SEEN_KEY = "fix311.impactFlowSeen";

/** ImpactFlow plays once per session (DESIGN §5 #1). Later visits render its final state. */
function useFirstVisit() {
  const [play, setPlay] = useState(true);
  useEffect(() => {
    if (sessionStorage.getItem(SEEN_KEY)) setPlay(false);
    else sessionStorage.setItem(SEEN_KEY, "1");
  }, []);
  return play;
}

function CityChip() {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="inline-flex h-8 items-center rounded-chip bg-white px-3 text-caption font-semibold text-ink ring-1 ring-hairline ring-inset">
        Chicago
      </span>
      <span className="inline-flex h-6 items-center rounded-chip bg-sky px-2 text-[11px] font-semibold text-lake">Pilot</span>
    </span>
  );
}

function Landing() {
  const play = useFirstVisit();

  return (
    <main className="theme-resident min-h-dvh lg:grid lg:h-dvh lg:grid-cols-2 lg:overflow-hidden">
      {/* Resident door */}
      <section aria-labelledby="resident-h" className="flex flex-col lg:min-h-0">
        <div className="flex h-14 shrink-0 items-center justify-between px-4 lg:px-10">
          <span className="flex items-center gap-1.5 text-title-2 text-ink">
            <ChicagoStar className="size-5 text-flag-red" />
            Fix311
          </span>
          <CityChip />
        </div>

        <div className="relative px-4 lg:min-h-0 lg:flex-1 lg:px-10">
          <DemoPhoto photo="landingResident" className="h-[27dvh] min-h-[180px] w-full rounded-card object-[50%_62%] lg:h-full" />
          <HonestyTag kind="simulated" className="absolute top-3 right-7 lg:right-13" />
        </div>

        <div className="px-4 pt-5 pb-5 lg:px-10 lg:pt-8 lg:pb-10">
          <h1 id="resident-h" className="max-w-[18ch] text-title-1 text-balance text-ink lg:text-display">
            Fix your street with your neighbors.
          </h1>
          <ImpactFlow play={play} className="mt-5 max-w-[460px]" />
          <Button asChild size="lg" className="mt-6 lg:w-auto lg:min-w-72">
            <Link to="/resident">I live in Chicago</Link>
          </Button>
        </div>
      </section>

      {/* City door: light canvas, ink header strip, a live preview of the ward map */}
      <section aria-labelledby="city-h" className="theme-city flex flex-col px-4 pb-6 lg:min-h-0 lg:px-0 lg:pb-0">
        <div className="overflow-hidden rounded-card ring-1 ring-hairline ring-inset lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:rounded-none lg:ring-0">
          <div className="on-ink flex h-11 shrink-0 items-center gap-2 bg-ink px-4 text-white lg:h-14 lg:px-10">
            <ChicagoStar className="size-4 text-flag-red" />
            <span className="text-body-strong">Ward {WARD} office</span>
          </div>
          <div className="relative hidden lg:block lg:min-h-0 lg:flex-1" inert aria-hidden="true">
            <ReportMap className="size-full" markers={HYDE_PARK_MARKERS} interactive={false} padding={{ bottom: 190 }} />
            <div className="absolute right-10 bottom-8 left-10 z-10 rounded-card bg-white p-4 shadow-float">
              <BudgetBar total={WARD_MENU_BUDGET} projects={FUNDED_PROJECTS} />
            </div>
          </div>
          <div className="bg-card px-4 py-4 lg:px-10 lg:py-8">
            <h2 id="city-h" className="text-title-2 text-ink lg:text-title-1">
              Every report, photo and dollar on one map.
            </h2>
            <Button asChild variant="ink" className="mt-3 lg:mt-5">
              <Link to="/city">I work for a ward office</Link>
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
