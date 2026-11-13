import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/city/")({
  head: () => ({
    meta: [
      { title: "Ward office — Fix311" },
      { name: "description", content: "Fix311 Ward office area." },
      { property: "og:title", content: "Ward office — Fix311" },
      { property: "og:description", content: "Fix311 Ward office area." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Page,
});

function Page() {
  return (
    <main className="mx-auto max-w-5xl px-6 py-12">
      <h1 className="text-3xl font-bold">Ward office home</h1>
      <p className="mt-2 text-muted-foreground">Coming soon.</p>
    </main>
  );
}
