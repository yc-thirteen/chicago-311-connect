import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { WARD } from "@/lib/config";

export const Route = createFileRoute("/city")({
  component: Layout,
});

// Desktop-first (1440×900), usable at 1024. The ink header is the only dark surface.
function Layout() {
  return (
    <div className="theme-city min-h-dvh">
      <header className="on-ink sticky top-0 z-40 bg-ink text-white">
        <div className="flex h-14 items-center gap-6 px-5">
          <Link to="/" className="flex items-center gap-1.5 text-[17px] font-bold tracking-[-0.01em]">
            <span aria-hidden="true" className="text-flag-red">✶</span>
            Fix311
          </Link>
          <span className="text-body-strong text-white/70">Ward {WARD} office</span>
          <nav className="ml-auto flex items-center gap-1" aria-label="Switch app">
            <Link
              to="/resident"
              className="rounded-button px-3 py-1.5 text-body text-white/80 hover:bg-ink-2 hover:text-white"
            >
              Resident view
            </Link>
          </nav>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
