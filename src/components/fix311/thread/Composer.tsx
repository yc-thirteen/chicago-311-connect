import { useId, useRef, useState } from "react";
import { toast } from "sonner";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import {
  postComment,
  postOfficialReply,
  setDisplayName,
  useDisplayName,
} from "@/lib/comments-store";
import {
  COUNTER_FROM,
  MAX_COMMENT_CHARS,
  MAX_PHOTOS,
  formatDisplayName,
  validateCommentBody,
} from "@/lib/thread-rules";
import { HonestyTag } from "../HonestyTag";
import { OfficialTag } from "./ThreadItem";

function Counter({ length }: { length: number }) {
  if (length < COUNTER_FROM) return null;
  const over = length > MAX_COMMENT_CHARS;
  return (
    <span aria-live="polite" className={cn("text-caption tabular-nums", over ? "font-semibold text-flag-red" : "text-steel")}>
      {length.toLocaleString("en-US")}/{MAX_COMMENT_CHARS.toLocaleString("en-US")}
    </span>
  );
}

const field =
  "w-full rounded-input border border-hairline bg-white px-3 text-body text-ink placeholder:text-steel focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lake";

/**
 * Resident composer: text, up to 2 photos, Post. Posts as the device's display name
 * (first name + last initial). If there is none yet, asks once, inline, and keeps it on this device.
 */
export function ResidentComposer({ reportId, empty = false }: { reportId: string; empty?: boolean }) {
  const name = useDisplayName();
  const [editingName, setEditingName] = useState(false);
  const [first, setFirst] = useState("");
  const [initial, setInitial] = useState("");
  const [text, setText] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [preparing, setPreparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const id = useId();
  const askName = !name || editingName;

  const addPhoto = async (file: File) => {
    setPreparing(true);
    setError(null);
    try {
      const { downscaleToDataUrl } = await import("./photo");
      const url = await downscaleToDataUrl(file);
      setPhotos((p) => [...p, url].slice(0, MAX_PHOTOS));
    } catch {
      setError("Couldn't read that photo. Try another one.");
    }
    setPreparing(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || preparing) return;
    if (askName) {
      const n = formatDisplayName(first, initial);
      if (!n) {
        setError("Add your first name and the first letter of your last name.");
        return;
      }
      setDisplayName(n);
      setEditingName(false);
    }
    const err = validateCommentBody(text, { allowEmpty: photos.length > 0 });
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    const res = await postComment({ reportId, body: text, photos });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setText("");
    setPhotos([]);
    setError(null);
  };

  return (
    <form onSubmit={submit} className="space-y-2.5" aria-labelledby={`${id}-h`} noValidate>
      <h3 id={`${id}-h`} className="text-body-strong text-ink">
        {empty ? "No messages yet. Start the conversation." : "Add to the conversation"}
      </h3>
      {askName ? (
        <fieldset className="space-y-1.5">
          <legend className="text-caption text-steel">Neighbors see your first name and last initial only.</legend>
          <div className="flex gap-2">
            <label className="min-w-0 flex-1">
              <span className="sr-only">First name</span>
              <input
                value={first}
                onChange={(e) => setFirst(e.target.value)}
                placeholder="First name"
                autoComplete="given-name"
                maxLength={30}
                className={cn(field, "h-11")}
              />
            </label>
            <label className="w-28 shrink-0">
              <span className="sr-only">Last initial</span>
              <input
                value={initial}
                onChange={(e) => setInitial(e.target.value.slice(0, 1))}
                placeholder="Last initial"
                maxLength={1}
                autoComplete="off"
                className={cn(field, "h-11")}
              />
            </label>
          </div>
        </fieldset>
      ) : (
        <p className="flex items-center gap-1 text-caption text-steel">
          Posting as <span className="font-semibold text-ink">{name}</span>
          <button
            type="button"
            onClick={() => {
              setFirst(name?.split(" ")[0] ?? "");
              setInitial(name?.split(" ")[1]?.charAt(0) ?? "");
              setEditingName(true);
            }}
            className="-my-3 inline-flex min-h-11 items-center px-1.5 font-semibold text-lake"
          >
            Change
          </button>
        </p>
      )}
      <label htmlFor={`${id}-t`} className="sr-only">
        Your message
      </label>
      <textarea
        id={`${id}-t`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (error) setError(null);
        }}
        rows={2}
        placeholder="What do you see? Is it getting worse?"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-e` : undefined}
        className={cn(field, "block min-h-20 resize-y py-2.5")}
      />
      {photos.length ? (
        <div className="flex gap-2">
          {photos.map((p, i) => (
            <div key={i} className="relative">
              <img src={p} alt={`Your photo ${i + 1}`} className="size-16 rounded-tile object-cover" />
              <button
                type="button"
                aria-label={`Remove photo ${i + 1}`}
                onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))}
                className="absolute -top-3 -right-3 inline-flex size-11 items-center justify-center"
              >
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-ink text-white">
                  <X className="size-3.5" aria-hidden="true" />
                </span>
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void addPhoto(f);
          e.target.value = "";
        }}
      />
      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          className="h-11 px-4"
          disabled={photos.length >= MAX_PHOTOS || preparing}
          onClick={() => fileRef.current?.click()}
        >
          <Camera aria-hidden="true" />
          {preparing ? "Adding…" : "Add photo"}
        </Button>
        <span className="ml-auto">
          <Counter length={text.trim().length} />
        </span>
        <Button type="submit" className="h-11 px-6" disabled={busy || preparing || text.trim().length > MAX_COMMENT_CHARS}>
          {busy ? "Posting…" : "Post"}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-e`} role="alert" className="text-caption font-semibold text-flag-red">
          {error}
        </p>
      ) : null}
    </form>
  );
}

