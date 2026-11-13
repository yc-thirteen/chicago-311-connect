import type { ExpansionCity, Point, Source } from "@/content/about";
import { ExpansionMapSlot } from "./ExpansionMapSlot";
import { PhaseLegend } from "./ExpansionMapParts";
import { PointItem, Section, SourceLink } from "./primitives";

/**
 * Next steps: three moves, then the expansion map. The map follows the Market plan exactly:
 * Chicago (Year 1), Illinois mid-size cities (Years 2–3), large cities in other states
 * (Years 4–5), New York and Los Angeles (Years 6–7).
 */
export function NextSteps({
  steps,
  cities,
  populationSource,
}: {
  steps: Point[];
  cities: ExpansionCity[];
  populationSource: Source;
}) {
  return (
    <Section id="next" title="Next steps" dek="Prove it in Chicago, then grow city by city.">
      <ul className="grid gap-8 md:grid-cols-3 md:gap-10">
        {steps.map((s) => (
          <li key={s.title}>
            <PointItem point={s} tone="city" />
          </li>
        ))}
      </ul>

      <div className="mt-12">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <PhaseLegend className="hidden md:flex" />
          <p className="flex flex-wrap items-baseline gap-x-2 text-caption text-steel">
            <span>Populations:</span>
            <SourceLink source={populationSource} />
          </p>
        </div>
        <ExpansionMapSlot cities={cities} />
      </div>
    </Section>
  );
}
