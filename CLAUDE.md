# CLAUDE.md — Fix311 (Booth Hacks 2026)

This repo is a Lovable project synced to GitHub. The final demo must run and be published from Lovable.
Read `docs/SPEC.md` before any task. Build in the priority order in SPEC §14.

## Stack rules (do not break Lovable compatibility)
- Keep the Lovable scaffold: TanStack Start (SSR) on Vite via `@lovable.dev/vite-tanstack-config` + React 19 + TypeScript + Tailwind v4 (CSS-first, config in `src/styles.css`) + shadcn/ui. Do not switch to Next.js, change the bundler, or restructure `src/`.
- Pages render on the server first. Browser-only libraries (maplibre-gl, geolocation, camera) must load client-side only.
- Design rules live in `docs/DESIGN.md`. Read it before any UI work.
- Backend is Lovable Cloud (Supabase). Client lives in `src/integrations/supabase/`. Do not create a second client.
- Server code goes in `supabase/functions/<name>/index.ts` (Deno edge functions). Schema changes go in `supabase/migrations/`.
- Secrets (ANTHROPIC_API_KEY, SHORTCUT_TOKEN) are set in Lovable Cloud settings. Never hardcode keys or commit `.env` changes containing secrets.
- The package manager is bun (`bun.lock`; `npx bun@1 add <pkg>` works without a global install). Commit `bun.lock` together with any `package.json` change. Do not create a `package-lock.json`.
- Deps allowed: `motion` (import from `motion/react`), `@number-flow/react`, `maplibre-gl`, `react-map-gl` (`react-map-gl/maplibre` entry), `@fontsource-variable/public-sans`, `recharts`, `date-fns`, and `react-leaflet` + `leaflet` only as a map fallback. Ask before adding anything else.

## Git rules
- Lovable syncs the default branch (`main`). Either work on `main` or merge feature branches with a merge commit.
- No force-push, rebase, or squash of commits already on `main`.
- `git pull` before every session; teammates may be prompting in Lovable.
- The local app talks to the SAME database as the published app. Use rows with `is_demo = true` for testing.

## Product rules
- Two separate experiences: `/resident/*` (light, mobile-first) and `/city/*` (light, desktop console with an ink navy header only). No dark themes. Landing `/` splits them.
- Visual over text: max 2 lines of body copy per card. Numbers become charts or big figures.
- Every AI output in the UI carries the `AiChip` component and an editable value.
- Never file real requests to Chicago 311. Submission is simulated (see SPEC §9).
- Any simulated or assumed number shows a "Simulated" or "Assumption" tag. Imported City data shows "City of Chicago data".
- Every AI call has an 8-second timeout and a cached fallback so the live demo never hangs.

## Verify before saying done
- `npm run build` passes with no TS errors.
- The 30-second test in SPEC §13 works on a phone-sized viewport (390×844).
