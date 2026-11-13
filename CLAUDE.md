# CLAUDE.md — Fix311 (Booth Hacks 2026)

This repo is a Lovable project synced to GitHub. The final demo must run and be published from Lovable.
Read `docs/SPEC.md` before any task. Build in the priority order in SPEC §14.

## Stack rules (do not break Lovable compatibility)
- Keep the Lovable scaffold: TanStack Start (SSR) on Vite via `@lovable.dev/vite-tanstack-config` + React 19 + TypeScript + Tailwind v4 (CSS-first, config in `src/styles.css`) + shadcn/ui. Do not switch to Next.js, change the bundler, or restructure `src/`.
- Pages render on the server first. Every browser API and browser-only library runs client-side only: maplibre-gl, `navigator.geolocation`, `SpeechRecognition`/`webkitSpeechRecognition`, `speechSynthesis`, camera/file capture, `window`, `localStorage`, `matchMedia`. Touch them only inside `useEffect`, event handlers, or a client-only wrapper, never at module top level or during render.
- Design rules live in `docs/DESIGN.md`. Read it before any UI work.
- Backend is Lovable Cloud (Supabase). Client lives in `src/integrations/supabase/`. Do not create a second client.
- Server code: TanStack server functions (`createServerFn`, files in `src/server-fns/`), not Supabase edge functions. The template expects them and they run on the same Worker as the app.
- Schema changes: do not edit `supabase/migrations/` or `drizzle/` (Lovable manages them, see AGENTS.md). Write the SQL to `docs/sql/NNN_name.sql` (e.g. `001_reports.sql`) and ask the user to paste it into Lovable chat to apply.
- AI calls go through the Lovable AI gateway (`LOVABLE_API_KEY`, managed by Lovable, server-side only) from TanStack server functions in `src/server-fns/`; see `src/lib/ai/`. `SHORTCUT_TOKEN` is set in Lovable Cloud settings. Never hardcode keys or commit `.env` changes containing secrets.
- The package manager is bun (`bun.lock`; `npx bun@1 add <pkg>` works without a global install). Commit `bun.lock` together with any `package.json` change. Do not create a `package-lock.json`.
- Deps allowed: `motion` (import from `motion/react`), `@number-flow/react`, `maplibre-gl`, `react-map-gl` (`react-map-gl/maplibre` entry), `@fontsource-variable/public-sans`, `recharts`, `date-fns`, and `react-leaflet` + `leaflet` only as a map fallback. Ask before adding anything else.

## Git rules
- Lovable syncs the default branch (`main`). Either work on `main` or merge feature branches with a merge commit.
- No force-push, rebase, or squash of commits already on `main`.
- `git pull` before every session; teammates may be prompting in Lovable.
- The local app talks to the SAME database as the published app. Use rows with `is_demo = true` for testing.

## Product rules
- Locale: force "en-US" for every number and date format (`toLocaleString("en-US")`, `Intl.NumberFormat("en-US")`, NumberFlow `locales="en-US"`, date-fns `en-US`). Never rely on the browser's default locale.
- Naming: the staff side is the City of Chicago's "Government Console" (for City departments and staff). Never say "ward", "ward office" or "alderperson" in the UI or copy; "City" means the City of Chicago. The pilot area's DB id is `AREA_ID` in `src/lib/config.ts` (the applied schema's legacy `ward` column; never shown).
- Two separate platforms, not two modes of one app: the resident app is "Fix311" (light, mobile-first) and `/city/*` is "Fix311 Government Console" (light, desktop console with an ink navy header only, behind `/city/sign-in`). Separate layouts, headers and navigation. No dark themes.
- One website with a top nav (`src/components/site/SiteNav.tsx`): About / Residents / Government.
  - `/` = About (overview page, `src/components/about/`, content in `src/content/about.ts` with sources).
  - `/resident` = the resident app inside `ResidentShell` (`src/components/fix311/ResidentShell.tsx`): full screen on phones with its own header, phone frame + site nav on desktop.
  - `/city` = the Government Console behind the simulated `/city/sign-in` (the sign-in page shows the site nav; the signed-in console uses its own ink header).
- Inside the resident app on a phone there is no site nav and no Government link. No in-app role toggle; the demo uses two browser tabs.
- Database features waiting on SQL use mock data behind `DB_FEATURES` in `src/lib/config.ts` ("auto" falls back to mock when the table is missing).
- Declutter: at most 3 floating elements over any map; everything floating can be collapsed or dismissed (SPEC §6.2).
- Budget figures (menu budget, estimates, any dollars) appear only inside `/city`, plus the About page's summary figures and financial model (public pitch content, each number sourced or tagged "Assumption"). Resident app screens never show dollar amounts; residents see status only ("Your ward scheduled this repair for May 2027.").
- Visual over text: max 2 lines of body copy per card. Numbers become charts or big figures.
- Every AI output in the UI carries the `AiChip` component and an editable value.
- Never file real requests to Chicago 311. Submission is simulated (see SPEC §9).
- Any simulated or assumed number shows a "Simulated" or "Assumption" tag. Imported City data shows "City of Chicago data".
- Every AI call has an 8-second timeout and a cached fallback so the live demo never hangs.

## Verify before saying done
- `npm run build` passes with no TS errors.
- The 30-second test in SPEC §13 works on a phone-sized viewport (390×844).
