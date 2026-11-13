import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, Outlet, useRouterState } from "@tanstack/react-router";
import { BatteryFull, Mic, Signal, Smartphone, Wifi } from "lucide-react";
import { PhoneFrameContext } from "@/lib/phone-frame";
import { ChicagoStar } from "@/components/fix311/ChicagoStar";

export const Route = createFileRoute("/resident")({
  component: Layout,
});

const FRAME_QUERY = "(min-width: 768px)";

/**
 * Desktop only: the side panel next to the phone frame (SPEC §3, "Form factors").
 * The QR is a static SVG generated for PUBLISHED_URL + "/resident" (src/lib/config.ts).
 */
function SidePanel() {
  return (
    <aside className="hidden w-[300px] shrink-0 md:block" aria-label="About the mobile app">
      <p className="flex items-center gap-1.5 text-title-2 text-ink">
        <ChicagoStar className="size-5 text-flag-red" />
        Fix311
      </p>
      <h1 className="mt-4 text-title-1 text-ink">Fix311 for residents</h1>
      <p className="mt-1 flex items-center gap-1.5 text-body text-steel">
        <Smartphone className="size-4" aria-hidden="true" />
        Mobile app. Install it from your browser.
      </p>
      <figure className="mt-6 w-[168px]">
        <img src="/qr-resident.svg" alt="QR code that opens Fix311 on your phone" className="size-[168px] rounded-tile bg-white p-2 ring-1 ring-hairline" />
        <figcaption className="mt-2 text-caption font-semibold text-ink">Open on your phone</figcaption>
      </figure>
      <p className="mt-6 flex items-start gap-2 rounded-card bg-sky px-3.5 py-3 text-body text-ink">
        <Mic className="mt-0.5 size-4 shrink-0 text-lake" aria-hidden="true" />
        Driving? Say "Hey Siri, report a road hazard".
      </p>
    </aside>
  );
}

/** A minimal status bar so the frame reads as a phone; the dynamic island sits in its center. */
function StatusBar() {
  return (
    <div className="hidden h-11 shrink-0 items-center justify-between px-7 text-[15px] font-semibold text-ink md:flex" aria-hidden="true">
      <span>9:41</span>
      <span className="flex items-center gap-1">
        <Signal className="size-4" />
        <Wifi className="size-4" />
        <BatteryFull className="size-5" />
      </span>
    </div>
  );
}

// "Fix311" for residents: a separate platform from the ward console, with no link to it (SPEC §3).
// Phones (< 768 px): full screen, no frame. Desktop (≥ 768 px): the app runs inside a 390×844
// phone frame. The frame's screen has `transform`, so position:fixed children (the Report
// button, the report flow's bottom bar) resolve to the screen, not the page; vaul drawers portal
// into it through PhoneFrameContext. The report flow draws its own top bar, so the header hides there.
function Layout() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const inFlow = pathname.startsWith("/resident/report");
  const screenRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<HTMLElement | null>(null);

  useEffect(() => {
    const mq = window.matchMedia(FRAME_QUERY);
    const sync = () => setFrame(mq.matches ? screenRef.current : null);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Inside the frame the page doesn't scroll, the screen does: reset it on navigation.
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <PhoneFrameContext.Provider value={frame}>
      <div className="theme-resident min-h-dvh md:flex md:items-center md:justify-center md:gap-16 md:px-8 md:py-4">
        {/* Bezel (desktop only) */}
        <div className="md:relative md:shrink-0 md:rounded-[56px] md:bg-ink md:p-3 md:shadow-float">
          <div
            ref={screenRef}
            className="relative md:h-[844px] md:w-[390px] md:overflow-hidden md:rounded-[44px] md:bg-background md:[transform:translateZ(0)]"
          >
            <span aria-hidden="true" className="absolute top-2.5 left-1/2 z-[70] hidden h-[30px] w-[112px] -translate-x-1/2 rounded-full bg-black md:block" />
            <div className="md:flex md:h-full md:flex-col">
              <StatusBar />
              <div ref={scrollRef} className="md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain">
                <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background md:min-h-full">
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
            </div>
          </div>
        </div>
        <SidePanel />
      </div>
    </PhoneFrameContext.Provider>
  );
}
