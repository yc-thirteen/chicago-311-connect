import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useRouterState } from "@tanstack/react-router";
import { BatteryFull, Signal, Wifi } from "lucide-react";
import { PhoneFrameContext } from "@/lib/phone-frame";
import { ChicagoStar } from "./ChicagoStar";
import { ImpactFlow } from "./ImpactFlow";
import { SiteNav } from "@/components/site/SiteNav";

/**
 * The phone frame is for wide, tall-enough screens with a mouse (desktop demo). iPads, phone
 * landscape and short windows get the app full-screen instead (QA: 768–1023 px and 844×390
 * didn't fit). Keep in sync with the Tailwind variant
 * [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)] used in the resident files.
 */
const FRAME_QUERY = "(min-width: 1024px) and (min-height: 600px) and (pointer: fine)";
/** Bezel outer size: 390×844 screen + 12 px bezel on each side. */
const FRAME_W = 414;
const FRAME_H = 868;
/** Height of the site nav above the frame (desktop only). */
const NAV_H = 56;
const SEEN_KEY = "fix311.impactFlowSeen";

/** Home routes get the one-line top bar; the report flow and tracker draw their own. */
function isHome(pathname: string) {
  return pathname === "/resident" || pathname === "/resident/";
}

/**
 * ImpactFlow plays once per session (DESIGN §5 #1). The server (and later visits) render its
 * final state, so nothing sits dimmed before hydration; a first visit remounts it to play.
 */
function useFirstVisit() {
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (sessionStorage.getItem(SEEN_KEY)) return;
    sessionStorage.setItem(SEEN_KEY, "1");
    setPlay(true);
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
    const fit = () => setScale(Math.min(1, (window.innerHeight - 40 - NAV_H) / FRAME_H));
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  return scale;
}

/** A minimal status bar so the frame reads as a phone; the dynamic island sits in its center. */
function StatusBar() {
  return (
    <div className="hidden h-11 shrink-0 items-center justify-between px-7 text-[15px] font-semibold text-ink [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:flex" aria-hidden="true">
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
    <aside className="relative hidden w-[360px] shrink-0 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:block lg:w-[440px] xl:w-[540px]" aria-labelledby="hero-h">
      {/* 2–3 lines: the panel widens with the window so the headline doesn't stack into 4 short lines. */}
      <h1 id="hero-h" className="max-w-[22ch] text-display text-balance text-ink">
        See a street problem? Snap a photo. We'll get it to 311.
      </h1>
      <p className="mt-4 max-w-[30ch] text-title-2 font-normal text-steel">Then follow it with your neighbors until it's fixed.</p>

      <ImpactFlow key={play ? "play" : "still"} compact play={play} className="mt-9 max-w-[380px]" />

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
 * The resident app's shell (SPEC §3). Phones: the app full-screen with its own header, no site nav.
 * Desktop: the site nav on top, the app inside a 390×844 phone frame as the hero, a side panel.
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
      <div className="theme-resident relative min-h-dvh [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:flex [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:items-center [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:justify-center [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:gap-20 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:overflow-hidden [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:px-10 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:pt-[76px] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:pb-5">
        {/* Desktop: the site nav sits above the frame. Phones get the app full-screen with its own header. */}
        {/* Site nav on every screen 640 px and wider: in flow (sticky) without the frame, e.g. the Lovable
            preview pane or a short laptop window; pinned above the frame on desktop. Phones keep the app's own header. */}
        <SiteNav className="sticky top-0 hidden border-b border-hairline sm:block [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:absolute [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:inset-x-0 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:border-b-0" />
        {/* Desktop backdrop: the two light-blue stripes of the Chicago flag, the phone sits across them like the stars. */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 hidden [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:block">
          <span className="absolute inset-x-0 top-[22%] h-[13%] bg-sky" />
          <span className="absolute inset-x-0 top-[65%] h-[13%] bg-sky" />
        </div>

        {/* Phone (scaled to fit short windows; the wrapper reserves the scaled size) */}
        <div
          className="relative [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:h-[868px] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:w-[414px] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:shrink-0"
          style={framed && scale < 1 ? { width: FRAME_W * scale, height: FRAME_H * scale } : undefined}
        >
          <div
            className="[@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:absolute [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:top-0 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:left-0 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:rounded-[56px] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:bg-ink [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:p-3 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:shadow-float"
            style={framed && scale < 1 ? { transform: `scale(${scale})`, transformOrigin: "top left" } : undefined}
          >
            <div
              ref={screenRef}
              className="relative [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:h-[844px] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:w-[390px] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:overflow-hidden [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:rounded-[44px] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:bg-background [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:[transform:translateZ(0)]"
            >
              <span aria-hidden="true" className="absolute top-2.5 left-1/2 z-[70] hidden h-[30px] w-[112px] -translate-x-1/2 rounded-full bg-black [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:block" />
              <div className="[@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:flex [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:h-full [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:flex-col">
                <StatusBar />
                <div ref={scrollRef} className="[@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:min-h-0 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:flex-1 [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:overflow-y-auto [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:overscroll-contain">
                  <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background sm:min-h-[calc(100dvh-3.5rem)] [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:min-h-full!">
                    {home ? (
                      <div className="flex min-h-12 shrink-0 items-center gap-1.5 px-4 pt-[env(safe-area-inset-top)]">
                        <Link to="/resident" aria-label="Fix311 home" className="-m-2.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full">
                          <ChicagoStar className="size-[18px] text-flag-red" />
                        </Link>
                        {/* One line at 375+ px wide (15 px ≈ 301 px of text); 14 px on narrower phones. */}
                        {/* Below 360 px it may wrap to a second line rather than cut off. */}
                        <p className="min-w-0 truncate py-1 text-[14px] leading-5 font-semibold text-ink max-[359px]:line-clamp-2 max-[359px]:whitespace-normal min-[375px]:text-[15px]">
                          Snap a street problem. We'll file it with 311.
                        </p>
                      </div>
                    ) : null}
                    {children}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <HeroPanel play={play} />

      </div>
    </PhoneFrameContext.Provider>
  );
}
