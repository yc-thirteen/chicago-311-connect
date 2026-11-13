import { ChevronDown, CircleCheck, CircleDot, CircleHelp, CircleX, Contrast } from "lucide-react";
import type { Cell, CompetitorProfile, CompetitorRow, Point, Source } from "@/content/about";
import { cn } from "@/lib/utils";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";
import { PointItem, Section, SourceLink } from "./primitives";

type Key = "chi311" | "seeclickfix" | "civicplus" | "fix311";

const COLUMNS: { key: Key; label: string; sub: string }[] = [
  { key: "chi311", label: "CHI311", sub: "Chicago today" },
  { key: "seeclickfix", label: "SeeClickFix", sub: "CivicPlus" },
  { key: "civicplus", label: "CivicPlus", sub: "Full suite" },
  { key: "fix311", label: "Fix311", sub: "This project" },
];

/** Icon + word, never color alone. Red is kept for problems, so "No" is a quiet steel. */
const CELL: Record<Cell, { Icon: typeof CircleCheck; cls: string }> = {
  Yes: { Icon: CircleCheck, cls: "text-lake" },
  Partial: { Icon: Contrast, cls: "text-ink" },
  "In use": { Icon: CircleDot, cls: "text-ink" },
  No: { Icon: CircleX, cls: "text-steel" },
  "Not listed": { Icon: CircleHelp, cls: "text-steel" },
};

function Mark({ value }: { value: Cell }) {
  const { Icon, cls } = CELL[value];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap",
        value === "Yes" ? "font-semibold" : "font-normal",
      )}
    >
      <Icon className={cn("size-[18px] shrink-0", cls)} strokeWidth={2.25} aria-hidden="true" />
      <span className="text-ink">{value}</span>
    </span>
  );
}

export function Competitors({
  title,
  asOf,
  footnote,
  profiles,
  rows,
  wins,
}: {
  title: string;
  asOf: string;
  footnote: string;
  profiles: CompetitorProfile[];
  rows: CompetitorRow[];
  wins: Point[];
}) {
  // Every source once, in first-use order.
  const sources = [...profiles.flatMap((p) => p.sources), ...rows.flatMap((r) => r.sources ?? [])].filter(
    (s, i, all) => all.findIndex((x) => x.url === s.url) === i,
  ) as Source[];

  return (
    <Section id="competitors" title="How it compares" dek={title} aside={`As of ${asOf}`}>
      {profiles.length ? (
        <ul className="grid gap-x-10 gap-y-8 md:grid-cols-3">
          {profiles.map((p) => (
            <li key={p.name} className="min-w-0 border-t-2 border-ink pt-4">
              <p className="text-title-2 text-ink">{p.name}</p>
              <p className="text-caption text-steel">{p.maker}</p>
              <p className="mt-2 text-body text-ink text-pretty">{p.body}</p>
            </li>
          ))}
        </ul>
      ) : null}

      {rows.length ? (
        <>
          {/* Phones: one block per feature, all four answers visible at once (Fix311 last, tinted). */}
          <ul className="mt-12 divide-y divide-hairline border-y border-hairline sm:hidden">
            {rows.map((r) => (
              <li key={r.feature} className="py-4">
                <p className="text-body-strong text-ink">{r.feature}</p>
                {r.note ? <p className="mt-0.5 text-caption text-steel">{r.note}</p> : null}
                <dl className="mt-3 grid grid-cols-2 gap-2">
                  {COLUMNS.map((c) => (
                    <div
                      key={c.key}
                      className={cn("rounded-tile px-2.5 py-2", c.key === "fix311" ? "bg-sky" : "bg-white ring-1 ring-hairline")}
                    >
                      <dt className="flex items-center gap-1 text-caption font-semibold text-steel">
                        {c.key === "fix311" ? <ChicagoStar className="size-3 text-flag-red" /> : null}
                        {c.label}
                      </dt>
                      <dd className="mt-0.5 text-body">
                        <Mark value={r[c.key]} />
                        {c.key === "fix311" && r.fix311Note ? (
                          <span className="block text-caption text-steel">{r.fix311Note}</span>
                        ) : null}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>

          {/* Wider screens: the table. It scrolls inside its own box if needed; the page never does. */}
          <p className="mt-12 mb-2 hidden text-caption text-steel sm:block lg:hidden">Swipe the table to see every column.</p>
          <div
            className="hidden overflow-x-auto sm:block lg:mt-12"
            role="region"
            aria-label="Comparison table, scrolls sideways"
            tabIndex={0}
          >
            <table className="w-full min-w-[720px] border-collapse text-left">
              <caption className="sr-only">
                Feature comparison of CHI311, SeeClickFix, CivicPlus and Fix311, {asOf}
              </caption>
              <thead>
                <tr className="border-b border-ink/80 align-bottom text-caption text-steel">
                  <th scope="col" className="sticky left-0 z-10 w-[34%] bg-background py-2 pr-4 font-semibold">
                    Feature
                  </th>
                  {COLUMNS.map((c) => (
                    <th
                      key={c.key}
                      scope="col"
                      className={cn("py-2 pr-3 pl-3 font-semibold", c.key === "fix311" && "rounded-t-tile bg-sky")}
                    >
                      <span className="flex items-center gap-1.5 text-body-strong text-ink">
                        {c.key === "fix311" ? <ChicagoStar className="size-4 text-flag-red" /> : null}
                        {c.label}
                      </span>
                      <span className="block font-medium">{c.sub}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.feature} className="border-b border-hairline align-top">
                    <th scope="row" className="sticky left-0 z-10 bg-background py-3 pr-4 text-left font-normal">
                      <span className="block text-body-strong text-ink">{r.feature}</span>
                      {r.note ? <span className="mt-0.5 block max-w-[38ch] text-caption text-steel">{r.note}</span> : null}
                    </th>
                    {COLUMNS.map((c) => (
                      <td key={c.key} className={cn("py-3 pr-3 pl-3 text-body", c.key === "fix311" && "bg-sky")}>
                        <Mark value={r[c.key]} />
                        {c.key === "fix311" && r.fix311Note ? (
                          <span className="mt-1 block text-caption text-steel">{r.fix311Note}</span>
                        ) : null}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-caption text-steel">{footnote}</p>
        </>
      ) : (
        <p className="mt-8 text-body text-steel">The comparison is on its way.</p>
      )}

      {wins.length ? (
        <>
          <h3 className="mt-14 text-title-2 text-ink">Why Fix311 wins</h3>
          <ul className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {wins.map((w) => (
              <li key={w.title}>
                <PointItem point={w} tone="city" headingLevel={4} />
              </li>
            ))}
          </ul>
        </>
      ) : null}

      {sources.length ? (
        <details className="group mt-10 text-caption text-steel">
          <summary className="inline-flex min-h-11 min-w-11 cursor-pointer list-none items-center gap-1.5 rounded-input pr-2 font-semibold text-ink hover:text-lake [&::-webkit-details-marker]:hidden">
            Sources ({sources.length})
            <ChevronDown
              aria-hidden="true"
              className="size-4 transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
            />
          </summary>
          <ul className="mt-2 grid gap-x-6 gap-y-2.5 sm:grid-cols-2">
            {sources.map((s) => (
              <li key={s.url}>
                <SourceLink source={s} />
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </Section>
  );
}
