import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePhoneFrame } from "@/lib/phone-frame";
import { PHOTOS, type DemoPhotoKey } from "@/lib/demo-content";

/**
 * The small sheet behind "Still broken" / "It's fixed" (hazards: "Still icy" / "Cleared"):
 * back the vote with a photo, the demo photo, or nothing ("No photo").
 *
 * Built with motion, not a Radix dialog: Radix sets pointer-events: none on <body> and hides the
 * rest of the page from screen readers, which breaks the desktop phone frame. Instead it portals
 * into the frame's screen (PhoneFrameContext; the screen has a transform, so `fixed` resolves to
 * it) or into <body> on phones. Escape and × close it, focus moves in and comes back, Tab stays
 * inside while it's open.
 */
export function VerifyConfirmSheet({
  open,
  title,
  demoPhoto,
  onClose,
  onTakePhoto,
  onDemoPhoto,
  onNoPhoto,
}: {
  open: boolean;
  /** The vote, as the button said it: "Still broken", "It's fixed", "Still icy", "Cleared". */
  title: string;
  /** The demo photo "Use demo photo" sends (shown as a thumbnail). */
  demoPhoto: DemoPhotoKey;
  onClose: () => void;
  onTakePhoto: () => void;
  onDemoPhoto: () => void;
  onNoPhoto: () => void;
}) {
  const frame = usePhoneFrame();
  const reduce = useReducedMotion();
  const titleId = useId();
  const descId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const firstAction = useRef<HTMLButtonElement>(null);
  const returnTo = useRef<HTMLElement | null>(null);
  // Portals need the DOM: only after mount (SSR renders nothing here).
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    returnTo.current = document.activeElement as HTMLElement | null;
    const t = requestAnimationFrame(() => firstAction.current?.focus({ preventScroll: true }));
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel.current) return;
      const items = [...panel.current.querySelectorAll<HTMLElement>("button:not([disabled])")];
      if (!items.length) return;
      const first = items[0]!;
      const last = items[items.length - 1]!;
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!panel.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };
    // Capture phase: runs before the marker sheet's own Escape handler.
    document.addEventListener("keydown", onKey, true);
    return () => {
      cancelAnimationFrame(t);
      document.removeEventListener("keydown", onKey, true);
      const back = returnTo.current;
      if (back && document.contains(back)) requestAnimationFrame(() => back.focus({ preventScroll: true }));
    };
  }, [open, onClose]);

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="verify-confirm"
          className="fixed inset-0 z-[60] flex items-end justify-center"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.18 }}
        >
          {/* Scrim: tap outside to cancel. Not a focus stop. */}
          <div aria-hidden="true" className="absolute inset-0 bg-ink/35" onClick={onClose} />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={descId}
            initial={reduce ? false : { y: "100%" }}
            animate={{ y: 0 }}
            exit={reduce ? { opacity: 0 } : { y: "100%" }}
            transition={reduce ? { duration: 0 } : { type: "spring", stiffness: 420, damping: 40 }}
            className="relative w-full max-w-[480px] rounded-t-sheet bg-card px-4 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-float"
          >
            <div aria-hidden="true" className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-hairline" />
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1 pt-1.5">
                <h2 id={titleId} className="text-title-2 text-ink">
                  {title}
                </h2>
                <p id={descId} className="mt-0.5 text-body text-steel">
                  Add a photo so neighbors and your ward can see
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close"
                className="-mr-1.5 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-steel hover:bg-muted"
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>

            <div className="mt-4 grid gap-2">
              <Button ref={firstAction} size="lg" onClick={onTakePhoto}>
                <Camera aria-hidden="true" />
                Take photo
              </Button>
              <Button size="lg" variant="outline" onClick={onDemoPhoto} className="justify-start gap-3 pl-2">
                <img
                  src={PHOTOS[demoPhoto].src}
                  alt=""
                  className="size-10 shrink-0 rounded-full object-cover"
                  width={40}
                  height={40}
                />
                <span className="min-w-0 flex-1 text-left">Use demo photo</span>
                <span className="inline-flex h-5 items-center rounded-chip bg-muted px-1.5 text-[11px] leading-none font-semibold text-[#46546A]">
                  Demo
                </span>
              </Button>
              <Button variant="ghost" className="h-12 w-full text-lake" onClick={onNoPhoto}>
                Confirm without photo
              </Button>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    frame ?? document.body,
  );
}
