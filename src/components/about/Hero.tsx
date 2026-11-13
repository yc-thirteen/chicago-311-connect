import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";
import type { Figure, Source } from "@/content/about";
import { COLUMN, ContentTag, SourceLink } from "./primitives";
import { Screenshot } from "./Screenshot";
import { HeroDemo } from "./HeroDemo";

/**
 * The real resident home screen: 390×844 phone screen captured at 2x (780×1688 WebP). The hero
 * phone now plays HeroDemo; this still is its fallback when the demo frames can't load.
 */
export const HERO_SHOT = "/about/hero-resident.webp";

/**
 * Summary. The headline and the two doors on the left, the real app on the right, then the
 * three figures on a white band between two flag-blue stripes: the Chicago flag, with the
 * figures where the stars go. The phone playing the app walkthrough (HeroDemo) is the page's
 * one orchestrated motion moment, so the stripes stay still.
 */
export function Hero({
  headline,
  problem,
  problemSource,
  figures,
  ctaResident,
  ctaGov,
}: {
  headline: string;
  problem: string;
  problemSource?: Source | undefined;
  figures: Figure[];
  ctaResident: string;
  ctaGov: string;
}) {
  return (
    <section aria-labelledby="about-title" className="relative overflow-x-clip">
      <div
        className={cn(
          COLUMN,
          "grid gap-10 pt-10 pb-12 sm:pt-16 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-16 lg:pt-20 lg:pb-16",
        )}
      >
        <div className="max-w-[720px]">
          <h1
            id="about-title"
            className="text-[40px] leading-[44px] font-extrabold tracking-[-0.03em] text-ink text-balance sm:text-[52px] sm:leading-[56px] lg:text-[60px] lg:leading-[64px] lg:tracking-[-0.035em]"
          >
            {headline}
          </h1>
          {problem ? (
            <p className="mt-5 max-w-[56ch] text-[18px] leading-7 text-steel text-pretty">
              {problem}
            </p>
          ) : null}
          {problem && problemSource ? (
            <p className="mt-1.5">
              <SourceLink source={problemSource} />
            </p>
          ) : null}
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link to="/resident" className={buttonVariants({ size: "default" })}>
              {ctaResident}
            </Link>
            <Link to="/city" className={buttonVariants({ variant: "outline", size: "default" })}>
              {ctaGov}
            </Link>
          </div>
        </div>
        {/* The real app, not the live map. Desktop only: on a phone, you are already holding it,
            and a demo there would push the figures a full screen down. */}
        <div className="relative hidden lg:block">
          <HeroDemo
            className="relative z-10 lg:-mt-[52px] lg:-mb-[104px]"
            fallback={
              <Screenshot
                src={HERO_SHOT}
                alt="The Fix311 resident home: a Hyde Park map of reported street problems, a Report a problem button and 4 road problems near you"
                aspect="phone"
                eager
                className="relative z-10 lg:-mb-[104px]"
              />
            }
          />
        </div>
      </div>

      <FigureBand figures={figures} />
    </section>
  );
}

function Stripe() {
  return <div aria-hidden="true" className="h-3 w-full bg-flag-blue sm:h-4" />;
}

function FigureBand({ figures }: { figures: Figure[] }) {
  return (
    <div className="bg-white">
      <Stripe />
      <div className={cn(COLUMN, "py-10 sm:py-12")}>
        {figures.length ? (
          <ul className="grid gap-x-10 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
            {figures.map((f) => (
              <li key={f.label} className="min-w-0">
                <ChicagoStar className="size-4 text-flag-red" />
                <p className="mt-2 text-data-xl text-ink">{f.value}</p>
                <p className="mt-1.5 max-w-[24ch] text-body-strong text-ink text-pretty">
                  {f.label}
                </p>
                {f.note ? (
                  <p className="mt-1 max-w-[40ch] text-caption text-steel text-pretty">{f.note}</p>
                ) : null}
                {f.tag || f.source ? (
                  <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <ContentTag tag={f.tag} />
                    {f.source ? <SourceLink source={f.source} /> : null}
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-body text-steel">Key figures are on their way.</p>
        )}
      </div>
      <Stripe />
    </div>
  );
}
