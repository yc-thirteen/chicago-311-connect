import { useState } from "react";
import { motion } from "motion/react";
import { toast } from "sonner";
import { AlertTriangle, BadgeCheck, CameraOff, CheckCheck, Ellipsis, Flag, Landmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { WARD } from "@/lib/config";
import { NEIGHBORS, type Category, type DemoPhotoKey, type Neighbor } from "@/lib/demo-content";
import { flagComment, type ThreadMessage } from "@/lib/comments-store";
import { formatThreadTime, neighborsFromJoinBody } from "@/lib/thread-rules";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { AiChip } from "../AiChip";
import { Avatar } from "../NeighborStack";
import { DemoPhoto } from "../DemoPhoto";
import { HonestyTag } from "../HonestyTag";

type Audience = "resident" | "city";

const TINTS: Neighbor["tint"][] = ["marigold", "sky", "green"];

/** Avatar person for a display name: the fictional neighbors keep their tint; others get a stable one. */
export function personFor(author: string, mine = false): Neighbor {
  const known = NEIGHBORS.find((n) => n.name === author);
  if (known) return known;
  let h = 0;
  for (const c of author) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { id: mine ? `me-${author}` : `n-${author}`, name: author, tint: TINTS[h % TINTS.length]! };
}

/** "Still broken" / "It's fixed", or the hazard wording ("Still icy" / "Cleared"). */
export function verdictLabel(verdict: "fixed" | "still_broken", category?: Category | undefined): string {
  if (category === "ice") return verdict === "fixed" ? "Cleared" : "Still icy";
  if (category === "snow") return verdict === "fixed" ? "Cleared" : "Still snowy";
  if (category === "flooding") return verdict === "fixed" ? "Cleared" : "Still flooded";
  return verdict === "fixed" ? "It's fixed" : "Still broken";
}

export function VerdictTag({ verdict, category }: { verdict: "fixed" | "still_broken"; category?: Category | undefined }) {
  const broken = verdict === "still_broken";
  const Icon = broken ? AlertTriangle : CheckCheck;
  return (
    <span
      className={cn(
        "inline-flex h-6 shrink-0 items-center gap-1 rounded-chip px-2 text-caption font-semibold",
        broken ? "bg-red-tint text-ink" : "bg-green-tint text-green-ink",
      )}
    >
      <Icon className={cn("size-3.5", broken ? "text-flag-red" : "text-green-ink")} aria-hidden="true" />
      {verdictLabel(verdict, category)}
    </span>
  );
}

function FlaggedTag() {
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-chip bg-red-tint px-1.5 text-[11px] leading-none font-semibold text-ink">
      <Flag className="size-3 text-flag-red" aria-hidden="true" />
      Flagged
    </span>
  );
}

export function OfficialTag() {
  return (
    <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-chip bg-sky px-1.5 text-[11px] leading-none font-semibold text-lake">
      <BadgeCheck className="size-3" aria-hidden="true" />
      Official
    </span>
  );
}

export function ThreadPhotos({ photos, size = "md", label }: { photos: string[]; size?: "sm" | "md"; label: string }) {
  if (!photos.length) return null;
  const box = size === "sm" ? "size-10 rounded-input" : "size-20 rounded-tile";
  return (
    <div className="mt-2 flex gap-1.5">
      {photos.map((p, i) =>
        p.startsWith("demo:") ? (
          <DemoPhoto key={i} photo={p.slice(5) as DemoPhotoKey} showLabel={false} className={box} />
        ) : (
          <img key={i} src={p} alt={`Photo from ${label}`} className={cn("object-cover", box)} />
        ),
      )}
    </div>
  );
}

/** Long comments clamp to 3 lines with "More" (cards keep to ~2 lines of body by default). */
function Body({ text, className }: { text: string; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!text) return null;
  const long = text.length > 150 || text.split("\n").length > 3;
  return (
    <div className={className}>
      <p className={cn("text-body break-words whitespace-pre-line text-ink", long && !open && "line-clamp-3")}>{text}</p>
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="-my-2 inline-flex min-h-11 items-center text-caption font-semibold text-lake"
        >
          {open ? "Less" : "More"}
        </button>
      ) : null}
    </div>
  );
}

