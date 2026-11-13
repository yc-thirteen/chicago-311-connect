import { createFileRoute } from "@tanstack/react-router";
import { SiteNav } from "@/components/site/SiteNav";
import { AboutPage } from "@/components/about/AboutPage";

const TITLE = "Fix311 — Report a street problem in one photo";
const DESCRIPTION =
  "Report a street problem in one photo. Follow it with your neighbors until it's fixed. City staff get an AI priority queue with predicted repair costs and timelines.";

// "/" = About: the overview of the whole product. The resident app lives at /resident and the
// Government Console at /city (behind the simulated sign-in).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESCRIPTION },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESCRIPTION },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: About,
});

function About() {
  return (
    <div className="theme-resident min-h-dvh bg-background">
      <SiteNav className="sticky top-0" />
      <AboutPage />
    </div>
  );
}
