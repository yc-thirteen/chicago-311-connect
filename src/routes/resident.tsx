import { createFileRoute, Link, Outlet } from "@tanstack/react-router";

export const Route = createFileRoute("/resident")({
  component: Layout,
});

function Layout() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link to="/" className="text-xl font-extrabold">Fix311</Link>
          <span className="text-sm font-medium text-muted-foreground">Resident</span>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
