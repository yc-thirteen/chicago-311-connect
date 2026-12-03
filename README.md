# Fix311

**One photo. One shared report. Real accountability.**

Fix311 is an AI-powered 311 platform for Chicago. Residents report a problem with one photo, and neighbors join the same report instead of filing duplicates. City staff get one explainable priority list with predicted repair costs and timelines. Everyone can then see when it gets fixed, and whether it really was.

Winner of **Best Use of AI** at Booth Hacks 2026 (University of Chicago Booth School of Business, Center for Applied AI).

**Live prototype:** https://chi-ward-connect.lovable.app

- **About** (`/`): overview, market and team
- **Residents** (`/resident`): the mobile resident app
- **Government** (`/city`): the Fix311 Government Console for City departments and staff (simulated sign-in)

<p>
  <img src="public/about/hero-resident.webp" alt="Resident app" height="360" />
  <img src="public/about/priority-queue.webp" alt="Government Console priority queue" height="360" />
</p>

> This is a prototype. Repair history is simulated and nothing is filed with Chicago 311. Simulated numbers are labeled "Simulated" in the app.

## What it does

**For residents**
- **Photo to report:** take one photo and AI fills in the issue type, the official Chicago 311 category, the department, the severity and who is at risk.
- **One shared report:** reports on the same block are merged, so neighbors add their voice ("+1", photos, comments) instead of starting over.
- **Hands-free voice reports** for drivers, filed with the exact GPS location.
- **Public timeline:** see when the City schedules a repair and its predicted cost, and get notified when it changes.
- **"Still broken?":** after a repair is marked complete, neighbors can confirm it with a photo.

**For the City (Government Console)**
- **AI priority queue:** a transparent 0–100 urgency score with weights staff can adjust.
- **Cost and time prediction:** an estimate for every repair before work begins, with a range, a confidence level and the three most similar past jobs.
- **Work orders and official replies** that notify everyone following a report.
- **City Report:** a yearly summary of spending and performance, exportable to PDF.

## How the AI works

Each task uses the model best suited for it. Every call runs server-side through the Lovable AI gateway, has an 8-second timeout with a cached fallback, and is logged. No personal information is sent to the models. AI outputs are labeled in the UI and can be edited by people.

| Task | Model |
|---|---|
| Photo → structured 311 report | Claude Haiku 4.5, escalating to Claude Sonnet 5 when confidence is below 60% |
| Duplicate detection | TypeSafe Jev (`typesafe/jev-1.13`) |
| Safety risk score | TypeSafe Jev (`typesafe/jev-1.13`) |
| Voice report category and urgency | TypeSafe Jev (`typesafe/jev-1.13`) |
| "Still broken?" photo comparison | Claude Sonnet 5 |
| Work order and repair cost draft | Claude Sonnet 5 (precomputed) |
| "Why is this urgent?" explanation | Claude Haiku 4.5 |
| Yearly City Report summary | Claude Sonnet 5 (from aggregated numbers only) |

**Urgency score** (`src/lib/priority.ts`): a weighted 0–100 score made of six factors: photo severity, number of reports, time waiting, safety risk, neighbor petitions, and repairs marked complete that are still broken. "Why the AI ranked these first" is computed from these factors, not generated.

**Cost and time prediction** (`src/lib/prediction.ts`): a k-nearest-neighbor model over past repairs, matched on repair type, size, season and age. It reports a p20–p80 range and calibrates itself against recent actual costs, so its error shrinks as completed repairs are recorded.

## Tech stack

- [TanStack Start](https://tanstack.com/start) (SSR) on Vite, React 19, TypeScript
- Tailwind CSS v4, shadcn/ui, Motion, Recharts, MapLibre
- Lovable Cloud (Supabase Postgres, row-level security, realtime)
- Lovable AI gateway (Anthropic Claude, TypeSafe Jev)
- Vitest for unit tests, Playwright for end-to-end QA

## Run locally

```sh
git clone https://github.com/yc-thirteen/chicago-311-connect.git
cd chicago-311-connect
npx bun@1 install
npm run dev      # start the dev server
npm test         # run the unit tests
npm run build    # production build
```

Without `LOVABLE_API_KEY`, AI features use cached fallback responses. The included `.env` points at the shared prototype database, which holds only demo data.

## Project layout

```
src/routes/          pages: / (About), /resident, /city
src/components/      UI (about/, fix311/ resident app, console/, city-report/)
src/lib/             urgency scoring, prediction, data stores
src/lib/ai/          model choices, prompts, AI job definitions
src/server-fns/      server functions (AI calls, database writes)
docs/SPEC.md         product spec
docs/DESIGN.md       design rules
docs/sql/            database migrations
```

## Team

Nancy Du (CEO) · Julia Wu (CFO) · Quentin Ho (CPO) · Yishan Chen (CTO) · William Wang (CSO)

Built with [Lovable](https://lovable.dev) and [Claude Code](https://www.anthropic.com/claude-code).
