import { CircleCheck, CircleHelp, CircleX, Contrast } from "lucide-react";
import type { Cell, Competitor } from "@/content/about";
import { cn } from "@/lib/utils";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";
import { Section, SourceLink } from "./primitives";

type Key = "files311" | "dedupes" | "neighborsVerify" | "wardBudget" | "aiPhotoIntake";

/** Column order and labels are fixed here so the Fix311 row always lines up. */
const COLUMNS: { key: Key; label: string }[] = [
  { key: "files311", label: "Files to the City's 311" },
  { key: "dedupes", label: "Dedupes reports" },
  { key: "neighborsVerify", label: "Neighbors verify “complete”" },
  { key: "wardBudget", label: "Repair schedule with predicted cost" },
  { key: "aiPhotoIntake", label: "AI photo intake" },
];

/** Icon + word, never color alone. Red is kept for problems, so "No" is a quiet steel. */
const CELL: Record<Cell, { Icon: typeof CircleCheck; cls: string }> = {
  Yes: { Icon: CircleCheck, cls: "text-lake" },
  Partial: { Icon: Contrast, cls: "text-ink" },
  No: { Icon: CircleX, cls: "text-steel" },
  Unverified: { Icon: CircleHelp, cls: "text-steel" },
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

const FIX311: Pick<Competitor, Key> = {
  files311: "Yes",
  dedupes: "Yes",
  neighborsVerify: "Yes",
  wardBudget: "Yes",
  aiPhotoIntake: "Yes",
};

export function Competitors({ asOf, rows }: { asOf: string; rows: Competitor[] }) {
  const notes = rows.filter((r) => r.note);
  const sourced = rows.filter((r) => r.sources.length);
  return (
    <Section
      id="competitors"
      title="How it compares"
      dek="Who files to 311, who merges duplicates, who lets neighbors check the fix."
      aside={asOf}
    >
      {/* The table scrolls inside its own box on phones; the page itself never scrolls sideways. */}
      <p className="mb-2 text-caption text-steel lg:hidden">Swipe the table to see every column.</p>
      <div
        className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        role="region"
        aria-label="Comparison table, scrolls sideways"
        tabIndex={0}
      >
        <table className="w-full min-w-[760px] border-collapse text-left">
          <caption className="sr-only">
            Feature comparison of Fix311 and other 311 reporting apps, {asOf}
          </caption>
          <thead>
            <tr className="border-b border-ink/80 align-bottom text-caption text-steel">
              <th
                scope="col"
                className="sticky left-0 z-10 bg-background py-2 pr-4 pl-3 font-semibold"
              >
                App
              </th>
              {COLUMNS.map((c) => (
                <th key={c.key} scope="col" className="max-w-[9rem] py-2 pr-4 font-semibold">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-hairline bg-sky">
              <th scope="row" className="sticky left-0 z-10 bg-sky py-3.5 pr-4 pl-3 text-left">
                <span className="flex items-center gap-1.5 text-body-strong text-ink">
                  <ChicagoStar className="size-4 text-flag-red" />
                  Fix311
                </span>
                <span className="block text-caption text-steel">This project</span>
              </th>
              {COLUMNS.map((c) => (
                <td key={c.key} className="py-3.5 pr-4 text-body">
                  <Mark value={FIX311[c.key]} />
                  {/* Honest: the demo never files real 311 requests (SPEC §9.4). */}
                  {c.key === "files311" ? <span className="mt-1 block text-caption text-steel">Simulated in this demo</span> : null}
                </td>
              ))}
            </tr>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-hairline align-top">
                <th
                  scope="row"
                  className="sticky left-0 z-10 bg-background py-3.5 pr-4 pl-3 text-left font-normal"
                >
                  <span className="block text-body-strong text-ink">
                    {r.name}
                    {r.note ? (
                      <sup className="ml-0.5 text-caption text-steel">{notes.indexOf(r) + 1}</sup>
                    ) : null}
                  </span>
                  <span className="block text-caption text-steel">{r.maker}</span>
                </th>
                {COLUMNS.map((c) => (
                  <td key={c.key} className="py-3.5 pr-4 text-body">
                    <Mark value={r[c.key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rows.length === 0 ? (
        <p className="mt-4 text-body text-steel">Other apps will be compared here.</p>
      ) : null}

      {notes.length || sourced.length ? (
        <div className="mt-6 grid gap-6 text-caption text-steel lg:grid-cols-2">
          {notes.length ? (
            <ol className="space-y-1.5">
              {notes.map((r, i) => (
                <li key={r.name} className="max-w-[70ch]">
                  <sup className="mr-1">{i + 1}</sup>
                  <span className="font-semibold text-ink">{r.name}:</span> {r.note}
                </li>
              ))}
            </ol>
          ) : null}
          {sourced.length ? (
            <div>
              <p className="font-semibold text-ink">Sources</p>
              <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2.5">
                {sourced.flatMap((r) =>
                  r.sources.map((s) => (
                    <li key={r.name + s.url}>
                      <SourceLink source={s} />
                    </li>
                  )),
                )}
              </ul>
            </div>
          ) : null}
        </div>
      ) : null}
    </Section>
  );
}
