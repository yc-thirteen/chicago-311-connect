import { useMemo, useState } from "react";
import NumberFlow from "@number-flow/react";
import { CheckCheck } from "lucide-react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipProps,
} from "recharts";
import { Button } from "@/components/ui/button";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { accuracyByQuarter, useRepairHistory, type QuarterAccuracy } from "@/lib/repair-history";
import { MarkCompletedDialog } from "./MarkCompletedDialog";

/**
 * Prediction accuracy (SPEC §7.5, "keeps learning"): average cost and time error per quarter,
 * COMPUTED from the completed-repair history (src/lib/repair-history.ts), never hard-coded.
 * "Mark a project completed" adds one real data point; the chart and the figures recompute.
 *
 * Colors: two categorical series validated with the dataviz checker (adjacent CVD ΔE 20.7,
 * normal-vision ΔE 27.2, both ≥ 3:1 on white). Identity never relies on color alone: the legend
 * row names each series next to its line key, and end labels appear when they don't collide.
 */
const SERIES = [
  { key: "costErrorPct", name: "Cost error", color: "#0E6E9E" }, // lake
  { key: "timeErrorPct", name: "Time error", color: "#C07514" }, // deep amber
] as const;

const pct = (n: number) => `${n.toLocaleString("en-US", { maximumFractionDigits: 1 })}%`;
const CHART_H = 168;
const PLOT_TOP = 12;
const PLOT_BOTTOM = 24;

