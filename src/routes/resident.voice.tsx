import { useCallback, useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { motion, useReducedMotion } from "motion/react";
import { Car, Keyboard, Mic, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DEMO_POINT } from "@/lib/config";
import { AiChip } from "@/components/fix311/AiChip";
import { HonestyTag } from "@/components/fix311/HonestyTag";
import { SentCheck } from "@/components/fix311/SentCheck";
import { SPOKEN_LABEL } from "@/lib/voice/rules";
import { submitVoiceReport } from "@/lib/voice/voice-report.functions";
import type { VoiceResponse } from "@/lib/voice/input";

export const Route = createFileRoute("/resident/voice")({
  head: () => ({
    meta: [
      { title: "Report by voice — Fix311" },
      { name: "description", content: "Say what you see. Fix311 files it and tells you what happened." },
      { property: "og:title", content: "Report by voice — Fix311" },
      { property: "og:description", content: "Say what you see. Fix311 files it and tells you what happened." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: VoiceReport,
});

/* Minimal Web Speech API types (not in TypeScript's DOM lib for every browser). */
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};
type RecognitionCtor = new () => Recognition;

function getRecognition(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

type Phase = "idle" | "listening" | "countdown" | "sending" | "done" | "error";
const COUNTDOWN_S = 3;

function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "en-US";
  window.speechSynthesis.speak(u);
}

function VoiceReport() {
  const reduce = useReducedMotion();
  const [supported, setSupported] = useState<boolean | null>(null);
  const [typing, setTyping] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [transcript, setTranscript] = useState("");
  const [typed, setTyped] = useState("");
  const [left, setLeft] = useState(COUNTDOWN_S);
  const [result, setResult] = useState<VoiceResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const rec = useRef<Recognition | null>(null);
  const cancelRec = useRef<Recognition | null>(null);
  const pos = useRef<{ lat: number; lng: number }>(DEMO_POINT);
  const timer = useRef<ReturnType<typeof setInterval>>(undefined);

  useEffect(() => {
    const ok = !!getRecognition();
    setSupported(ok);
    if (!ok) setTyping(true);
    return () => {
      clearInterval(timer.current);
      rec.current?.abort();
      cancelRec.current?.abort();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  const locate = useCallback(() => {
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => (pos.current = { lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {},
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 30_000 },
    );
  }, []);

  const send = useCallback(async (text: string) => {
    clearInterval(timer.current);
    cancelRec.current?.abort();
    setPhase("sending");
    try {
      const res = await submitVoiceReport({ data: { text, lat: pos.current.lat, lng: pos.current.lng } });
      setResult(res);
      setPhase("done");
      speak(res.spoken);
    } catch {
      setError("Couldn't send that. Check your connection and try again.");
      setPhase("error");
    }
  }, []);

  const cancel = useCallback(() => {
    clearInterval(timer.current);
    cancelRec.current?.abort();
    rec.current?.abort();
    setPhase("idle");
    setTranscript("");
  }, []);

  // 3-second countdown; saying "cancel" (or "stop") during it aborts.
  const startCountdown = useCallback(
    (text: string) => {
      setPhase("countdown");
      setLeft(COUNTDOWN_S);
      let n = COUNTDOWN_S;
      timer.current = setInterval(() => {
        n -= 1;
        setLeft(n);
        if (n <= 0) void send(text);
      }, 1000);
      const Ctor = getRecognition();
      if (!Ctor) return;
      try {
        const r = new Ctor();
        r.lang = "en-US";
        r.continuous = true;
        r.interimResults = true;
        r.onresult = (e) => {
          for (let i = e.resultIndex; i < e.results.length; i++) {
            if (/\b(cancel|stop)\b/i.test(e.results[i]![0]!.transcript)) cancel();
          }
        };
        r.onerror = () => {};
        r.start();
        cancelRec.current = r;
      } catch {
        // Some browsers refuse a second session right away; the Cancel button still works.
      }
    },
    [cancel, send],
  );

  const listen = useCallback(() => {
    const Ctor = getRecognition();
    if (!Ctor) return setTyping(true);
    locate();
    setTranscript("");
    setError(null);
    const r = new Ctor();
    r.lang = "en-US";
    r.continuous = false;
    r.interimResults = true;
    let finalText = "";
    r.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        if (res.isFinal) finalText += res[0]!.transcript;
        else interim += res[0]!.transcript;
      }
      setTranscript((finalText + interim).trim());
    };
    r.onerror = (e) => {
      setError(e.error === "not-allowed" ? "Allow microphone access, or type it instead." : "Didn't catch that. Tap and try again.");
      setPhase("error");
    };
    r.onend = () => {
      const t = finalText.trim();
      if (t) startCountdown(t);
      else setPhase((p) => (p === "listening" ? "idle" : p));
    };
    rec.current = r;
    setPhase("listening");
    r.start();
  }, [locate, startCountdown]);

  const reset = () => {
    setResult(null);
    setTranscript("");
    setTyped("");
    setError(null);
    setPhase("idle");
  };

  return (
    <main className="flex min-h-dvh flex-1 flex-col [@media(min-width:1024px)_and_(min-height:600px)_and_(pointer:fine)]:min-h-full">
      <div className="flex min-h-14 shrink-0 items-center gap-1 px-2 pt-[env(safe-area-inset-top)]">
        <Button asChild variant="ghost" size="icon">
          <Link to="/resident" aria-label="Close">
            <X />
          </Link>
        </Button>
        <h1 className="text-title-2 text-ink">Report by voice</h1>
      </div>

      <div className="flex flex-1 flex-col px-4 pb-6">
        {phase === "done" && result ? (
          <section aria-labelledby="done-h" className="flex flex-1 flex-col">
            <div className="flex flex-col items-center pt-4 text-center">
              <SentCheck size={72} />
              <h2 id="done-h" className="mt-4 text-title-1 text-balance text-ink">
                {result.action === "plus_one" ? "Added your +1" : result.routed_to_state ? "Sent to the state" : "Got it"}
              </h2>
              <p className="mt-2 max-w-[32ch] text-body text-steel">{result.spoken}</p>
            </div>
            <dl className="mt-6 divide-y divide-hairline rounded-card bg-card px-4 ring-1 ring-hairline ring-inset">
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-caption text-steel">Problem</dt>
                <dd className="flex items-center gap-2 text-body-strong text-ink">
                  {SPOKEN_LABEL[result.category]}
                  {result.classified_by === "ai" ? <AiChip /> : null}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3 py-3">
                <dt className="text-caption text-steel">Goes to</dt>
                <dd className="text-body-strong text-ink">{result.routed_to_state ? "IDOT (state road)" : result.department}</dd>
              </div>
              {result.street ? (
                <div className="flex items-center justify-between gap-3 py-3">
                  <dt className="text-caption text-steel">Where</dt>
                  <dd className="text-body-strong text-ink">Near {result.street}</dd>
                </div>
              ) : null}
            </dl>
            <div className="mt-3 flex justify-center">
              <HonestyTag kind="simulated" />
            </div>
            <div className="mt-auto grid gap-2 pt-8">
              <Button asChild size="lg">
                <Link to="/resident/r/$id" params={{ id: result.app_id }}>
                  See your report
                </Link>
              </Button>
              <Button size="lg" variant="ghost" onClick={reset}>
                Report something else
              </Button>
            </div>
          </section>
        ) : typing ? (
          <form
            className="flex flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (!typed.trim()) return;
              locate();
              void send(typed.trim());
            }}
          >
            <label htmlFor="voice-text" className="text-title-1 text-ink">
              What do you see?
            </label>
            <p className="mt-1 text-body text-steel">
              {supported === false ? "Voice isn't available in this browser. Type it instead." : "Type it instead."}
            </p>
            <textarea
              id="voice-text"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              maxLength={500}
              rows={4}
              placeholder="Deep pothole in the right lane on E 55th St"
              className="mt-4 rounded-card border border-hairline bg-card p-3.5 text-body text-ink"
            />
            {error ? <p className="mt-2 text-caption text-flag-red">{error}</p> : null}
            <div className="mt-auto grid gap-2 pt-8">
              <Button type="submit" size="lg" disabled={!typed.trim() || phase === "sending"}>
                {phase === "sending" ? "Sending…" : "Send report"}
              </Button>
              {supported ? (
                <Button type="button" size="lg" variant="ghost" onClick={() => setTyping(false)}>
                  <Mic aria-hidden="true" /> Use my voice
                </Button>
              ) : null}
            </div>
          </form>
        ) : (
          <section aria-live="polite" className="flex flex-1 flex-col items-center text-center">
            <div className="relative mt-8 flex size-48 items-center justify-center">
              {phase === "listening" && !reduce ? (
                <motion.span
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-sky"
                  initial={{ scale: 0.85, opacity: 0.9 }}
                  animate={{ scale: 1.08, opacity: 0.5 }}
                  transition={{ duration: 0.9, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
                />
              ) : null}
              <button
                type="button"
                onClick={phase === "listening" ? () => rec.current?.stop() : listen}
                disabled={phase === "countdown" || phase === "sending"}
                aria-label={phase === "listening" ? "Stop listening" : "Tap and say what you see"}
                className={cn(
                  "relative inline-flex size-40 items-center justify-center rounded-full text-white shadow-float transition-transform active:scale-[0.97] disabled:opacity-60",
                  phase === "listening" ? "bg-ink" : "bg-lake",
                )}
              >
                <Mic className="size-14" strokeWidth={2} aria-hidden="true" />
              </button>
            </div>

            {phase === "countdown" || phase === "sending" ? (
              <div className="mt-6 w-full">
                <p className="text-caption text-steel">You said</p>
                <p className="mt-1 text-title-2 text-balance text-ink">“{transcript}”</p>
                <p className="mt-5 text-data-xl text-ink" aria-live="assertive">
                  {phase === "sending" ? "Sending…" : `Sending in ${left}…`}
                </p>
                <p className="text-body text-steel">{phase === "sending" ? "Filing it with 311" : "Say cancel to stop"}</p>
                <div className="mt-6 grid grid-cols-2 gap-2">
                  <Button size="lg" variant="outline" onClick={cancel} disabled={phase === "sending"}>
                    Cancel
                  </Button>
                  <Button size="lg" onClick={() => void send(transcript)} disabled={phase === "sending"}>
                    Send now
                  </Button>
                </div>
              </div>
            ) : (
              <div className="mt-6">
                <h2 className="text-title-1 text-ink">{phase === "listening" ? "Listening…" : "Tap and say what you see"}</h2>
                <p className="mt-2 min-h-12 max-w-[30ch] text-body text-balance text-steel">
                  {phase === "listening" && transcript ? `“${transcript}”` : error ?? "Like: “Big pothole in the right lane on 55th.”"}
                </p>
              </div>
            )}

            {phase === "idle" || phase === "error" ? (
              <Button variant="ghost" size="lg" className="mt-2" onClick={() => setTyping(true)}>
                <Keyboard aria-hidden="true" /> Type it instead
              </Button>
            ) : null}
          </section>
        )}

        <p className="mt-6 flex items-start gap-2.5 rounded-card bg-sky px-3.5 py-3 text-left text-body text-ink">
          <Car className="mt-0.5 size-5 shrink-0 text-lake" aria-hidden="true" />
          Driving? Use Siri. Never tap your phone while driving.
        </p>
      </div>
    </main>
  );
}
