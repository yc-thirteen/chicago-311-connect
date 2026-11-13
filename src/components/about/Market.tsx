import { useRef, useState } from "react";
import { Check, Info } from "lucide-react";
import type { Figure, MarketLine, MaybeSource, Phase, PriceTier, Source } from "@/content/about";
import { fmtUsd } from "@/content/about";
import { cn } from "@/lib/utils";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { PhaseDot } from "./ExpansionMapParts";
import { FigureTile, Section, SourceLink } from "./primitives";

type Target = { year: number; cities: number; revenue: number; grossProfit: number | null };

/**
 * Market: the problem in two lines, the opportunity as three figures (the third computed from
 * Census counts × the price list, with the math one tap away), the price list, the expansion
 * timeline in the same phase colors as the Next steps map, and the 7-year planning targets.
 */
export function Market({
  headline,
  problem,
  problemQuote,
  problemSource,
  figures,
  market,
  tiers,
  included,
  noFees,
  whyTiers,
  phases,
  targets,
  targetsSource,
  softwareOnly,
  censusSource,
}: {
  headline: string;
  problem: string;
  problemQuote: string;
  problemSource: Source;
  figures: Figure[];
  market: { lines: MarketLine[]; cities: number; total: number };
  tiers: PriceTier[];
  included: { title: string; body: string }[];
  noFees: string;
  whyTiers: string;
  phases: Phase[];
  targets: Target[];
  targetsSource: MaybeSource;
  softwareOnly: string;
  censusSource: Source;
}) {
  return (
    <Section id="market" title={headline}>
      <div className="max-w-[64ch]">
        <p className="text-body text-ink text-pretty sm:text-[18px] sm:leading-7">{problem}</p>
        <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-body text-steel">
          <span>{problemQuote}</span>
          <SourceLink source={problemSource} />
        </p>
      </div>

      {/* The opportunity */}
      <h3 className="mt-12 text-title-2 text-ink">The opportunity</h3>
      <ul className="mt-6 grid gap-x-10 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {figures.map((f, i) => (
          <li key={f.label}>
            <FigureTile
              figure={f}
              extra={i === figures.length - 1 ? <MarketMath market={market} source={censusSource} /> : undefined}
            />
          </li>
        ))}
      </ul>
      <p className="mt-6 text-body text-steel">We serve every size, from a town of a few thousand people to a city of millions.</p>

      {/* Pricing */}
      <div className="mt-14 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-14">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h3 className="text-title-2 text-ink">Pricing</h3>
            <HonestyTag kind="assumption" />
          </div>
          <table className="mt-4 w-full border-collapse text-left">
            <caption className="sr-only">Annual license by city population (assumption)</caption>
            <thead>
              <tr className="border-b border-ink/80 text-caption text-steel">
                <th scope="col" className="py-2 pr-3 font-semibold">City size</th>
                <th scope="col" className="py-2 pr-3 font-semibold">Population</th>
                <th scope="col" className="py-2 text-right font-semibold">A year</th>
              </tr>
            </thead>
            <tbody>
              {tiers.map((t) => (
                <tr key={t.id} className="border-b border-hairline">
                  <th scope="row" className="py-3 pr-3 text-body-strong text-ink">{t.name}</th>
                  <td className="py-3 pr-3 text-body text-steel">{t.range}</td>
                  <td className="py-3 text-right text-data text-ink">{fmtUsd(t.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-4 text-body-strong text-ink">{noFees}</p>
          <p className="mt-1 text-caption text-steel text-pretty">{whyTiers}</p>
        </div>
        <div className="min-w-0 self-start rounded-card bg-sky p-5 sm:p-6">
          <h3 className="text-title-2 text-ink">Everything included</h3>
          <ul className="mt-4 flex flex-col gap-3.5">
            {included.map((x) => (
              <li key={x.title} className="grid grid-cols-[20px_minmax(0,1fr)] gap-2.5">
                <Check className="mt-0.5 size-5 text-lake" strokeWidth={2.5} aria-hidden="true" />
                <p className="text-body text-ink text-pretty">
                  <span className="font-semibold">{x.title}.</span> {x.body}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Expansion plan: a real sequence, so it's a timeline. */}
      <h3 className="mt-16 text-title-2 text-ink">Expansion plan</h3>
      <ol className="mt-6 grid gap-0 md:grid-cols-4 md:gap-6">
        {phases.map((p, i) => {
          const last = i === phases.length - 1;
          return (
            <li key={p.id} className="relative grid grid-cols-[24px_minmax(0,1fr)] gap-x-4 pb-8 md:block md:pb-0">
              {last ? null : (
                <>
                  <span aria-hidden="true" className="absolute top-6 bottom-0 left-[11px] w-0.5 bg-hairline md:hidden" />
                  <span aria-hidden="true" className="absolute top-[11px] right-[-24px] left-8 hidden h-0.5 bg-hairline md:block" />
                </>
              )}
              <PhaseDot phase={p} className="relative size-6 ring-4 ring-background" />
              <div className="min-w-0 md:mt-4">
                <p className="text-caption font-semibold text-steel">{p.label}</p>
                <p className="mt-0.5 text-[30px] leading-9 font-extrabold tracking-[-0.02em] whitespace-nowrap text-ink">{p.cities}</p>
                <p className="text-caption text-steel">{p.cities === "1" ? "city" : "cities"}</p>
                <p className="mt-2 text-body-strong text-ink">{p.title}</p>
                {p.examples ? <p className="mt-0.5 text-caption font-semibold text-ink text-pretty">{p.examples}</p> : null}
                <p className="mt-0.5 text-caption text-steel text-pretty">{p.body}</p>
                {p.sources?.length ? (
                  <p className="mt-1.5">
                    {p.sources.map((s) => (
                      <SourceLink key={s.url} source={s} />
                    ))}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      <Targets targets={targets} source={targetsSource} softwareOnly={softwareOnly} />
    </Section>
  );
}

/** "How we got this": the market math, open on hover, focus or tap. */
function MarketMath({ market, source }: { market: { lines: MarketLine[]; cities: number; total: number }; source: Source }) {
  const [open, setOpen] = useState(false);
  const pinned = useRef(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hoverOpen = () => {
    clearTimeout(closeTimer.current);
    setOpen(true);
  };
  const hoverClose = () => {
    if (pinned.current) return;
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), 150);
  };
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) pinned.current = false;
      }}
    >
      <PopoverTrigger
        className="inline-flex min-h-11 items-center gap-1.5 rounded-chip bg-white px-3 text-caption font-semibold text-lake ring-1 ring-hairline hover:bg-sky data-[state=open]:bg-sky"
        onPointerEnter={(e) => e.pointerType === "mouse" && hoverOpen()}
        onPointerLeave={(e) => e.pointerType === "mouse" && hoverClose()}
        onClick={(e) => {
          // Tap, click, Enter or Space pins it open; a second press closes it. (preventDefault
          // skips Radix's own toggle, which would fight the hover state.)
          e.preventDefault();
          clearTimeout(closeTimer.current);
          if (open && pinned.current) {
            pinned.current = false;
            setOpen(false);
          } else {
            pinned.current = true;
            setOpen(true);
          }
        }}
      >
        <Info className="size-3.5" aria-hidden="true" />
        How we got this
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        collisionPadding={12}
        className="w-[min(360px,calc(100vw-24px))] rounded-card border-hairline p-4 shadow-float"
        onPointerEnter={(e) => e.pointerType === "mouse" && hoverOpen()}
        onPointerLeave={(e) => e.pointerType === "mouse" && hoverClose()}
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <p className="text-body-strong text-ink">U.S. cities of 10,000+ people × annual price</p>
        <table className="mt-2 w-full border-collapse text-left text-caption">
          <caption className="sr-only">Market size by city size</caption>
          <thead>
            <tr className="border-b border-hairline text-steel">
              <th scope="col" className="py-1.5 pr-2 font-semibold">Size</th>
              <th scope="col" className="py-1.5 pr-2 text-right font-semibold">Cities</th>
              <th scope="col" className="py-1.5 pr-2 text-right font-semibold">× Price</th>
              <th scope="col" className="py-1.5 text-right font-semibold">= A year</th>
            </tr>
          </thead>
          <tbody className="text-ink">
            {market.lines.map((l) => (
              <tr key={l.tier.id} className="border-b border-hairline">
                <th scope="row" className="py-1.5 pr-2 font-medium">
                  {l.tier.id === "tiny" ? "10K–20K" : l.tier.range}
                </th>
                <td className="py-1.5 pr-2 text-right">{l.cities.toLocaleString("en-US")}</td>
                <td className="py-1.5 pr-2 text-right">{fmtUsd(l.tier.price)}</td>
                <td className="py-1.5 text-right">{fmtUsd(l.revenue, true)}</td>
              </tr>
            ))}
            <tr>
              <th scope="row" className="pt-2 pr-2 font-semibold">Total</th>
              <td className="pt-2 pr-2 text-right font-semibold">{market.cities.toLocaleString("en-US")}</td>
              <td />
              <td className="pt-2 text-right font-semibold">{fmtUsd(market.total, true)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-caption text-steel">
          City counts: Census, July 1, 2024. Prices: team assumption.
        </p>
        <p className="mt-1">
          <SourceLink source={source} />
        </p>
      </PopoverContent>
    </Popover>
  );
}

/** Planning targets: a table, with revenue drawn as a thin bar so the curve reads at a glance. */
function Targets({ targets, source, softwareOnly }: { targets: Target[]; source: MaybeSource; softwareOnly: string }) {
  const max = Math.max(...targets.map((t) => t.revenue));
  const m = (n: number) => `$${n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}M`;
  return (
    <div className="mt-16">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="text-title-2 text-ink">Planning targets</h3>
        <HonestyTag kind="assumption" />
      </div>
      <table className="mt-4 w-full max-w-[760px] border-collapse text-left">
        <caption className="sr-only">Seven-year planning targets: cities, revenue and gross profit</caption>
        <thead>
          <tr className="border-b border-ink/80 text-caption text-steel">
            <th scope="col" className="py-2 pr-3 font-semibold">Year</th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">Cities</th>
            <th scope="col" className="py-2 pr-3 font-semibold">
              <span className="sr-only sm:not-sr-only">Revenue</span>
              <span className="sm:hidden" aria-hidden="true">Rev.</span>
            </th>
            <th scope="col" className="py-2 text-right font-semibold">Gross profit</th>
          </tr>
        </thead>
        <tbody>
          {targets.map((t) => (
            <tr key={t.year} className="border-b border-hairline">
              <th scope="row" className="py-2.5 pr-3 text-body-strong text-ink">{t.year}</th>
              <td className="py-2.5 pr-3 text-right text-data text-ink">{t.cities.toLocaleString("en-US")}</td>
              <td className="w-[45%] py-2.5 pr-3">
                <span className="flex items-center gap-2.5">
                  <span className="w-16 shrink-0 text-data text-ink">{m(t.revenue)}</span>
                  <span aria-hidden="true" className="hidden h-2 flex-1 sm:block">
                    <span
                      className="block h-full rounded-r-[4px] bg-flag-blue"
                      style={{ width: `${Math.max(2, (t.revenue / max) * 100)}%` }}
                    />
                  </span>
                </span>
              </td>
              <td className={cn("py-2.5 text-right text-data", t.grossProfit == null ? "text-steel" : "text-ink")}>
                {t.grossProfit == null ? "Break-even" : m(t.grossProfit)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 text-caption text-steel">
        <span className="font-semibold text-ink">Targets, not forecasts.</span>
        <span>{softwareOnly}</span>
        <SourceLink source={source} />
      </p>
    </div>
  );
}
