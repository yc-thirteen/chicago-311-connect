import { ABOUT } from "@/content/about";
import { cn } from "@/lib/utils";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import { Features } from "./Features";
import { WhoFor } from "./WhoFor";
import { Vision } from "./Vision";
import { Business } from "./Business";
import { Market } from "./Market";
import { Competitors } from "./Competitors";
import { Team } from "./Team";
import { NextSteps } from "./NextSteps";
import { COLUMN } from "./primitives";

/**
 * "/" — the About page: the whole product on one page. Left-aligned editorial layout in the
 * SiteNav column (1120 px). Order: Summary, How it works · Why AI, Features, Who it's for,
 * Vision, Business, Market, Competitors, Team, Next steps. Content: src/content/about.ts.
 */
export function AboutPage({ content = ABOUT }: { content?: typeof ABOUT }) {
  const c = content;
  return (
    <>
      <main id="main">
        <Hero
          headline={c.hero.headline}
          problem={c.hero.problem}
          problemSource={c.hero.problemSource}
          figures={c.hero.figures}
          ctaResident={c.hero.ctaResident}
          ctaGov={c.hero.ctaGov}
        />
        <HowItWorks
          residents={c.howItWorks.residents}
          government={c.howItWorks.government}
          residentShot={c.howItWorks.residentShot}
        />
        <Features features={c.features} />
        <WhoFor residents={c.whoFor.residents} government={c.whoFor.government} />
        <Vision points={c.vision.points} trail={c.vision.trail} />
        <Business
          governments={c.business.governments}
          investors={c.business.investors}
          audit={c.business.audit}
        />
        <Market
          headline={c.market.headline}
          problem={c.market.problem}
          problemQuote={c.market.problemQuote}
          problemSource={c.market.problemSource}
          figures={c.market.figures}
          market={c.market.market}
          tiers={c.market.tiers}
          included={c.market.included}
          noFees={c.market.noFees}
          whyTiers={c.market.whyTiers}
          phases={c.market.phases}
          targets={c.market.targets}
          targetsSource={c.market.targetsSource}
          softwareOnly={c.market.softwareOnly}
          censusSource={c.nextSteps.populationSource}
        />
        <Competitors
          title={c.competitors.title}
          asOf={c.competitors.asOf}
          footnote={c.competitors.footnote}
          profiles={c.competitors.profiles}
          rows={c.competitors.rows}
          wins={c.competitors.wins}
        />
        <Team members={c.team.members} />
        <NextSteps
          steps={c.nextSteps.steps}
          cities={c.nextSteps.cities}
          populationSource={c.nextSteps.populationSource}
        />
      </main>
      <footer className="border-t border-hairline py-8">
        <p className={cn(COLUMN, "text-caption text-steel")}>
          A demo. Fix311 does not send real requests to Chicago 311; submission is simulated.
        </p>
      </footer>
    </>
  );
}
