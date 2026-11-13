import { createFileRoute, Outlet } from "@tanstack/react-router";
import { ResidentShell } from "@/components/fix311/ResidentShell";

// "/resident/*" routes (report flow, tracker, and the /resident alias of the home) share the
// resident shell with "/" (SPEC §3): full screen on phones, phone frame + hero panel on desktop.
export const Route = createFileRoute("/resident")({
  component: Layout,
});

function Layout() {
  return (
    <ResidentShell>
      <Outlet />
    </ResidentShell>
  );
}
