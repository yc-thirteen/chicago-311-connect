import { createFileRoute } from "@tanstack/react-router";
import { ResidentHome } from "@/components/fix311/ResidentHome";

type Search = { r?: string };

// The resident home also renders at "/" (routes/index.tsx); both share ResidentHome.
export const Route = createFileRoute("/resident/")({
  validateSearch: (s: Record<string, unknown>): Search =>
    typeof s["r"] === "string" ? { r: s["r"] } : {},
  head: () => ({
    meta: [
      { title: "Your block — Fix311" },
      {
        name: "description",
        content: "See problems near you, avoid damaged roads, and report one in seconds.",
      },
      { property: "og:title", content: "Your block — Fix311" },
      {
        property: "og:description",
        content: "See problems near you, avoid damaged roads, and report one in seconds.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResidentHome,
});
