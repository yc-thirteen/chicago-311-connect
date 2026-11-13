import { ABOUT, type Source } from "@/content/about";
import { cn } from "@/lib/utils";
import { Hero } from "./Hero";
import { HowItWorks } from "./HowItWorks";
import { Features } from "./Features";
import { AiSection } from "./AiSection";
import { Finance } from "./Finance";
import { Competitors } from "./Competitors";
import { Team } from "./Team";
import { NextSteps } from "./NextSteps";
import { COLUMN } from "./primitives";

/** Hide unfilled "TODO(...)" strings from the skeleton instead of printing them. */
const filled = (s: string) => (/^\s*TODO\b/.test(s) ? "" : s);

/**
 * "/" — the About page: the whole product on one page. Left-aligned editorial layout in the
 * SiteNav column (1120 px). Renders whatever is in src/content/about.ts; every section copes
 * with empty arrays.
 */
export function AboutPage({ content = ABOUT }: { content?: typeof ABOUT }) {
  const c = content;
  return (
    <>
      <main id="main">
        <Hero
          headline={c.hero.headline}
          problem={filled(c.hero.problem)}
          problemSource={(c.hero as { problemSource?: Source | undefined }).problemSource}
          figures={c.hero.figures}
          ctaResident={c.hero.ctaResident}
          ctaWard={c.hero.ctaWard}
        />
        <HowItWorks steps={c.howItWorks} />
        <Features features={c.features} />
        <AiSection
          touchpoints={c.ai.touchpoints}
          perReport={c.ai.perReport}
          perReportNote={(c.ai as { perReportNote?: string | undefined }).perReportNote}
          principle={c.ai.principle}
        />
        <Finance
          figures={c.finance.figures}
          assumptions={c.finance.assumptions}
          businessModel={filled(c.finance.businessModel)}
        />
        <Competitors asOf={c.competitors.asOf} rows={c.competitors.rows} />
        <Team members={c.team.members} />
        <NextSteps roadmap={c.nextSteps.roadmap} cities={c.nextSteps.cities} />
      </main>
      <footer className="border-t border-hairline py-8">
        <p className={cn(COLUMN, "text-caption text-steel")}>
          A demo. Fix311 does not send real requests to Chicago 311; submission is simulated.
        </p>
      </footer>
    </>
  );
}
