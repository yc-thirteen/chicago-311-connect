import { motion, useReducedMotion } from "motion/react";
import { CheckCheck, Landmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { NEIGHBORS } from "@/lib/demo-content";
import { Avatar } from "./NeighborStack";

const STEPS = ["One report", "Neighbors join", "City acts", "Fixed together"];

/**
 * The resident home's one orchestrated moment (desktop hero panel) (DESIGN §5 #1). A real sequence, so step numbers
 * are allowed. Purely decorative for interaction: pointer-events none, never blocks anything.
 * 4 steps × 400 ms with 200 ms gaps ≈ 2.4 s. Reduced motion renders the final state.
 */
export function ImpactFlow({
  play = true,
  compact = false,
  className,
}: {
  play?: boolean | undefined;
  /** Smaller nodes and no step numbers, for the desktop hero panel. */
  compact?: boolean | undefined;
  className?: string | undefined;
}) {
  const node = compact ? 40 : 48; // circle size
  const small = compact ? 30 : 30; // avatar size in step 2 (legible initials at both sizes)
  const overlap = compact ? 6 : 6;
  const crowd = compact ? 2 : 3; // the compact row has room for two faces, not three
  // Step 2 is a group of overlapping avatars, wider than one node: inset connectors by
  // each neighbor's own half-width so no line runs under an avatar.
  const halfW = (i: number) => (i === 1 ? (small * crowd - overlap * (crowd - 1)) / 2 : node / 2);
  const reduce = useReducedMotion();
  const still = reduce || !play;
  const at = (i: number) => (still ? { duration: 0 } : { delay: i * 0.6, duration: 0.4, ease: "easeOut" as const });
  const on = { opacity: 1, scale: 1 };
  const off = { opacity: 0.25, scale: 0.92 };

  return (
    <ol className={cn("pointer-events-none grid grid-cols-4 select-none", className)} aria-label="How Fix311 works">
      {STEPS.map((label, i) => (
        <li key={label} className="relative flex flex-col items-center text-center">
          {i < 3 ? (
            <span
              aria-hidden="true"
              className="absolute h-0.5 rounded-full bg-hairline"
              style={{ top: node / 2 - 1, left: `calc(50% + ${halfW(i) + 6}px)`, right: `calc(-50% + ${halfW(i + 1) + 6}px)` }}
            >
              <motion.span
                className="block h-full origin-left rounded-full bg-ink/70"
                initial={{ scaleX: still ? 1 : 0 }}
                animate={{ scaleX: 1 }}
                transition={still ? { duration: 0 } : { delay: i * 0.6 + 0.4, duration: 0.2 }}
              />
            </span>
          ) : null}
          <motion.span
            initial={still ? on : off}
            animate={on}
            transition={at(i)}
            className="relative flex items-center justify-center"
            style={{ height: node }}
          >
            {i === 0 ? <Avatar person={NEIGHBORS[0]!} size={node} /> : null}
            {i === 1 ? (
              // Three 30 px avatars overlapping 6 px (78 px total): every initial stays fully visible.
              <span className="flex items-center justify-center">
                {NEIGHBORS.slice(1, 1 + crowd).map((p, j) => (
                  <motion.span
                    key={p.id}
                    // Later avatars stack on top: the newest neighbor (marigold ring) is fully visible.
                    style={{ marginLeft: j ? -overlap : 0, zIndex: j + 1 }}
                    className="relative"
                    initial={still ? { scale: 1 } : { scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={still ? { duration: 0 } : { delay: 0.6 + j * 0.08, type: "spring", stiffness: 500, damping: 22 }}
                  >
                    <Avatar person={p} size={small} ring={j === crowd - 1} />
                  </motion.span>
                ))}
              </span>
            ) : null}
            {i === 2 ? (
              <span className="inline-flex items-center justify-center rounded-full bg-lake text-white" style={{ width: node, height: node }}>
                <Landmark className={compact ? "size-4" : "size-5"} aria-hidden="true" />
              </span>
            ) : null}
            {i === 3 ? (
              <span className="inline-flex items-center justify-center rounded-full bg-fixed-green text-ink" style={{ width: node, height: node }}>
                <CheckCheck className={compact ? "size-5" : "size-6"} strokeWidth={2.5} aria-hidden="true" />
              </span>
            ) : null}
          </motion.span>
          <motion.span initial={still ? on : { opacity: 0.25 }} animate={{ opacity: 1 }} transition={at(i)} className={compact ? "mt-2 px-0.5" : "mt-2.5 px-1"}>
            {compact ? null : <span className="block text-caption font-semibold text-steel">{i + 1}</span>}
            <span className="block text-caption leading-tight font-semibold text-ink">{label}</span>
          </motion.span>
        </li>
      ))}
    </ol>
  );
}
