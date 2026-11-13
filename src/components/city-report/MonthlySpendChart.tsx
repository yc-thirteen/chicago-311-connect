import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Bar, BarChart, CartesianGrid, LabelList, Tooltip, XAxis, YAxis, type TooltipProps } from "recharts";
import type { MonthRow } from "@/lib/city-report";
import { fmtUsd, fmtUsdCompact } from "@/lib/city-report";

const LAKE = "#0E6E9E";
const STEEL = "#5B6B82";
const HAIRLINE = "#DDE3EA";
/** Chart width while printing (A4/Letter content width at 96 dpi, minus padding). */
export const PRINT_CHART_W = 660;

/**
 * Width of a container, measured on the client (recharts needs a number). Before printing it
 * snaps to PRINT_CHART_W so the chart fits the page even if the browser doesn't fire a resize.
 */
export function useChartWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setW(Math.floor(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    // flushSync: the chart must re-render before the browser lays out the print preview.
    const before = () => flushSync(() => setW(PRINT_CHART_W));
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", measure);
    return () => {
      ro.disconnect();
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", measure);
    };
  }, []);
  return [ref, w] as const;
}

function Tip({ active, payload }: TooltipProps<number, string>) {
  const row = payload?.[0]?.payload as MonthRow | undefined;
  if (!active || !row) return null;
  return (
    <div className="rounded-input bg-white px-3 py-2 text-caption shadow-float ring-1 ring-hairline">
      <p className="font-semibold text-ink">{row.label}</p>
      <p className="text-ink">{fmtUsd(row.spent)}</p>
      <p className="text-steel">
        {row.repairs.toLocaleString("en-US")} {row.repairs === 1 ? "repair" : "repairs"}
      </p>
    </div>
  );
}

/** Round y ticks ($0 / $250K / $500K …), at most 6, the top one at or above the max. */
function niceTicks(max: number): number[] {
  const steps = [1_000, 2_500, 5_000, 10_000, 25_000, 50_000, 100_000, 250_000, 500_000, 1_000_000, 2_500_000, 5_000_000];
  const step = steps.find((s) => Math.ceil(max / s) <= 5) ?? 10_000_000;
  const n = Math.max(1, Math.ceil(max / step));
  return Array.from({ length: n + 1 }, (_, i) => i * step);
}

/** Monthly spend, one series (no legend: the title names it). Only the peak month is labeled. */
export function MonthlySpendChart({ months, title }: { months: MonthRow[]; title: string }) {
  const [ref, w] = useChartWidth();
  const peak = months.reduce((m, r, i) => (r.spent > (months[m]?.spent ?? 0) ? i : m), 0);
  const H = 320;
  const ticks = niceTicks(Math.max(0, ...months.map((m) => m.spent)));

  return (
    <figure className="m-0">
      <div ref={ref} aria-hidden="true" className="h-[320px] w-full print:h-auto">
        {w > 0 ? (
          <BarChart width={w} height={H} data={months} margin={{ top: 22, right: 4, bottom: 0, left: 0 }} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={HAIRLINE} />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: HAIRLINE }} tick={{ fill: STEEL, fontSize: 12 }} interval={0} />
            <YAxis
              width={56}
              ticks={ticks}
              domain={[0, ticks[ticks.length - 1] ?? 0]}
              tickLine={false}
              axisLine={false}
              tick={{ fill: STEEL, fontSize: 12 }}
              tickFormatter={(v: number) => (v === 0 ? "$0" : fmtUsdCompact(v))}
            />
            <Tooltip content={<Tip />} cursor={{ fill: "#E6F5FC" }} isAnimationActive={false} />
            <Bar dataKey="spent" fill={LAKE} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false}>
              <LabelList
                dataKey="spent"
                content={(p) => {
                  const { x, y, width, index } = p as { x: number; y: number; width: number; index: number };
                  if (index !== peak || !months[peak]?.spent) return null;
                  return (
                    <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={12} fontWeight={600} fill="#14213D">
                      {fmtUsdCompact(months[peak]!.spent)}
                    </text>
                  );
                }}
              />
            </Bar>
          </BarChart>
        ) : null}
      </div>
      {/* Table view for screen readers (the chart itself is hidden from them). */}
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Spent</th>
            <th scope="col">Repairs</th>
          </tr>
        </thead>
        <tbody>
          {months.map((m) => (
            <tr key={m.month}>
              <th scope="row">{m.label}</th>
              <td>{fmtUsd(m.spent)}</td>
              <td>{m.repairs.toLocaleString("en-US")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
