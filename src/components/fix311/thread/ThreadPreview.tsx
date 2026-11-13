import { Link } from "@tanstack/react-router";
import { ChevronRight, MessageCircle } from "lucide-react";
import { WARD } from "@/lib/config";
import { useThread } from "@/lib/comments-store";
import { neighborsFromJoinBody } from "@/lib/thread-rules";
import type { ThreadMessage } from "@/lib/comments-store";

function line(m: ThreadMessage): { who: string; text: string } {
  if (m.kind === "ward_reply") return { who: `Ward ${WARD} office`, text: m.body };
  if (m.kind === "join") {
    const n = neighborsFromJoinBody(m.body);
    return { who: m.author, text: n !== null ? `joined, ${n.toLocaleString("en-US")} neighbors now` : "joined" };
  }
  if (m.flagged && !m.mine) return { who: m.author, text: "Hidden while the ward office reviews it." };
  if (m.kind === "verification") {
    const v = m.verdict === "fixed" ? "says it's fixed" : "says it's still broken";
    return { who: m.author, text: m.body ? `${v}: ${m.body}` : v };
  }
  return { who: m.author, text: m.body || "added a photo" };
}

/**
 * The conversation in the resident sheet's expanded state: the latest message on one line and a
 * link to the full report, where the whole thread and the composer live. Keeps the sheet short.
 */
export function ThreadPreview({ reportId }: { reportId: string }) {
  const thread = useThread(reportId);
  const last = thread[thread.length - 1];
  const count = thread.filter((m) => m.kind !== "join").length;
  return (
    <Link
      to="/resident/r/$id"
      params={{ id: reportId }}
      hash="conversation"
      className="flex min-h-14 items-center gap-3 rounded-card px-3.5 py-2.5 ring-1 ring-hairline ring-inset hover:bg-muted"
    >
      <MessageCircle className="size-5 shrink-0 text-lake" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block text-body-strong leading-tight text-ink">
          {count ? `${count.toLocaleString("en-US")} ${count === 1 ? "message" : "messages"} from neighbors and the ward` : "Start the conversation"}
        </span>
        {last ? (
          <span className="mt-0.5 block truncate text-caption text-steel">
            <span className="font-semibold text-ink">{line(last).who}</span> {line(last).text}
          </span>
        ) : (
          <span className="mt-0.5 block truncate text-caption text-steel">Add a photo or an update for your neighbors</span>
        )}
      </span>
      <ChevronRight className="size-5 shrink-0 text-steel" aria-hidden="true" />
    </Link>
  );
}
