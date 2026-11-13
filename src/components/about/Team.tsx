import type { TeamMember } from "@/content/about";
import { cn } from "@/lib/utils";
import { Section, initialsOf } from "./primitives";

/** Until the team fills about.ts, show the slots so the layout is visible. */
const PLACEHOLDERS: TeamMember[] = Array.from({ length: 4 }, () => ({
  name: "[Name]",
  role: "[role]",
  line: "[one line]",
}));

/** Initials fallback (same tints as the app's neighbor avatars) when a member has no photo. */
const TINTS = [
  "bg-marigold-tint text-marigold-ink",
  "bg-sky text-lake",
  "bg-green-tint text-green-ink",
];

export function Team({ members }: { members: TeamMember[] }) {
  const people = members.length ? members : PLACEHOLDERS;
  return (
    <Section id="team" title="Team" dek="Built at Booth Hacks 2026 in Hyde Park.">
      <ul className="grid grid-cols-1 gap-x-8 gap-y-8 min-[480px]:grid-cols-2 lg:grid-cols-5">
        {people.map((p, i) => {
          const initials = initialsOf(p.name);
          return (
            <li key={`${p.name}-${i}`} className="flex min-w-0 gap-4 lg:flex-col lg:gap-3">
              {p.photo ? (
                <img
                  src={p.photo}
                  alt={`${p.name}, ${p.role}`}
                  width={320}
                  height={320}
                  className="size-20 shrink-0 rounded-full object-cover ring-1 ring-hairline lg:size-28"
                  loading="lazy"
                />
              ) : (
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex size-16 shrink-0 items-center justify-center rounded-full text-[22px] font-bold",
                    initials
                      ? TINTS[i % TINTS.length]
                      : "border-2 border-dashed border-hairline bg-white text-steel",
                  )}
                >
                  {initials || "?"}
                </span>
              )}
              <div className="min-w-0">
                <p className="text-title-2 text-ink">{p.name}</p>
                <p className="text-caption text-steel">{p.role}</p>
                <p className="mt-1.5 text-body text-ink line-clamp-2">{p.line}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
