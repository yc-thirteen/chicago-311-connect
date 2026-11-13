import { createFileRoute, Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Fix311 — Chicago 311, fixed faster" },
      { name: "description", content: "Report neighborhood issues or manage ward office requests in Chicago." },
      { property: "og:title", content: "Fix311 — Chicago 311, fixed faster" },
      { property: "og:description", content: "Report neighborhood issues or manage ward office requests in Chicago." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6">
      <div className="w-full max-w-xl text-center">
        <div className="mb-3 flex justify-center gap-1" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <span key={i} className="text-2xl text-flag-red">✶</span>
          ))}
        </div>
        <h1 className="text-5xl font-extrabold tracking-tight">Fix311</h1>
        <p className="mt-3 text-lg text-muted-foreground">Chicago service requests, start to finish.</p>
        <div className="mt-10 grid gap-4">
          <Button asChild size="lg">
            <Link to="/resident">I live in Chicago</Link>
          </Button>
          <Button asChild size="lg" variant="ink">
            <Link to="/city">I work for a ward office</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
