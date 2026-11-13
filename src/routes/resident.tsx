import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";

export const Route = createFileRoute("/resident")({
  component: Layout,
});

// "Fix311" for residents: a separate platform from the ward console, with no link to it (SPEC §3).
// Mobile-first (390×844). On wider screens the app stays a phone-width column.
// The report flow draws its own top bar (close + progress), so the header hides there.
function Layout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const inFlow = pathname.startsWith("/resident/report");
  return (
    <div className="theme-resident min-h-dvh">
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background">
        {inFlow ? null : (
          <header className="flex h-14 shrink-0 items-center px-4">
            <Link to="/" className="flex items-center gap-1.5 text-title-2">
              <ChicagoStar className="size-5 text-flag-red" />
              Fix311
            </Link>
          </header>
        )}
        <Outlet />
      </div>
    </div>
  );
}
