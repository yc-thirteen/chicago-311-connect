import type { Assumption, FinanceFigure } from "@/content/about";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { Section, SourceLink } from "./primitives";

/**
 * The only section of the About page with dollar figures (it is the public pitch; resident
 * screens never show dollars). Every number is an assumption and says so, with its formula and
 * its source beside it.
 */
export function Finance({
  figures,
  assumptions,
  businessModel,
}: {
  figures: FinanceFigure[];
  assumptions: Assumption[];
  businessModel: string;
}) {
  return (
    <Section
      id="finance"
      title="What it saves"
      dek="Every figure is an estimate built from the assumptions below."
    >
      {figures.length ? (
        <ul className="grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {figures.map((f) => (
            <li key={f.label} className="min-w-0 border-t-2 border-ink pt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-body-strong text-ink">{f.label}</p>
                <HonestyTag kind="assumption" />
              </div>
              <p className="mt-2 text-data-xl text-ink">{f.value}</p>
              <p className="mt-2 text-caption text-steel line-clamp-2">{f.formula}</p>
              <p className="mt-1.5">
                <SourceLink source={f.source} />
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-body text-steel">Savings estimates are on their way.</p>
      )}

      <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-14">
        {assumptions.length ? (
          <div className="min-w-0">
            <h3 className="text-title-2 text-ink">Assumptions</h3>
            <table className="mt-4 w-full border-collapse text-left">
              <caption className="sr-only">
                Assumptions behind the savings figures, with sources
              </caption>
              <thead>
                <tr className="border-b border-ink/80 text-caption text-steel">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    Input
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">
                    Value
                  </th>
                  <th scope="col" className="hidden py-2 font-semibold sm:table-cell">
                    Source
                  </th>
                </tr>
              </thead>
              <tbody>
                {assumptions.map((a) => (
                  <tr key={a.input} className="border-b border-hairline align-top">
                    <th scope="row" className="py-3 pr-3 text-left font-normal">
                      <span className="block text-body text-ink">{a.input}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-2 sm:hidden">
                        <HonestyTag kind="assumption" />
                        <SourceLink source={a.source} />
                      </span>
                    </th>
                    <td className="w-[38%] py-3 pr-3 text-right text-data text-pretty text-ink sm:w-[30%]">
                      {a.value}
                    </td>
                    <td className="hidden py-3 sm:table-cell">
                      <span className="flex flex-wrap items-center gap-2">
                        <HonestyTag kind="assumption" />
                        <SourceLink source={a.source} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {businessModel ? (
          <div className="self-start rounded-card bg-sky p-5 sm:p-6">
            <h3 className="text-title-2 text-ink">Business model</h3>
            <p className="mt-2 text-body text-ink text-pretty">{businessModel}</p>
          </div>
        ) : null}
      </div>
    </Section>
  );
}
