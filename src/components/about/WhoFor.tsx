import type { Point } from "@/content/about";
import { PointItem, Section } from "./primitives";

type Side = { title: string; price: string; points: Point[] };

/**
 * "Who it's for": two columns, residents (free, marigold = neighbors) and City government
 * (blue = the City). Each column closes with the one sentence that explains its business rule:
 * why residents never pay, and why the City buys software only.
 */
export function WhoFor({
  residents,
  government,
}: {
  residents: Side & { whyFree: string };
  government: Side & { softwareOnly: string };
}) {
  return (
    <Section
      id="who"
      title="Who it's for"
      dek="Residents use it free. The City pays, and saves."
    >
      <div className="grid gap-x-12 gap-y-14 lg:grid-cols-2">
        <Column side={residents} tone="community" closing={residents.whyFree} />
        <Column side={government} tone="city" closing={government.softwareOnly} />
      </div>
    </Section>
  );
}

function Column({
  side,
  tone,
  closing,
}: {
  side: Side;
  tone: "community" | "city";
  closing: string;
}) {
  return (
    <div className="flex min-w-0 flex-col">
      <h3 className="flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b-2 border-ink pb-3">
        <span className="text-title-2 text-ink">{side.title}</span>
        <span className={tone === "community" ? "text-body-strong text-marigold-ink" : "text-body-strong text-lake"}>
          {side.price}
        </span>
      </h3>
      <ul className="mt-6 flex flex-col gap-7">
        {side.points.map((p) => (
          <li key={p.title}>
            <PointItem point={p} tone={tone} headingLevel={4} />
          </li>
        ))}
      </ul>
      <p
        className={
          tone === "community"
            ? "mt-8 rounded-card bg-marigold-tint p-4 text-body text-ink text-pretty sm:p-5"
            : "mt-8 rounded-card bg-sky p-4 text-body text-ink text-pretty sm:p-5"
        }
      >
        {closing}
      </p>
    </div>
  );
}
