import { AI_JOBS } from "@/lib/ai/jobs";
import type { Point } from "@/content/about";
import { PointItem, Section } from "./primitives";
import { Screenshot } from "./Screenshot";

/**
 * "How it works · Why AI": what each side does, and the one line on why AI is the right tool
 * for it. Residents get the real report screen beside their two points; the City side is three
 * points. Two platforms, two columns, divided by a hairline on wide screens.
 */
export function HowItWorks({
  residents,
  government,
  residentShot,
}: {
  residents: Point[];
  government: Point[];
  residentShot: { screenshot: string; alt: string };
}) {
  return (
    <Section
      id="how"
      title="How it works · Why AI"
      dek="Residents send a photo or a sentence. AI does the paperwork. The City decides with the cost in hand."
    >
      <div className="grid gap-12 xl:grid-cols-[minmax(0,13fr)_minmax(0,11fr)] xl:gap-0">
        <div className="min-w-0 xl:pr-12">
          <h3 className="text-title-2 text-ink">For residents</h3>
          {/* Flex, not a fixed grid column: if the shot fails to load it renders nothing and the
              points take the full width. */}
          <div className="mt-6 flex items-start gap-8">
            <Screenshot
              src={residentShot.screenshot}
              alt={residentShot.alt}
              aspect="phone"
              className="hidden w-[160px] shrink-0 sm:block"
            />
            <ul className="flex min-w-0 flex-1 flex-col gap-8">
              {residents.map((p) => (
                <li key={p.title}>
                  <PointItem point={p} tone="community" headingLevel={4} />
                </li>
              ))}
            </ul>
          </div>
        </div>
        <div className="min-w-0 xl:border-l xl:border-hairline xl:pl-12">
          <h3 className="text-title-2 text-ink">For City government</h3>
          <ul className="mt-6 flex flex-col gap-8">
            {government.map((p) => (
              <li key={p.title}>
                <PointItem point={p} tone="city" headingLevel={4} />
              </li>
            ))}
          </ul>
        </div>
      </div>
      <div className="mt-12 overflow-x-auto">
        <table className="w-full text-left text-caption">
          <caption className="mb-3 text-left text-title-2 text-ink">AI models</caption>
          <thead><tr className="border-b border-hairline"><th className="py-3 pr-4">Job</th><th className="py-3">Model</th></tr></thead>
          <tbody>{AI_JOBS.map(job => <tr key={job.id} className="border-b border-hairline"><td className="py-3 pr-4">{job.label}</td><td className="py-3 text-steel">{job.modelLabel}</td></tr>)}</tbody>
        </table>
      </div>
    </Section>
  );
}
