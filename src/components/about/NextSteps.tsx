import type { ExpansionCity, RoadmapStage } from "@/content/about";
import { cn } from "@/lib/utils";
import { ExpansionMapSlot } from "./ExpansionMapSlot";
import { Section, SourceLink } from "./primitives";

/** Chicago first, then cities that publish 311 data. Roadmap is a real sequence: Now → Later. */
export function NextSteps({
  roadmap,
  cities,
}: {
  roadmap: RoadmapStage[];
  cities: ExpansionCity[];
}) {
  return (
    <Section
      id="next"
      title="Next steps"
      dek="Pilot in Hyde Park, Chicago, then cities with open 311 data."
    >
      <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-14">
        <ExpansionMapSlot cities={cities} />

        {roadmap.length ? (
          <ol className="relative">
            {roadmap.map((s, i) => {
              const now = s.when === "Now";
              const last = i === roadmap.length - 1;
              return (
                <li
                  key={s.when + s.title}
                  className="relative grid grid-cols-[20px_minmax(0,1fr)] gap-x-4 pb-7 last:pb-0"
                >
                  {last ? null : (
                    <span
                      aria-hidden="true"
                      className="absolute top-5 bottom-0 left-[9px] w-0.5 bg-hairline"
                    />
                  )}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative mt-0.5 size-5 rounded-full border-[3px]",
                      now ? "border-lake bg-lake" : "border-lake bg-white",
                    )}
                  />
                  <div className="min-w-0">
                    <p
                      className={cn("text-caption font-semibold", now ? "text-lake" : "text-steel")}
                    >
                      {s.when}
                    </p>
                    <p className="text-body-strong text-ink">{s.title}</p>
                    <p className="mt-0.5 text-body text-steel line-clamp-2">{s.detail}</p>
                    {s.sources?.length ? (
                      <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-2">
                        {s.sources.map((src) => (
                          <SourceLink key={src.url} source={src} />
                        ))}
                      </p>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="text-body text-steel">The roadmap is on its way.</p>
        )}
      </div>
    </Section>
  );
}