function ReportMenu({ m }: { m: ThreadMessage }) {
  const kind = m.kind === "verification" ? "update" : "comment";
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={`More options for ${m.author}'s ${kind}`}
          className="-mt-2 -mr-2 inline-flex size-11 shrink-0 items-center justify-center rounded-full text-steel hover:bg-muted"
        >
          <Ellipsis className="size-5" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuItem
          className="min-h-11 gap-2 text-body"
          onSelect={() => {
            void flagComment(m.id);
            toast("Reported", { description: "The ward office will review it." });
          }}
        >
          <Flag className="size-4" aria-hidden="true" />
          Report {kind}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Hidden() {
  return <p className="mt-1 text-caption text-steel">Hidden while the ward office reviews it.</p>;
}

/** A neighbor's comment or verification. */
function NeighborMessage({ m, audience, category, now }: { m: ThreadMessage; audience: Audience; category?: Category | undefined; now: number }) {
  const person = personFor(m.author, m.mine);
  const hideForResident = audience === "resident" && m.flagged && !m.mine;
  const canReport = audience === "resident" && !m.mine && !m.flagged;
  const isVerify = m.kind === "verification" && m.verdict;
  return (
    <div className="min-w-0">
      <div className="flex items-start gap-2.5">
        <Avatar person={person} size={28} />
        <div className="min-w-0 flex-1">
          <p className="text-body-strong leading-tight text-ink">
            {m.mine && audience === "resident" ? `${m.author} (you)` : m.author}
            {isVerify ? <span className="font-normal text-steel"> checked it</span> : null}
          </p>
          <p className="text-caption text-steel">{formatThreadTime(m.createdAt, now)}</p>
        </div>
        {audience === "city" && m.flagged ? <FlaggedTag /> : null}
        {canReport ? <ReportMenu m={m} /> : null}
      </div>
      {hideForResident ? (
        <Hidden />
      ) : (
        <>
          {isVerify ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <VerdictTag verdict={m.verdict!} category={category} />
              {m.aiLabel ? (
                <span className="inline-flex items-center gap-1.5 text-caption text-ink">
                  <AiChip />
                  {m.aiLabel}
                </span>
              ) : null}
            </div>
          ) : null}
          <Body text={m.body} className="mt-1.5" />
          {m.photos.length ? (
            <ThreadPhotos photos={m.photos} label={m.author} />
          ) : isVerify ? (
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-caption text-steel">
              <CameraOff className="size-3.5" aria-hidden="true" />
              No photo
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

/** Official reply from the ward office: lake left edge, "Official" tag, Simulated in the demo. */
function WardMessage({ m, now }: { m: ThreadMessage; now: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.24 }}
      className="rounded-card rounded-tl-[4px] border-l-[3px] border-lake bg-white px-3.5 py-3 ring-1 ring-hairline ring-inset"
    >
      <div className="flex items-start gap-2.5">
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-lake text-white" aria-hidden="true">
          <Landmark className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="text-body-strong leading-tight whitespace-nowrap text-ink">Ward {WARD} office</span>
            <OfficialTag />
            <HonestyTag kind="simulated" />
          </span>
          <span className="mt-0.5 block text-caption text-steel">{formatThreadTime(m.createdAt, now)}</span>
        </span>
      </div>
      <Body text={m.body} className="mt-2" />
    </motion.div>
  );
}

/** "Priya N. joined, 9 neighbors now": a compact event, no card. */
function JoinRow({ m, audience, now }: { m: ThreadMessage; audience: Audience; now: number }) {
  const n = neighborsFromJoinBody(m.body);
  const who = m.mine && audience === "resident" ? "You" : m.author;
  return (
    <div className="flex min-h-7 items-center gap-2">
      <Avatar person={personFor(m.author, m.mine)} size={22} />
      <p className="min-w-0 text-body text-ink">
        <span className="font-semibold">{who}</span> joined
        {n !== null ? `, ${n.toLocaleString("en-US")} ${n === 1 ? "neighbor" : "neighbors"} now` : ""}
        <span className="text-caption text-steel"> {formatThreadTime(m.createdAt, now, false)}</span>
      </p>
    </div>
  );
}

export function ThreadItem({
  m,
  audience,
  category,
  now,
}: {
  m: ThreadMessage;
  audience: Audience;
  category?: Category | undefined;
  now: number;
}) {
  if (m.kind === "ward_reply") return <WardMessage m={m} now={now} />;
  if (m.kind === "join") return <JoinRow m={m} audience={audience} now={now} />;
  return <NeighborMessage m={m} audience={audience} category={category} now={now} />;
}
