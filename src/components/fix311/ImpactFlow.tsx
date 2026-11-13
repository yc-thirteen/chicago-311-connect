import { motion, useReducedMotion } from "motion/react";
import { CheckCheck, Landmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { NEIGHBORS } from "@/lib/demo-content";
import { Avatar } from "./NeighborStack";

const STEPS = ["One report", "Neighbors join", "Ward acts", "Fixed together"];

/**
 * The landing page's one orchestrated moment (DESIGN §5 #1). A real sequence, so step numbers
 * are allowed. Purely decorative for interaction: pointer-events none, never covers the doors.
 * 4 steps × 400 ms with 200 ms gaps ≈ 2.4 s. Reduced motion renders the final state.
 */
export function ImpactFlow({ play = true, className }: { play?: boolean | undefined; className?: string | undefined }) {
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
            <span aria-hidden="true" className="absolute top-6 left-[calc(50%+28px)] right-[calc(-50%+28px)] h-0.5 rounded-full bg-hairline">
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
            className="relative flex h-12 items-center justify-center"
          >
            {i === 0 ? <Avatar person={NEIGHBORS[0]!} size={48} /> : null}
            {i === 1 ? (
              // Three 30 px avatars overlapping 6 px (78 px total): every initial stays fully visible.
              <span className="flex items-center justify-center">
                {NEIGHBORS.slice(1, 4).map((p, j) => (
                  <motion.span
                    key={p.id}
                    style={{ marginLeft: j ? -6 : 0, zIndex: 3 - j }}
                    className="relative"
                    initial={still ? { scale: 1 } : { scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={still ? { duration: 0 } : { delay: 0.6 + j * 0.08, type: "spring", stiffness: 500, damping: 22 }}
                  >
                    <Avatar person={p} size={30} ring={j === 2} />
                  </motion.span>
                ))}
              </span>
            ) : null}
            {i === 2 ? (
              <span className="inline-flex size-12 items-center justify-center rounded-full bg-lake text-white">
                <Landmark className="size-5" aria-hidden="true" />
              </span>
            ) : null}
            {i === 3 ? (
              <span className="inline-flex size-12 items-center justify-center rounded-full bg-fixed-green text-ink">
                <CheckCheck className="size-6" strokeWidth={2.5} aria-hidden="true" />
              </span>
            ) : null}
          </motion.span>
          <motion.span initial={still ? on : { opacity: 0.25 }} animate={{ opacity: 1 }} transition={at(i)} className="mt-2.5 px-1">
            <span className="block text-caption font-semibold text-steel">{i + 1}</span>
            <span className="block text-caption leading-tight font-semibold text-ink">{label}</span>
          </motion.span>
        </li>
      ))}
    </ol>
  );
}
