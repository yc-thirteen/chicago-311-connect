import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEMO_ACCOUNT, signIn } from "@/lib/city-session";
import { HonestyTag } from "@/components/fix311/HonestyTag";

export const Route = createFileRoute("/city/sign-in")({
  head: () => ({
    meta: [
      { property: "og:title", content: "Sign in — Fix311 Government Console" },
      { property: "og:description", content: "Staff sign-in for the Fix311 Government Console." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { title: "Sign in — Fix311 Government Console" },
      { name: "description", content: "Staff sign-in for the Fix311 Government Console." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: SignIn,
});

function Field({ id, label, value, type = "text" }: { id: string; label: string; value: string; type?: "text" | "password" }) {
  return (
    <div>
      <label htmlFor={id} className="block text-caption font-semibold text-steel">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        readOnly
        className="mt-1 h-11 w-full rounded-input border border-hairline bg-muted/60 px-3 text-body text-ink"
      />
    </div>
  );
}

/** Simulated staff sign-in (SPEC §3): shows the console is a separate, staff-only tool. No real auth. */
function SignIn() {
  const navigate = useNavigate();
  return (
    <main className="flex min-h-[calc(100dvh-3.5rem)] items-center justify-center px-4 py-10">
      <form
        className="w-full max-w-[400px] rounded-card bg-card p-6 ring-1 ring-hairline ring-inset"
        onSubmit={(e) => {
          e.preventDefault();
          signIn();
          void navigate({ to: "/city" });
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <span className="inline-flex size-10 items-center justify-center rounded-full bg-ink text-white" aria-hidden="true">
            <Lock className="size-4.5" />
          </span>
          <HonestyTag kind="simulated" />
        </div>
        <h1 className="mt-4 text-title-1 text-ink">Sign in to the Government Console</h1>
        <p className="mt-1 text-body text-steel">Staff only. Demo account, no real sign-in.</p>

        <div className="mt-5 space-y-3">
          <Field id="account" label="Account" value={DEMO_ACCOUNT.name} />
          <Field id="email" label="Email" value={DEMO_ACCOUNT.email} />
          <Field id="password" label="Password" value="demo-password" type="password" />
        </div>

        <Button type="submit" className="mt-6 h-11 w-full">
          Sign in
        </Button>
      </form>
    </main>
  );
}
