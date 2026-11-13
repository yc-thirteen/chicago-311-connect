import { motion, useReducedMotion } from "motion/react";

/** The "Sent" check: circle fills, then the check stroke draws (DESIGN §5 #9, 500 ms). */
export function SentCheck({ size = 88 }: { size?: number }) {
  const reduce = useReducedMotion();
  return (
    <svg width={size} height={size} viewBox="0 0 88 88" aria-hidden="true">
      <motion.circle
        cx="44"
        cy="44"
        r="44"
        className="fill-fixed-green"
        initial={reduce ? false : { scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 22 }}
        style={{ transformOrigin: "44px 44px" }}
      />
      <motion.path
        d="M27 45l11 11 23-24"
        fill="none"
        stroke="var(--ink)"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={reduce ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.15, duration: 0.5, ease: "easeOut" }}
      />
    </svg>
  );
}
