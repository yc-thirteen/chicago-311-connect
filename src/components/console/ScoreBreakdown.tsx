import { COMPONENTS, COMPONENT_META, type UrgencyResult } from "@/lib/priority";
import { AiChip } from "@/components/fix311/AiChip";

const pts = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 1 });

/**
 * Each component's points (dataviz "Meter list"): a name, a bar against that component's maximum
 * (its weight) and the figure, bars aligned. One hue; the name carries identity. The two inputs an
 * AI read once at intake (photo severity, the AI safety score) carry the AiChip.
 */
export function ScoreBreakdown({ urgency }: { urgency: UrgencyResult }) {
  const safetyAi = urgency.reasons.find((r) => r.component === "safety")?.ai ?? false;
  return (
    <div className="rounded-input bg-canvas px-3 py-2.5">
      <table className="w-full text-caption">
        <caption className="sr-only">Urgency score breakdown</caption>
        <thead className="sr-only">
          <tr>
            <th>Component</th>
            <th>Share of its maximum</th>
            <th>Points</th>
          </tr>
        </thead>
        <tbody>
          {COMPONENTS.map((c) => {
            const max = urgency.max[c];
            const got = urgency.points[c];
            const reason = urgency.reasons.find((r) => r.component === c);
            const ai = c === "severity" || (c === "safety" && safetyAi);
            return (
              <tr key={c} title={reason ? `${reason.text}${reason.detail ? `: ${reason.detail}` : ""}` : undefined}>
                <th scope="row" className="w-[46%] py-1 pr-2 text-left font-medium text-ink">
                  <span className="flex items-center gap-1">
                    <span className="truncate">{COMPONENT_META[c].label}</span>
                    {ai && got > 0 ? <AiChip className="h-4 shrink-0 px-1 text-[10px]" /> : null}
                  </span>
                </th>
                <td className="py-1">
                  <span className="block h-1.5 w-full rounded-full bg-sky">
                    <span className="block h-full rounded-full bg-lake" style={{ width: `${max > 0 ? (got / max) * 100 : 0}%` }} />
                  </span>
                </td>
                <td className="w-[64px] py-1 pl-2 text-right font-semibold whitespace-nowrap text-ink tabular-nums">
                  {pts(got)}
                  <span className="font-normal text-steel"> / {pts(Math.round(max))}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t border-hairline">
            <th scope="row" className="pt-1.5 text-left font-semibold text-ink">
              Urgency score
            </th>
            <td />
            <td className="pt-1.5 text-right font-semibold text-ink tabular-nums">
              {urgency.score.toLocaleString("en-US")}
              <span className="font-normal text-steel"> / 100</span>
            </td>
          </tr>
        </tfoot>
      </table>
      <p className="mt-1.5 text-[11px] text-steel">A public formula adds these points. No AI call when ranking.</p>
    </div>
  );
}
