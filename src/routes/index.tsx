import { createFileRoute } from "@tanstack/react-router";
import { ResidentShell } from "@/components/fix311/ResidentShell";
import { ResidentHome } from "@/components/fix311/ResidentHome";

type Search = { r?: string };

// "/" IS the resident home (SPEC §3): the map and the Report button. No landing split, no doors.
// "/resident" renders the same home inside the same shell, so both URLs work.
export const Route = createFileRoute("/")({
  validateSearch: (s: Record<string, unknown>): Search => (typeof s["r"] === "string" ? { r: s["r"] } : {}),
  head: () => ({
    meta: [
      { title: "Fix311 — Snap a street problem. We'll file it with 311." },
      {
        name: "description",
        content: "See a street problem? Snap a photo and we'll get it to 311. Then follow it with your neighbors until it's fixed.",
      },
      { property: "og:title", content: "Fix311 — Snap a street problem. We'll file it with 311." },
      {
        property: "og:description",
        content: "See a street problem? Snap a photo and we'll get it to 311. Then follow it with your neighbors until it's fixed.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  return (
    <ResidentShell>
      <ResidentHome />
    </ResidentShell>
  );
}
