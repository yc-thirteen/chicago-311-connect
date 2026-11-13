import { createFileRoute } from "@tanstack/react-router";
import { CityReportPage } from "@/components/city-report/CityReportPage";

const TITLE = "City Report — Fix311 Government Console";

// The yearly City Report tab of the Government Console (behind /city/sign-in via the /city layout).
export const Route = createFileRoute("/city/report")({
  head: () => ({
    meta: [
      { property: "og:description", content: "What the City spent on street repairs, where, and how fast, by year." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: TITLE },
      { name: "description", content: "What the City spent on street repairs, where, and how fast, by year." },
      { property: "og:title", content: TITLE },
    ],
  }),
  component: CityReportPage,
});
