import { createFileRoute, Link, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/resident")({
  component: Layout,
});

// Mobile-first (390×844). On wider screens the app stays a phone-width column.
function Layout() {
  return (
    <div className="theme-resident min-h-dvh">
      <div className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col">
        <header className="flex items-center justify-between px-4 pt-4 pb-2">
          <Link to="/" className="flex items-center gap-1.5 text-title-2">
            <span aria-hidden="true" className="text-flag-red">✶</span>
            Fix311
          </Link>
          <Link to="/city" className="text-caption text-steel hover:text-ink">
            Ward office view
          </Link>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