export function PredictionAccuracyCard() {
  const history = useRepairHistory();
  const [open, setOpen] = useState(false);
  const quarters = useMemo(() => accuracyByQuarter(history), [history]);
  const verified = useMemo(() => history.filter((r) => r.verifiedByResidents).length, [history]);
  const first = quarters[0];
  const last = quarters.at(-1);
  const yMax = Math.max(
    10,
    Math.ceil(Math.max(...quarters.flatMap((q) => [q.costErrorPct, q.timeErrorPct]), 0) / 10) * 10,
  );
  // End labels only when the two end values sit ≥ 14 px apart (never nudge colliding labels).
  const plotH = CHART_H - PLOT_TOP - PLOT_BOTTOM;
  const endLabels =
    !!last && (Math.abs(last.costErrorPct - last.timeErrorPct) / yMax) * plotH >= 14;

  return (
    <section
      aria-labelledby="prediction-accuracy-title"
      className="rounded-card border border-hairline bg-card p-4"
    >
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h2 id="prediction-accuracy-title" className="text-title-2 text-ink">
            Prediction accuracy
          </h2>
          <p className="text-caption text-steel">
            Model improves as every repair is completed and verified
          </p>
        </div>
        <span className="flex items-center gap-1.5 text-caption text-steel">
          <HonestyTag kind="simulated" />
          Demo · simulated history
        </span>
      </header>

      {/* Legend + current values: the identity channel for the two lines. */}
      <dl className="mt-3 grid grid-cols-2 gap-x-4">
        {SERIES.map((s) => (
          <div key={s.key} className="min-w-0">
            <dt className="flex items-center gap-1.5 text-caption text-steel">
              <span
                aria-hidden="true"
                className="h-0.5 w-4 rounded-full"
                style={{ background: s.color }}
              />
              {s.name}, {last?.quarter ?? "latest"}
            </dt>
            <dd>
              <NumberFlow
                className="block text-[1.5rem] leading-7 font-bold text-ink"
                value={(last?.[s.key] ?? 0) / 100}
                locales="en-US"
                format={{ style: "percent", maximumFractionDigits: 1 }}
              />
              {first && first !== last ? (
                <span className="block text-caption text-steel">
                  from {pct(first[s.key])} in {first.quarter}
                </span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>

      <div className="mt-2" style={{ height: CHART_H }} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={quarters}
            margin={{ top: PLOT_TOP, right: endLabels ? 72 : 12, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="#DDE3EA" strokeWidth={1} />
            <XAxis
              dataKey="quarter"
              height={PLOT_BOTTOM}
              tickMargin={6}
              tickLine={false}
              axisLine={{ stroke: "#DDE3EA" }}
              interval={0}
              tick={{ fill: "#5B6B82", fontSize: 12 }}
              tickFormatter={(q: string) => (q.endsWith("Q1") ? q.slice(0, 4) : "")}
            />
            <YAxis
              width={36}
              domain={[0, yMax]}
              tickCount={yMax / 10 + 1}
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tick={{ fill: "#5B6B82", fontSize: 12 }}
              tickFormatter={(v: number) => `${v.toLocaleString("en-US")}%`}
            />
            <Tooltip
              content={<AccuracyTooltip />}
              cursor={{ stroke: "#5B6B82", strokeWidth: 1 }}
              isAnimationActive={false}
            />
            {SERIES.map((s) => (
              <Line
                key={s.key}
                type="monotone"
                dataKey={s.key}
                name={s.name}
                stroke={s.color}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                isAnimationActive={false}
                dot={(props: { cx?: number; cy?: number; index?: number }) =>
                  props.index === quarters.length - 1 && props.cx != null && props.cy != null ? (
                    <g key={`end-${s.key}`}>
                      <circle
                        cx={props.cx}
                        cy={props.cy}
                        r={4}
                        fill={s.color}
                        stroke="#fff"
                        strokeWidth={2}
                      />
                      {endLabels && last ? (
                        <text
                          x={props.cx + 8}
                          y={props.cy + 4}
                          fontSize={12}
                          fontWeight={600}
                          fill="#14213D"
                        >
                          {s.name.split(" ")[0]} {pct(last[s.key])}
                        </text>
                      ) : null}
                    </g>
                  ) : (
                    <g key={`dot-${s.key}-${props.index}`} />
                  )
                }
                activeDot={{ r: 5, fill: s.color, stroke: "#fff", strokeWidth: 2 }}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      {/* Table view for screen readers (the chart itself is decorative to assistive tech). */}
      <table className="sr-only">
        <caption>Average prediction error per quarter, Simulated history</caption>
        <thead>
          <tr>
            <th scope="col">Quarter</th>
            <th scope="col">Cost error</th>
            <th scope="col">Time error</th>
            <th scope="col">Completed repairs</th>
          </tr>
        </thead>
        <tbody>
          {quarters.map((q) => (
            <tr key={q.quarter}>
              <th scope="row">{q.quarter}</th>
              <td>{pct(q.costErrorPct)}</td>
              <td>{pct(q.timeErrorPct)}</td>
              <td>{q.jobs.toLocaleString("en-US")}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <footer className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-caption text-steel">
          <NumberFlow value={history.length} locales="en-US" className="font-semibold text-ink" />{" "}
          completed repairs,{" "}
          <NumberFlow value={verified} locales="en-US" className="font-semibold text-ink" />{" "}
          verified by residents
        </p>
        <Button variant="outline" size="sm" className="h-9" onClick={() => setOpen(true)}>
          <CheckCheck aria-hidden="true" />
          Mark a project completed
        </Button>
      </footer>

      <MarkCompletedDialog open={open} onOpenChange={setOpen} />
    </section>
  );
}

function AccuracyTooltip({ active, payload }: TooltipProps<number, string>) {
  const q = payload?.[0]?.payload as QuarterAccuracy | undefined;
  if (!active || !q) return null;
  return (
    <div className="rounded-chip border border-hairline bg-white px-2.5 py-2 text-caption shadow-float">
      <p className="font-semibold text-ink">{q.quarter}</p>
      {SERIES.map((s) => (
        <p key={s.key} className="flex items-center gap-1.5 text-ink">
          <span
            aria-hidden="true"
            className="h-0.5 w-3 rounded-full"
            style={{ background: s.color }}
          />
          {s.name} <span className="ml-auto pl-3 font-semibold">{pct(q[s.key])}</span>
        </p>
      ))}
      <p className="text-steel">{q.jobs.toLocaleString("en-US")} completed repairs</p>
    </div>
  );
}
