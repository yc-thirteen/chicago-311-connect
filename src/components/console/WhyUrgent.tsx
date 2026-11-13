import { useEffect, useMemo, useState } from "react";
import { Loader2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AiChip } from "@/components/fix311/AiChip";
import { getProjectBrief, saveEditedProjectBrief, savedProjectBrief, type ProjectBriefResult } from "@/lib/ai/client";
import { projectBriefInput, type Project } from "@/lib/priority-queue";

/**
 * "Why is this urgent?" on the work order (SPEC §7.8, §12.8). Never runs by itself: one
 * priority-brief call when staff press the button, built from the 6 urgency components and their
 * points, then saved and reused until the project's facts change (0 calls on repeat). The AI
 * sentence carries the AiChip and can be edited; when the AI is unavailable, the formula sentence.
 */
export function WhyUrgent({ project, total }: { project: Project; total: number }) {
  const input = useMemo(() => projectBriefInput(project, total), [project, total]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<ProjectBriefResult | null>(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState("");

  // A sentence saved for this exact state shows right away (localStorage, no call).
  useEffect(() => {
    setResult(savedProjectBrief(input));
    setEditing(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the hash covers every fact in `input`
  }, [input.hash]);

  const ask = async () => {
    setLoading(true);
    try {
      setResult(await getProjectBrief(input));
    } finally {
      setLoading(false);
    }
  };
  const save = () => {
    const sentence = text.trim();
    if (!result || !sentence) return setEditing(false);
    if (sentence !== result.sentence) {
      saveEditedProjectBrief(input, sentence, result.source);
      setResult({ ...result, sentence, edited: true });
    }
    setEditing(false);
  };

  const label = project.urgency.urgent ? "Why is this urgent?" : `Why is it ranked #${project.rank.toLocaleString("en-US")}?`;
  const ai = result && result.source !== "fallback";

  if (!result) {
    return (
      <Button variant="outline" className="h-11 w-full gap-2" disabled={loading} onClick={() => void ask()}>
        {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
        {loading ? "Asking the AI…" : label}
      </Button>
    );
  }

  return (
    <section aria-labelledby="why-urgent" className="rounded-card border border-hairline bg-white px-3.5 pt-2.5 pb-3">
      <div className="flex items-center justify-between gap-2">
        <p id="why-urgent" className="text-caption font-semibold text-steel">
          {label}
        </p>
        <span className="flex shrink-0 items-center gap-1">
          {ai ? (
            <AiChip edited={result.edited} />
          ) : (
            <span className="inline-flex h-6 items-center rounded-chip bg-muted px-2 text-caption font-semibold text-steel">
              {result.edited ? "Edited" : "Formula"}
            </span>
          )}
          {!editing ? (
            <Button
              variant="ghost"
              size="icon"
              className="size-11 text-steel"
              aria-label="Edit this sentence"
              onClick={() => {
                setText(result.sentence);
                setEditing(true);
              }}
            >
              <Pencil className="size-4" aria-hidden="true" />
            </Button>
          ) : null}
        </span>
      </div>
      {editing ? (
        <div className="mt-1 space-y-2">
          <label htmlFor="why-urgent-edit" className="sr-only">
            Edit why this project ranks here
          </label>
          <Textarea id="why-urgent-edit" value={text} onChange={(e) => setText(e.target.value)} rows={3} className="text-body" />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" className="h-11" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button className="h-11" onClick={save}>
              Save
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-body text-ink">{result.sentence}</p>
      )}
      {ai ? (
        <p className="mt-1.5 text-[11px] text-steel">Written by AI from the 6 urgency points. Saved until the facts change.</p>
      ) : (
        <div className="mt-1 flex items-center justify-between gap-2">
          <p className="text-[11px] text-steel">AI unavailable right now, so this comes from the formula's points.</p>
          <Button variant="ghost" className="h-11 shrink-0 px-2 text-caption text-lake" disabled={loading} onClick={() => void ask()}>
            {loading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
            Try AI again
          </Button>
        </div>
      )}
    </section>
  );
}
