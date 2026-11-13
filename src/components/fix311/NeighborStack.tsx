import { AnimatePresence, motion } from "motion/react";
import NumberFlow from "@number-flow/react";
import { cn } from "@/lib/utils";
import type { Neighbor } from "@/lib/demo-content";

const TINT: Record<Neighbor["tint"], string> = {
  marigold: "bg-marigold-tint text-marigold-ink",
  sky: "bg-sky text-lake",
  green: "bg-green-tint text-green-ink",
};

function initials(name: string) {
  return name
    .replace(/\./g, "")
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

export function Avatar({ person, size = 32, ring, className }: { person: Neighbor; size?: number; ring?: boolean; className?: string }) {
  return (
    <span
      title={person.name}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-bold ring-2 ring-white",
        TINT[person.tint],
        ring && "ring-marigold",
        className,
      )}
    >
      <span aria-hidden="true">{person.id === "you" ? "You" : initials(person.name)}</span>
      <span className="sr-only">{person.name}</span>
    </span>
  );
}

/** Overlapping avatars + one sentence. The newest person gets the marigold ring. */
export function NeighborStack({
  people,
  total,
  max = 5,
  size = 32,
  sentence = true,
  className,
}: {
  people: Neighbor[];
  total?: number;
  max?: number;
  size?: number;
  sentence?: boolean;
  className?: string;
}) {
  const count = total ?? people.length;
  const shown = people.slice(-max);
  const extra = count - shown.length;
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <div className="flex shrink-0 items-center" style={{ paddingLeft: size * 0.2 }}>
        <AnimatePresence initial={false}>
          {shown.map((p, i) => (
            <motion.span
              key={p.id}
              layout
              initial={{ opacity: 0, x: -10, scale: 0.8 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              style={{ marginLeft: -size * 0.2, zIndex: shown.length - i }}
              className="relative"
            >
              <Avatar person={p} size={size} ring={i === shown.length - 1} />
            </motion.span>
          ))}
        </AnimatePresence>
        {extra > 0 ? (
          <span
            style={{ width: size, height: size, marginLeft: -size * 0.2, fontSize: Math.round(size * 0.34) }}
            className="relative z-0 inline-flex items-center justify-center rounded-full bg-white font-bold text-ink ring-2 ring-white"
          >
            +{extra}
          </span>
        ) : null}
      </div>
      {sentence ? (
        <p className="text-body-strong leading-tight text-balance text-ink">
          <NumberFlow value={count} locales="en-US" /> neighbors are on this with you
        </p>
      ) : null}
    </div>
  );
}