/**
 * Government Console composer: official replies only (residents never get this one).
 * "Notify everyone on this report" (on by default) turns the reply into an in-app update for
 * everyone who reported, +1'd, voted on or commented on it: a badge on the map marker and an
 * "Update from the City" banner. No email or SMS.
 */
export function OfficialComposer({ reportId, people }: { reportId: string; people: string }) {
  const [text, setText] = useState("");
  const [notifyAll, setNotifyAll] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const id = useId();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const err = validateCommentBody(text);
    if (err) {
      setError(err);
      return;
    }
    setBusy(true);
    const res = await postOfficialReply({ reportId, body: text, notifyAll });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setText("");
    setError(null);
    toast("Reply posted", {
      description: notifyAll ? `${people} get an update in the app.` : "It's in the conversation for everyone to read.",
    });
  };

  return (
    <form onSubmit={submit} className="space-y-2 rounded-card border-l-[3px] border-lake bg-white p-3 ring-1 ring-hairline ring-inset" noValidate>
      <div className="flex flex-wrap items-center gap-1.5">
        <label htmlFor={`${id}-t`} className="text-body-strong text-ink">
          Reply to {people}
        </label>
        <span className="ml-auto flex gap-1">
          <OfficialTag />
          <HonestyTag kind="simulated" />
        </span>
      </div>
      <p className="text-caption text-steel">Posts as City of Chicago, in the report's public conversation.</p>
      <textarea
        id={`${id}-t`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (error) setError(null);
        }}
        rows={3}
        placeholder="Thanks for the photos. Here's what happens next…"
        aria-invalid={!!error}
        aria-describedby={error ? `${id}-e` : undefined}
        className={cn(field, "block resize-y py-2")}
      />
      <label htmlFor={`${id}-n`} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-body text-ink">
        <Checkbox
          id={`${id}-n`}
          checked={notifyAll}
          onCheckedChange={(v) => setNotifyAll(v === true)}
          aria-describedby={`${id}-nh`}
          className="size-5"
        />
        <span className="min-w-0">
          <span className="block leading-tight">Notify everyone on this report</span>
          <span id={`${id}-nh`} className="block text-caption text-steel">
            In-app update for {people}
          </span>
        </span>
      </label>
      <div className="flex items-center gap-2">
        <Counter length={text.trim().length} />
        <Button type="submit" className="ml-auto" disabled={busy || text.trim().length > MAX_COMMENT_CHARS}>
          {busy ? "Posting…" : "Post reply"}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-e`} role="alert" className="text-caption font-semibold text-flag-red">
          {error}
        </p>
      ) : null}
    </form>
  );
}
