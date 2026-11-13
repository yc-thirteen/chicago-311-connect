import { useEffect } from "react";
import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from "@tanstack/react-router";
import { LogOut, Monitor } from "lucide-react";
import { signOut, useCitySession } from "@/lib/city-session";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";
import { SiteNav } from "@/components/site/SiteNav";
import { CitySwitcher } from "@/components/fix311/CitySwitcher";

export const Route = createFileRoute("/city")({
  component: Layout,
});

function Brand() {
  return (
    <span className="flex items-center gap-2 text-[17px] font-bold tracking-[-0.01em] whitespace-nowrap">
      <ChicagoStar className="size-4.5 text-flag-red" />
      <span>
        <span className="block">Fix311 Government Console</span>
        <span className="block text-[11px] leading-4 font-normal tracking-normal text-primary-foreground/70">One photo. One shared report. Real accountability.</span>
      </span>
    </span>
  );
}

// "Fix311 Government Console": a separate, staff-only platform. Desktop-first (1440×900), usable
// at 1024. The ink header is the only dark surface. No link to the resident app (SPEC §3).
function Layout() {
  // The RESOLVED location: while the sign-in page loads, the old (console) match is still
  // rendered, so deciding from the pending pathname flashed the console under the site nav.
  const pathname = useRouterState({ select: (s) => (s.resolvedLocation ?? s.location).pathname });
  const onSignIn = pathname.startsWith("/city/sign-in");
  const session = useCitySession();
  const navigate = useNavigate();

  // Client-side guard after hydration: the console is behind /city/sign-in.
  useEffect(() => {
    if (!onSignIn && session === "signed-out") void navigate({ to: "/city/sign-in", replace: true });
  }, [onSignIn, session, navigate]);

  const showConsole = onSignIn || session === "signed-in";

  return (
    <div className="theme-city min-h-dvh">
      {/* Before sign-in the page is part of the website (site nav); after, the console's own ink header. */}
      {onSignIn ? <SiteNav className="sticky top-0 border-b border-hairline" /> : (
      <header className="on-ink sticky top-0 z-40 bg-ink text-white">
        <div className="flex h-14 items-center gap-4 px-5 xl:gap-8">
          {onSignIn ? (
            <Brand />
          ) : (
            <>
              <Link to="/city" className="flex h-11 items-center rounded-button">
                <Brand />
              </Link>
              <nav aria-label="Console" className="flex h-full items-stretch">
                <Link
                  to="/city"
                  activeOptions={{ exact: true }}
                  className="flex min-w-11 items-center justify-center border-b-2 border-transparent px-2 text-body-strong whitespace-nowrap text-white/70 hover:text-white data-[status=active]:border-flag-blue data-[status=active]:text-white"
                >
                  Map
                </Link>
                <Link
                  to="/city/report"
                  className="flex min-w-11 items-center justify-center border-b-2 border-transparent px-2 text-body-strong whitespace-nowrap text-white/70 hover:text-white data-[status=active]:border-flag-blue data-[status=active]:text-white"
                >
                  City Report
                </Link>
              </nav>
              {session === "signed-in" ? <CitySwitcher /> : null}
              {session === "signed-in" ? (
                <div className="ml-auto flex items-center gap-2">
                  {/* Back to the rest of the site (the console keeps its own header, not the site nav). */}
                  <nav aria-label="Site" className="flex items-center xl:mr-2">
                    <Link to="/" className="inline-flex h-11 items-center rounded-button px-2 text-body whitespace-nowrap text-white/80 hover:bg-ink-2 hover:text-white">
                      About
                    </Link>
                    <Link to="/resident" className="inline-flex h-11 items-center rounded-button px-2 text-body whitespace-nowrap text-white/80 hover:bg-ink-2 hover:text-white">
                      Residents
                    </Link>
                  </nav>
                  <span className="inline-flex h-8 items-center gap-2 rounded-button bg-ink-2 px-3 text-body-strong whitespace-nowrap">
                    <span aria-hidden="true" className="size-2 rounded-full bg-flag-blue" />
                    City of Chicago<span className="hidden xl:inline"> · Department staff</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      signOut();
                      void navigate({ to: "/city/sign-in" });
                    }}
                    className="inline-flex h-11 items-center gap-1.5 rounded-button px-3 text-body whitespace-nowrap text-white/80 hover:bg-ink-2 hover:text-white"
                  >
                    <LogOut className="size-4" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              ) : null}
            </>
          )}
        </div>
      </header>
      )}
      {onSignIn ? null : (
        <p className="flex items-center gap-2 border-b border-hairline bg-sky px-5 py-2 text-caption font-semibold text-ink lg:hidden" role="note">
          <Monitor className="size-4 text-lake" aria-hidden="true" />
          The Government Console is built for desktop
        </p>
      )}
      {showConsole ? (
        // Desktop website: 1440×900 primary, usable at 1024. Narrower windows scroll sideways
        // instead of squeezing the console (SPEC §3, "Form factors").
        onSignIn ? (
          <Outlet />
        ) : (
          <div className="overflow-x-auto">
            <div className="min-w-[1024px]">
              <Outlet />
            </div>
          </div>
        )
      ) : (
        <div className="h-[calc(100dvh-3.5rem)]" aria-busy="true" />
      )}
    </div>
  );
}
