import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { BatteryFull, Signal, Wifi } from "lucide-react";
import { PhoneFrameContext } from "@/lib/phone-frame";
import { ChicagoStar } from "./ChicagoStar";
import { ImpactFlow } from "./ImpactFlow";

const FRAME_QUERY = "(min-width: 768px)";
/** Bezel outer size: 390×844 screen + 12 px bezel on each side. */
const FRAME_W = 414;
const FRAME_H = 868;
const SEEN_KEY = "fix311.impactFlowSeen";

/** Home routes get the one-line top bar; the report flow and tracker draw their own. */
function isHome(pathname: string) {
  return pathname === "/" || pathname === "/resident" || pathname === "/resident/";
}

/** ImpactFlow plays once per session (DESIGN §5 #1). Later visits render its final state. */
function useFirstVisit() {
  const [play, setPlay] = useState(true);
  useEffect(() => {
    if (sessionStorage.getItem(SEEN_KEY)) setPlay(false);
    else sessionStorage.setItem(SEEN_KEY, "1");
  }, []);
  return play;
}

/**
 * Shrinks the whole phone (bezel included) on short desktop windows so it never clips,
 * e.g. 1024×768. The layout box is sized to the scaled phone, so the side panel stays aligned.
 */
function useFrameScale() {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - 40) / FRAME_H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return scale;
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

/** Desktop only: why this app exists, and how to get it on a phone (SPEC §3). */
function HeroPanel({ play }: { play: boolean }) {
  return (
    <aside className="relative hidden w-[400px] shrink-0 md:block" aria-labelledby="hero-h">
      <p className="flex items-center gap-1.5 text-title-2 text-ink">
        <ChicagoStar className="size-5 text-flag-red" />
        Fix311
      </p>
      <h1 id="hero-h" className="mt-6 text-display text-balance text-ink">
        See a street problem? Snap a photo. We'll get it to 311.
      </h1>
      <p className="mt-4 max-w-[30ch] text-title-2 font-normal text-steel">Then follow it with your neighbors until it's fixed.</p>

      <ImpactFlow compact play={play} className="mt-9 max-w-[380px]" />

      <figure className="mt-10 flex items-center gap-4">
        <img
          src="/qr-resident.svg"
          alt="QR code that opens Fix311 on your phone"
          className="size-[112px] shrink-0 rounded-tile bg-white p-2 ring-1 ring-hairline"
        />
        <figcaption>
          <span className="block text-body-strong text-ink">Open on your phone</span>
          <span className="mt-0.5 block max-w-[24ch] text-caption text-steel">
            Point your camera at the code. Add it to your home screen.
          </span>
        </figcaption>
      </figure>
      <p className="mt-6 max-w-[34ch] text-caption text-steel">Driving? Say "Hey Siri, report a road hazard". Never tap your phone while driving.</p>
    </aside>
  );
}

/**
 * The resident app's shell (SPEC §3). Phones (< 768 px): the app full-screen, no ward link.
 * Desktop (≥ 768 px): the app runs inside a 390×844 phone frame as the hero, with a side panel.
 * The frame's screen has `transform`, so position:fixed children (the Report button, the report
 * flow's bottom bar) resolve to the screen; vaul drawers portal into it via PhoneFrameContext.
 */
export function ResidentShell({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const home = isHome(pathname);
  const screenRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<HTMLElement | null>(null);
  const scale = useFrameScale();
  const play = useFirstVisit();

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

  const framed = frame !== null;

  return (
    <PhoneFrameContext.Provider value={frame}>
      <div className="theme-resident relative min-h-dvh md:flex md:items-center md:justify-center md:gap-20 md:overflow-hidden md:px-10 md:py-5">
        {/* Desktop backdrop: the two light-blue stripes of the Chicago flag, the phone sits across them like the stars. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden md:block">
          <span className="absolute inset-x-0 top-[22%] h-[13%] bg-sky" />
          <span className="absolute inset-x-0 top-[65%] h-[13%] bg-sky" />
        </div>

        {/* Phone (scaled to fit short windows; the wrapper reserves the scaled size) */}
        <div
          className="relative md:h-[868px] md:w-[414px] md:shrink-0"
          style={framed && scale < 1 ? { width: FRAME_W * scale, height: FRAME_H * scale } : undefined}
        >
          <div
            className="md:absolute md:top-0 md:left-0 md:rounded-[56px] md:bg-ink md:p-3 md:shadow-float"
            style={framed && scale < 1 ? { transform: `scale(${scale})`, transformOrigin: "top left" } : undefined}
          >
            <div
              ref={screenRef}
              className="relative md:h-[844px] md:w-[390px] md:overflow-hidden md:rounded-[44px] md:bg-background md:[transform:translateZ(0)]"
            >
              <span aria-hidden="true" className="absolute top-2.5 left-1/2 z-[70] hidden h-[30px] w-[112px] -translate-x-1/2 rounded-full bg-black md:block" />
              <div className="md:flex md:h-full md:flex-col">
                <StatusBar />
                <div ref={scrollRef} className="md:min-h-0 md:flex-1 md:overflow-y-auto md:overscroll-contain">
                  <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background md:min-h-full">
                    {home ? (
                      <header className="flex h-12 shrink-0 items-center gap-1.5 px-4">
                        <Link to="/" aria-label="Fix311 home" className="-m-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full">
                          <ChicagoStar className="size-[18px] text-flag-red" />
                        </Link>
                        {/* One line at 375+ px wide (15 px ≈ 301 px of text); 14 px on narrower phones. */}
                        <p className="min-w-0 truncate text-[14px] leading-5 font-semibold text-ink min-[375px]:text-[15px]">
                          Snap a street problem. We'll file it with 311.
                        </p>
                      </header>
                    ) : null}
                    {children}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <HeroPanel play={play} />

        {/* Ward staff use a PC: desktop-only text link, never shown on phones. */}
        <Link
          to="/city/sign-in"
          className="absolute right-8 bottom-6 hidden min-h-11 items-center rounded-chip px-3 text-caption font-semibold text-steel underline-offset-4 hover:text-ink hover:underline md:inline-flex"
        >
          Ward office? Sign in
        </Link>
      </div>
    </PhoneFrameContext.Provider>
  );
}
