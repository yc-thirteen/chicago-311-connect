import type { AreaRow } from "@/lib/city-report";
import { fmtUsd } from "@/lib/city-report";

/** "Most repaired areas": top 10 by number of repairs, with a bar for the count and the total cost. */
export function AreasTable({ rows, caption }: { rows: AreaRow[]; caption: string }) {
  const max = Math.max(1, ...rows.map((r) => r.repairs));
  return (
    <table className="w-full border-collapse text-body">
      <caption className="sr-only">{caption}</caption>
      <thead>
        <tr className="border-b border-hairline text-left text-caption text-steel">
          <th scope="col" className="w-8 py-1.5 pr-2 font-medium">
            <span className="sr-only">Rank</span>
          </th>
          <th scope="col" className="py-1.5 pr-3 font-medium">
            Area
          </th>
          <th scope="col" className="w-[38%] py-1.5 pr-3 font-medium">
            Repairs
          </th>
          <th scope="col" className="w-28 py-1.5 text-right font-medium">
            Total cost
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.areaId} className="border-b border-hairline last:border-b-0">
            <td className="py-1.5 pr-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-white text-[11px] font-bold text-ink ring-2 ring-ink">
                {i + 1}
              </span>
            </td>
            <th scope="row" className="py-1.5 pr-3 text-left font-normal text-ink">
              {r.location}
            </th>
            <td className="py-1.5 pr-3">
              <span className="flex items-center gap-2">
                <span aria-hidden="true" className="h-3 rounded-r-[4px] bg-lake" style={{ width: `${(r.repairs / max) * 100}%`, maxWidth: "calc(100% - 28px)" }} />
                <span className="text-data text-ink">{r.repairs.toLocaleString("en-US")}</span>
              </span>
            </td>
            <td className="py-1.5 text-right text-data text-ink">{fmtUsd(r.spent)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
