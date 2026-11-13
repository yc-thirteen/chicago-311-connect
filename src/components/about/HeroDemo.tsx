import { useCallback, useEffect, useRef, useState, type FocusEvent, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The hero phone plays a walkthrough of the real resident app: 8 screens captured at 2x
 * (780×1688 WebP, public/about/demo/), grouped into 7 captioned steps, about 20 s per loop.
 * This is the hero's one orchestrated motion moment.
 */
type Tap = { x: number; y: number };
type DemoFrame = {
  src: string;
  /** Index into DEMO_STEPS. */
  step: number;
  /** How long the frame stays up while playing. */
  ms: number;
  /** Where the next tap lands, as a fraction of the screen (the button that leads to the next frame). */
  tap?: Tap;
  /** "push" = a new screen slides in; "fade" = the same screen changes in place. */
  enter: "push" | "fade";
};

const DEMO_STEPS = [
  "See what's broken near you",
  "Snap a photo of the problem",
  "AI fills in the 311 request",
  "Already reported? Add your +1",
  "One tap and you're on it",
  "The City answers in the open",
  "Say if it's really fixed",
] as const;

const D = "/about/demo/";
const DEMO_FRAMES: DemoFrame[] = [
  { src: `${D}01-home.webp`, step: 0, ms: 3000, tap: { x: 0.5, y: 0.879 }, enter: "fade" },
  { src: `${D}02-snap.webp`, step: 1, ms: 2800, tap: { x: 0.185, y: 0.645 }, enter: "push" },
  { src: `${D}03-ai-a.webp`, step: 2, ms: 1100, enter: "push" },
  { src: `${D}04-ai-b.webp`, step: 2, ms: 1100, enter: "fade" },
  { src: `${D}05-filled.webp`, step: 3, ms: 2700, tap: { x: 0.5, y: 0.948 }, enter: "fade" },
  { src: `${D}06-sent.webp`, step: 4, ms: 2600, tap: { x: 0.5, y: 0.863 }, enter: "push" },
  { src: `${D}07-thread.webp`, step: 5, ms: 3400, enter: "push" },
  { src: `${D}08-verify.webp`, step: 6, ms: 3000, enter: "fade" },
];

const DEMO_ALT =
  "Demo of the Fix311 resident app: the home map of reported street problems near you; tap Report a problem; pick a pothole photo; AI fills in the 311 request; neighbors already reported it, so you add your +1; you're on it with them; the City of Chicago answers in the report's public thread; you say if it's really fixed.";

type Status = "idle" | "ok" | "failed";
type Layer = { idx: number | null; z: number; shown: boolean };
const EASE = [0.22, 1, 0.36, 1] as const;

export function HeroDemo({
  fallback,
  className,
}: {
  /** Shown instead when the first frame can't load (the static hero screenshot). */
  fallback: ReactNode;
  className?: string | undefined;
}) {
  const frames = DEMO_FRAMES;
  const n = frames.length;
  const reduce = useReducedMotion();
  const [mounted, setMounted] = useState(false);
  // cur = the frame being shown. Two persistent <img> layers ping-pong: the incoming frame
  // loads into the hidden layer, decodes, then fades in on top. No element is ever swapped out
  // under the viewer, so there is no blank or flash between frames.
  const [cur, setCur] = useState(0);
  const [layers, setLayers] = useState<[Layer, Layer]>([
    { idx: 0, z: 1, shown: true },
    { idx: null, z: 0, shown: false },
  ]);
  const [status, setStatus] = useState<Status[]>(() => frames.map(() => "idle"));
  // null = the default (autoplay unless the user prefers reduced motion); true/false = user's choice.
  const [wantPlay, setWantPlay] = useState<boolean | null>(null);
  const [hover, setHover] = useState(false);
  const [kbdFocus, setKbdFocus] = useState(false);
  const [inView, setInView] = useState(false);
  // Screen readers hear only what answers the user's own action, never the autoplay.
  const [announce, setAnnounce] = useState("");
  const root = useRef<HTMLElement>(null);
  const imgs = useRef<(HTMLImageElement | null)[]>([null, null]);
  const started = useRef<Set<number>>(new Set([0]));

  const mark = useCallback((i: number, s: Status) => {
    setStatus((prev) => (prev[i] === s ? prev : prev.map((v, j) => (j === i ? s : v))));
  }, []);

  const load = useCallback(
    (i: number) => {
      if (started.current.has(i)) return;
      started.current.add(i);
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        // Decode off the main path so the crossfade never stutters on a fresh frame.
        img.decode().then(
          () => mark(i, "ok"),
          () => mark(i, "ok"),
        );
      };
      img.onerror = () => mark(i, "failed");
      img.src = frames[i]!.src;
    },
    [frames, mark],
  );

  useEffect(() => setMounted(true), []);

  // The first frame is server-rendered: it may have loaded (or failed) before hydration.
  useEffect(() => {
    const el = imgs.current[0];
    if (!el || !el.complete) return;
    if (el.naturalWidth > 0) {
      mark(0, "ok");
      return;
    }
    const probe = new Image();
    probe.onload = () => mark(0, "ok");
    probe.onerror = () => mark(0, "failed");
    probe.src = frames[0]!.src;
  }, [frames, mark]);

  // Only play (and fetch the rest) while the phone is on screen. Hidden below lg, so phones
  // never download frames 2+.
  useEffect(() => {
    const el = root.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => setInView(!!e?.isIntersecting), {
      threshold: 0.2,
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Frames 2+ load in idle time once frame 1 is visible.
  const firstOk = status[0] === "ok";
  useEffect(() => {
    if (!firstOk || !inView) return;
    const go = () => frames.forEach((_, i) => load(i));
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(go, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const t = setTimeout(go, 600);
    return () => clearTimeout(t);
  }, [firstOk, inView, frames, load]);

  const reduced = mounted && !!reduce;
  const playing = wantPlay ?? !reduced;
  const running = mounted && playing && firstOk && inView && !hover && !kbdFocus;

  const go = useCallback((i: number) => {
    setCur(i);
    setLayers((ls) => {
      const front = ls[0].z > ls[1].z ? 0 : 1;
      if (ls[front].idx === i) return ls;
      const back = front === 0 ? 1 : 0;
      const out: [Layer, Layer] = [ls[0], ls[1]];
      // The old front stays fully visible underneath; the incoming frame waits invisible on top.
      out[front] = { ...ls[front], z: 1 };
      out[back] = { idx: i, z: 2, shown: false };
      return out;
    });
  }, []);

  /** The incoming layer's image is ready: decode it, then fade it in. */
  const reveal = (which: 0 | 1, img: HTMLImageElement) => {
    const idx = layers[which].idx;
    if (idx === 0) mark(0, "ok");
    const show = () =>
      setLayers((ls) => {
        if (ls[which].idx !== idx || ls[which].shown) return ls;
        const out: [Layer, Layer] = [ls[0], ls[1]];
        out[which] = { ...ls[which], shown: true };
        return out;
      });
    img.decode().then(show, show);
  };

  // Same src as before (e.g. jumping back a step) fires no load event: reveal it here.
  useEffect(() => {
    layers.forEach((l, which) => {
      const el = imgs.current[which];
      if (l.idx !== null && !l.shown && el?.complete && el.naturalWidth > 0)
        reveal(which as 0 | 1, el);
    });
  });

  // Next playable frame (skips any that failed to load).
  let next = cur;
  for (let k = 1; k <= n; k++) {
    const j = (cur + k) % n;
    if (status[j] !== "failed") {
      next = j;
      break;
    }
  }
  const nextReady = status[next] === "ok";
  useEffect(() => {
    if (!running || next === cur || !nextReady) return;
    const t = setTimeout(() => go(next), frames[cur]!.ms);
    return () => clearTimeout(t);
  }, [running, cur, next, nextReady, frames, go]);

  const steps = DEMO_STEPS.map((caption, i) => ({
    caption,
    frame: frames.findIndex((f) => f.step === i && status[frames.indexOf(f)] !== "failed"),
  })).filter((s) => s.frame >= 0);
  const step = frames[cur]!.step;
  const stepPos = Math.max(
    0,
    steps.findIndex((s) => frames[s.frame]!.step === step),
  );

  const jump = (k: number) => {
    const s = steps[k];
    if (!s) return;
    load(s.frame);
    go(s.frame);
    setAnnounce(`Step ${k + 1} of ${steps.length}: ${s.caption}`);
  };

  const toggle = () => {
    const nextPlay = !playing;
    setWantPlay(nextPlay);
    setAnnounce(nextPlay ? "Demo playing" : "Demo paused");
  };

  // Keyboard focus on the step dots pauses; a mouse click on a dot keeps the demo going.
  const onRailFocus = (e: FocusEvent<HTMLElement>) => {
    if (e.target instanceof HTMLElement && e.target.matches(":focus-visible")) setKbdFocus(true);
  };
  const onRailBlur = (e: FocusEvent<HTMLElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setKbdFocus(false);
  };

  if (status[0] === "failed") return <>{fallback}</>;

  const frame = frames[cur]!;

  return (
    <figure ref={root} className={cn("relative m-0", className)}>
      {/* The caption sits above the phone, in the hero's top padding, so the phone keeps its place. */}
      <div className="relative mb-2 flex min-h-11 items-center">
        <button
          type="button"
          onClick={toggle}
          aria-label={playing ? "Pause demo" : "Play demo"}
          className="absolute top-0 right-full mr-2.5 grid size-11 place-items-center rounded-full text-ink outline-none hover:bg-ink/5 focus-visible:ring-2 focus-visible:ring-ring"
        >
          {playing ? (
            <Pause className="size-4" fill="currentColor" />
          ) : (
            <Play className="size-4" fill="currentColor" />
          )}
        </button>
        <figcaption className="min-w-0 flex-1 overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={step}
              className="block truncate text-body-strong text-ink"
              initial={reduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE }}
            >
              {DEMO_STEPS[step]}
            </motion.span>
          </AnimatePresence>
        </figcaption>
      </div>
      <div className="relative">
        {/* Same quiet ink bezel as the About screenshots (Screenshot.tsx, phone aspect). */}
        <div
          className="relative w-full overflow-hidden rounded-[28px] border-[5px] border-ink bg-ink"
          onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
          onPointerLeave={() => setHover(false)}
        >
          <div
            role="img"
            aria-label={DEMO_ALT}
            className="relative w-full overflow-hidden rounded-[23px] bg-muted"
            style={{ aspectRatio: "390 / 844" }}
          >
            {layers.map((l, which) =>
              l.idx === null ? null : (
                <motion.img
                  key={which}
                  ref={(el) => {
                    imgs.current[which] = el;
                  }}
                  src={frames[l.idx]!.src}
                  alt=""
                  loading="eager"
                  decoding="async"
                  style={{ zIndex: l.z }}
                  initial={false}
                  animate={
                    l.shown
                      ? { opacity: 1, x: 0 }
                      : { opacity: 0, x: frames[l.idx]!.enter === "push" && !reduced ? "7%" : 0 }
                  }
                  transition={
                    l.shown && !reduced
                      ? { duration: frames[l.idx]!.enter === "push" ? 0.45 : 0.35, ease: EASE }
                      : { duration: 0 }
                  }
                  onLoad={(e) => reveal(which as 0 | 1, e.currentTarget)}
                  onError={() => {
                    if (l.idx !== null) mark(l.idx, "failed");
                  }}
                  className="absolute inset-0 size-full object-cover object-top"
                />
              ),
            )}
            <AnimatePresence>
              {running && !reduced && frame.tap ? (
                <TapDot
                  key={`tap-${cur}`}
                  tap={frame.tap}
                  delay={Math.max(0, frame.ms - 900) / 1000}
                />
              ) : null}
            </AnimatePresence>
          </div>
        </div>

        {/* Step dots: a rail in the gutter left of the phone. */}
        <div
          role="group"
          aria-label="Demo steps"
          onFocus={onRailFocus}
          onBlur={onRailBlur}
          className="absolute top-1/2 right-full mr-2.5 flex -translate-y-1/2 flex-col"
        >
          {steps.map((s, k) => {
            const active = k === stepPos;
            return (
              <button
                key={s.caption}
                type="button"
                onClick={() => jump(k)}
                aria-label={`Step ${k + 1} of ${steps.length}: ${s.caption}`}
                aria-current={active ? "step" : undefined}
                className="group grid size-11 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "block w-2 rounded-full transition-[height,background-color] duration-200",
                    active ? "h-5 bg-lake" : "h-2 bg-steel/35 group-hover:bg-steel/70",
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
    </figure>
  );
}

/** A soft fingertip: appears, presses, ripples, just before the frame advances. */
function TapDot({ tap, delay }: { tap: Tap; delay: number }) {
  return (
    <motion.span
      aria-hidden="true"
      className="pointer-events-none absolute z-10 -mt-5 -ml-5 block size-10 rounded-full bg-white/45 ring-[3px] ring-white shadow-[0_0_0_1px_rgba(20,33,61,0.3),0_4px_16px_rgba(20,33,61,0.4)]"
      style={{ left: `${tap.x * 100}%`, top: `${tap.y * 100}%` }}
      initial={{ opacity: 0, scale: 0.6 }}
      animate={{ opacity: [0, 1, 1, 1], scale: [0.6, 1, 0.82, 1] }}
      exit={{ opacity: 0, transition: { duration: 0.15 } }}
      transition={{ delay, duration: 0.75, times: [0, 0.35, 0.6, 1], ease: "easeOut" }}
    >
      <motion.span
        className="absolute inset-0 rounded-full ring-2 ring-white"
        initial={{ opacity: 0, scale: 1 }}
        animate={{ opacity: [0, 0.8, 0], scale: [1, 1, 2] }}
        transition={{ delay: delay + 0.45, duration: 0.55, times: [0, 0.05, 1], ease: "easeOut" }}
      />
    </motion.span>
  );
}
