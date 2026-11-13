import { ChicagoStar } from "@/components/fix311/ChicagoStar";
import type { Point, Source } from "@/content/about";
import { PointItem, Section, SourceLink } from "./primitives";

/**
 * Business: why governments pay (three points), why investors invest (proof that cities already
 * pay for 311 software, then what makes Fix311 different). Dollar figures here are public
 * market facts with sources, not resident data.
 */
export function Business({
  governments,
  investors,
  audit,
}: {
  governments: Point[];
  investors: { dek: string; points: { title: string; body: string; sources: Source[] }[]; aiNative: string[] };
  audit: Source;
}) {
  return (
    <Section id="business" title="Business" dek="Why governments pay. Why investors invest.">
      <h3 className="text-title-2 text-ink">Why governments pay</h3>
      <ul className="mt-6 grid gap-8 md:grid-cols-3 md:gap-10">
        {governments.map((p) => (
          <li key={p.title}>
            <PointItem point={p} tone="city" headingLevel={4} />
          </li>
        ))}
      </ul>
      <p className="mt-6 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-caption text-steel">
        <span>Chicago's Inspector General found a lack of clarity and transparency in the 311 request process.</span>
        <SourceLink source={audit} />
      </p>

      <h3 className="mt-16 text-title-2 text-ink">Why investors invest</h3>
      <p className="mt-1 text-body text-steel">{investors.dek}</p>
      <ol className="mt-6 grid gap-x-10 gap-y-10 lg:grid-cols-3">
        {investors.points.map((pt, i) => (
          <li key={pt.title} className="border-t-2 border-ink pt-5">
            <p className="text-[40px] leading-none font-extrabold tracking-[-0.03em] text-ink" aria-hidden="true">
              {i + 1}
            </p>
            <h4 className="mt-3 text-title-2 text-ink">{pt.title}</h4>
            <p className="mt-2 text-body text-steel">{pt.body}</p>
            {pt.sources.length ? (
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1">
                {pt.sources.map((src) => (
                  <SourceLink key={src.url} source={src} />
                ))}
              </p>
            ) : null}
          </li>
        ))}
      </ol>

      <div className="mt-12 flex flex-col gap-4 rounded-card bg-ink p-5 text-white sm:flex-row sm:items-center sm:gap-8 sm:p-6">
        <p className="flex shrink-0 items-center gap-2 text-title-2">
          <ChicagoStar className="size-5 text-flag-red" />
          Fix311 is AI-native
        </p>
        <ul className="flex flex-wrap gap-2">
          {investors.aiNative.map((x) => (
            <li
              key={x}
              className="inline-flex h-8 items-center rounded-chip bg-white/10 px-3 text-body-strong text-white ring-1 ring-white/20 ring-inset"
            >
              {x}
            </li>
          ))}
        </ul>
      </div>
    </Section>
  );
}
