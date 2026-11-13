# Fix311 — Technical Build Spec (v2)

> **Nov 13 update (supersedes conflicting text below).** The staff side is the City of Chicago's
> **Government Console** ("for City departments and staff"), not a ward office tool: no "ward",
> "ward office" or "alderperson" in the UI. There is **no fixed budget** (the $1.5M menu budget, budget
> bar, presets, sliders and over-budget logic are removed). The console ranks every candidate repair in
> an **AI Priority Queue** (urgency score 0–100), predicts each repair's cost and time from past City
> repairs, and publishes a **repair schedule**. **Repair costs and timelines are public**: residents see
> "Scheduled by the City · Apr 2027 · predicted $112K". Sections below still describe the old ward/budget
> design where not yet rewritten.


Built from the Claude prototype plus team feedback. Place this file at `docs/SPEC.md` in the Lovable-synced repo and point Claude Code at it.

---

## 0. What changes from the prototype

| # | Feedback | Implementation |
|---|----------|----------------|
| 1 | Cartoon images look odd, use realistic ones | Replace all illustrations with real or photoreal Chicago images (§11) |
| 2 | Can't see where AI helps on the Report page | "Watch AI fill your request" field-by-field reveal with reasons + a "311 form vs. Fix311" comparison (§4.3) |
| 3 | Separate government and resident interfaces | Two separate platforms: "Fix311" for residents and "Fix311 Government Console" for staff, each with its own layout, header and navigation. `/` opens the resident app; City staff sign in from a desktop text link (§3) |
| 4 | Map like Citizen | Real street map (CARTO Voyager, light) with glossy circular icon markers, status rings, time badges (§6) |
| 5 | Financial model in the government console | Budget model, cost + time estimates with ranges, AI calibration chart (§7.3–7.5) |
| 6 | Report without a photo, for drivers via Siri | In-app voice report + iOS Shortcut that posts to an edge function (§5) |
| 7 | Chicago as pilot, expand to other cities | City config table + adapter interface, city switcher (§10) |
| 8 | Simpler resident flow, understandable in 30s | 3-screen flow modeled on food-delivery refund reports (§4) |
| 9 | Real-time hazards: ice, snow | Hazard reports with expiry + live National Weather Service alerts (§8) |
| 10 | More visuals, less text; highlight savings | Visual rules (§2) + Savings panel driven by explicit assumptions (§7.6) |

---

## 1. Architecture

```
Resident web app (/resident)      City console (/city)
        │                                 │
        └────────── React (Vite) ─────────┘
                       │  supabase-js
              Lovable Cloud (Supabase)
   ┌─────────────┬──────────────┬───────────────┐
 Postgres      Storage        Edge functions
 (tables §9)   (photos)       analyze-photo, parse-voice, voice-report,
                              find-duplicates, draft-work-order,
                              petition-brief, weather-alerts
                       │
     External: Anthropic API (vision + text), Chicago Data Portal (SODA),
               api.weather.gov, Nominatim (reverse geocode)

iPhone Shortcut ("Hey Siri, report a road hazard") ──POST──▶ voice-report
```

Workflow: Lovable project ⇄ GitHub (`main`) ⇄ local clone with Claude Code. Publish from Lovable.

---

## 2. Design system

Full rules: `docs/DESIGN.md`. The two experiences should look like two different products from the same city. No dark themes.

**Resident app — light, friendly, photo-led.** Feels like a delivery app's help flow.
**City console — light, dense, map-led.** Calm light canvas with an ink navy header only. Feels like a command center.

Palette (drawn from the Chicago flag):

| Token | Hex | Use |
|---|---|---|
| `flag-blue` | `#41B6E6` | Fills, badges, map rings, "City says done". Too light for white text |
| `lake` | `#0E6E9E` | Buttons (white text), links, focus rings |
| `sky` | `#E6F5FC` | Light tint for AI-filled surfaces and resident accents |
| `flag-red` | `#E4002B` | Problems only: "still broken", reported, alerts, the star mark |
| `marigold` | `#F2A541` | Community only: neighbors, +1s, avatars, petitions. Never a status color |
| `ink` | `#14213D` | Text; city console header |
| `paper` | `#F7F9FB` | Resident background |
| `steel` | `#5B6B82` | Secondary text, borders |
| `fixed-green` | `#2FA36B` | Verified fixed |

Blue = the City, marigold = neighbors, green = fixed together, red = a problem. No warm cream backgrounds and no terracotta. Warmth comes from photos, neighbor avatars, and marigold.

Status colors (used everywhere, map rings included): reported = `flag-red`, crew assigned = `ink` ring + wrench glyph, City says done = `flag-blue`, verified fixed = `fixed-green`, disputed ("complete but still broken") = `flag-red` with pulse and "!" badge, hazard = dashed `flag-blue` ring.

Type: **Public Sans** (the U.S. Web Design System typeface; civic without looking bureaucratic) for everything. Use `font-variant-numeric: tabular-nums` for all money and counts. Sentence case everywhere. No all-caps eyebrow labels, no monospace data labels.

Visual rules:
- One hero visual per screen (a photo, the map, or one big number).
- Body copy ≤ 2 lines per card. Captions ≤ 8 words.
- Any number that changes over time is a sparkline or bar, not a sentence.
- Icons + photo before words. If a card needs a paragraph, it's two cards or a tooltip.
- Motion only in response to actions: field reveal, status advancing, budget bar moving.

---

## 3. Routes and the resident home

```
/                     About: overview of the product (hero, how it works, features, AI, financial model,
                      competitors, team, next steps). Site nav: About / Residents / Government
/resident             Resident home: the map + "Report a problem" (the PWA and the QR open here)
/resident/report      3-step report flow (§4)
/resident/voice       Hands-free report (§5)
/resident/r/:id       Report tracker + verify (§4.4)
/city/sign-in         Staff sign-in (simulated demo account)
/city                 Government Console (§7), behind /city/sign-in
/city/work-orders     Work orders + 2027 schedule
/city/savings         Savings + AI accuracy (§7.5–7.6)
```

**One website, three sections (Nov 13 update; replaces "`/` is the resident app").** A top nav (About / Residents / Government) appears on About, around the phone frame on desktop, and on the ward sign-in page. Inside the resident app on a phone and inside the signed-in console, each uses its own header instead. The About hero headline: "Report a street problem in one photo. Follow it with your neighbors until it's fixed." The QR encodes `PUBLIC_APP_URL + "/resident"` (`src/lib/config.ts`).

**Two separate platforms.** The resident app and the Government Console are separate products from the same city, not two modes of one app:
- Resident: **"Fix311"**. Light, photo-led, mobile-first.
- Staff: **"Fix311 Government Console"**. Navy header, desktop console. Its own header, navigation and account chip ("City of Chicago", Sign out).
- The resident app never links to the console on phones. City staff use a PC. On desktop, the only way in is a small text link, "Government" nav link, at the bottom right of the page → `/city/sign-in`. No big door, no map preview. There is no in-app role toggle; for the demo, use two browser tabs.

**Form factors.** Residents get a **mobile app**; City governments get a **desktop website**.
- **Resident = installable PWA.** `public/manifest.webmanifest` (name and short name "Fix311", `display: standalone`, theme color lake `#0E6E9E`, background paper `#F7F9FB`), 192 and 512 px icons with the Chicago six-pointed star, and a 180 px apple-touch-icon.
  - Phones (< 768 px): the resident app full-screen, no frame, no Government link.
  - Desktop (≥ 768 px): the resident app inside a realistic phone frame (390×844 screen, dark bezel, rounded corners), centered as the hero. The whole phone scales down on short windows (e.g. 1024×768) so it never clips. Fixed-position UI (the Report button, bottom bars, sheets) stays inside the frame. To its right, a side panel:
    - Headline: "See a street problem? Snap a photo. We'll get it to 311."
    - Sub-line: "Then follow it with your neighbors until it's fixed."
    - A compact ImpactFlow: one report → neighbors join → City acts → fixed together (plays once per session).
    - The QR code ("Open on your phone").
    - A quiet caption: "Driving? Say 'Hey Siri, report a road hazard'. Never tap your phone while driving."
    - The site nav above the frame (About / Residents / Government) replaces the old desktop sign-in link.
- **Inside the app**, the home screen shows exactly one line above the map: the Chicago star and "Snap a street problem. We'll file it with 311." Nothing else sits above the map. The report flow and the tracker draw their own top bars.
- **Government Console = desktop website.** Full width, 1440×900 primary, usable at 1024. Below 1024 px a slim notice bar reads "The Government Console is built for desktop", and the content stays readable (horizontal scroll is allowed; nothing breaks).
- No budget numbers or dollar figures anywhere outside `/city`.

`/city/sign-in`: a simple staff-only sign-in card with a pre-filled demo account ("City of Chicago"), tagged "Simulated", and one button: "Sign in". No real auth; the session lives in localStorage. It exists to show the console is a separate, staff-only tool. `/city/*` redirects here when not signed in.

---

## 4. Resident report flow (3 screens, under 30 seconds)

Model: a delivery app's "report a problem with your order" flow. One question per screen, big tap targets, bottom-sheet confirmation, progress dots.

### 4.1 Screen 1 — "What's wrong?"
- Full-screen camera viewfinder (`<input type="file" accept="image/*" capture="environment">` styled as a viewfinder with corner brackets, like the Dribbble reference).
- Below it, a row of 6 large photo tiles for demo: Pothole, Streetlight out, Dumped trash, Rats, Ice on road, Graffiti. Tapping a tile uses a bundled real photo (§11) and a cached AI result.
- Secondary button: "No photo? Report by voice" → `/resident/voice`.
- Location is captured silently via `navigator.geolocation`; fallback to the demo point (Harper Center, approx. 41.7886, -87.5955; verify on a map).

### 4.2 Screen 2 — "Here's what we'll send" (the AI moment)
Bottom sheet over the photo. Fields appear one at a time (250 ms stagger) after `analyze-photo` returns:

| Field | Example | Shown with |
|---|---|---|
| Problem | Pothole | `AiChip` + reason: "Dark depression, broken edges" |
| City request type | Pothole in Street Complaint | `AiChip` + "Picked from the City's request types" |
| Department | CDOT | `AiChip` |
| Size | ~2 ft wide, ~4 in deep | `AiChip` + "Estimated from photo" |
| Urgency | High | Colored pill + reason |
| Location | S Woodlawn Ave & E 58th St | Map thumbnail, "Change" link |
| Crew note | "Pothole in curb lane, ~2 ft…" | Collapsed by default |

Each field is tappable to edit (chips, not text inputs where possible).

**Duplicate check inline:** if `find-duplicates` returns a match, a banner replaces the submit button: "4 neighbors already reported this" with their photo thumbnails, and the primary button becomes "Add my +1". Otherwise: "Send to 311".

**"Where AI helped" toggle** (feedback #2): a small switch "Compare with the 311 form". When on, the sheet splits:
- Left: a ghosted replica of the City's web form with every field it asks for. Count the fields and request-type options yourself on the real 311 site tonight and put the real numbers here.
- Right: "You did: 1 photo." The AI-filled fields animate across into the form slots.
- Under both: the number of request types, computed live as `count(distinct sr_type)` from the imported data (§9.3), labeled "City of Chicago data".

### 4.3 Screen 3 — "Sent. We'll follow it."
- Big check animation, simulated SR number (format `SR26-XXXXXXXX`, tagged "Simulated").
- Horizontal 4-step tracker (like the Dribbble status bar): Reported → Crew assigned → City says done → Neighbors confirm.
- "We'll ask neighbors to confirm when the City marks it done."
- Button: "See it on the map".

### 4.4 Report tracker + verify (`/resident/r/:id`)
- Top: the 4-step tracker with dates.
- **Before / after card** (from team screenshot): two photos side by side or a drag slider. Left "Reported by a resident", right "Confirmed by neighbors". If the City marked it complete but neighbors dispute, the right photo is the neighbor's "still broken" photo with a red "Still broken" tag.
- Two big buttons: "Still broken" / "It's fixed". Both open the camera (photo required) and capture geolocation. Reject if the verifier is > 75 m from the report.
- Petition strip: progress bar "6 of 8 neighbors". At 8, it shows "Sent to your City government" and appears in the console.

Simple rule for "disputed": City status = complete AND ≥ 3 "still broken" verifications with photos from ≥ 3 distinct devices within 7 days.

---

## 5. Hands-free / voice report (feedback #6)

### 5.1 In-app (`/resident/voice`)
- One giant button: "Tap and say what you see". Uses `window.SpeechRecognition || window.webkitSpeechRecognition`. If unsupported, show a text box.
- Capture `geolocation` with `heading` and `speed`.
- Send transcript + coords to `parse-voice`. Speak the result back with `speechSynthesis`: "Logged a pothole, right lane, near 55th and Lake Park. Sending in 3 seconds. Say cancel to stop."
- Auto-submit after a 3-second countdown. No taps required after the first one.
- Screen copy (safety): "Driving? Use Siri. Never tap your phone while driving."

### 5.2 Siri via iOS Shortcut (real, demoable on stage)
Build a Shortcut named **"Report a road hazard"** (the name is the Siri phrase):
1. Dictate Text
2. Get Current Location
3. Get Contents of URL → `POST https://<project>.supabase.co/functions/v1/voice-report`
   Headers: `Content-Type: application/json`, `x-shortcut-token: <SHORTCUT_TOKEN>`
   Body JSON: `{ "text": Dictated Text, "lat": Latitude, "lng": Longitude }`
4. Get Dictionary Value `spoken` from the response
5. Speak Text

`voice-report` returns `{ "spoken": "Got it. Pothole on the inbound Dan Ryan near 47th. Two other drivers reported this today.", "report_id": "…" }`.

Share the Shortcut via iCloud link so judges could install it. During the demo, say "Hey Siri, report a road hazard", speak, and refresh the console map to show the new marker.

### 5.3 Routing rule for roads
Expressways and interstates are generally state (IDOT) roads, not City 311 jobs. In `parse-voice`, after reverse geocoding, if the road name matches an expressway list (I-55, I-57, I-90, I-94, I-290, Dan Ryan, Kennedy, Eisenhower, Stevenson, Bishop Ford, Edens), set `department = "IDOT"` and show "Routed to the state, not 311" in the UI. Verify the exact handoff channel before claiming it in the demo.

Highway dedupe radius is 150 m (drivers report from a moving point); street radius stays 50 m.

---

## 6. Map (Citizen-style, feedback #4) — shared by both platforms

The map is a **shared feature of both platforms**: same data, same markers, different purpose. Residents use it to see problems near them and avoid damaged roads and road work. City governments use it to monitor and manage the ward.

### 6.1 One component, two modes
- One shared `<ReportMap mode="resident" | "city" />`. Both modes read the same `reports` table and draw the same markers, icons, status rings and time badges. Each mode adds its own layers and panels on top.
- `react-map-gl/maplibre` + `maplibre-gl` with the CARTO Voyager GL style (`https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json`); free, requires "© OpenStreetMap contributors © CARTO" attribution. Fallback if it fails in the Lovable preview: `react-leaflet` + CARTO Voyager raster tiles.
- Markers are 44 px circles: glossy category icon in the center (generated set, §11), 3 px ring in status color, small time badge bottom-right ("23d", "2h"). Disputed markers pulse.
- Hazards (ice, snow, flooding) use a dashed `flag-blue` ring and show remaining lifetime ("2h left").
- Cluster at zoom < 15 with a count bubble.
- **Legend:** one small collapsible legend in a map corner (category icon + status color, sentence case). Identical in both modes.
- Do not copy Citizen's actual icons or artwork. Generate your own set in a similar glossy 3D style.

### 6.2 Resident mode (`/` home)
- The map **is** the home screen, with a floating "Report a problem" button.
- **"Heads up near you" is a collapsible bottom sheet** (vaul snap points):
  - Collapsed (default): a 64 px peek bar with a handle and "3 road problems near you".
  - Half: the list of the 3 closest road issues, sorted by distance (e.g. "Road work on E 57th St, Woodlawn to Kimbark, until Fri").
  - Full: the whole list.
  - It collapses automatically when the user pans or zooms the map. Tap the peek bar or drag up to expand.
  - It never covers "Report a problem": the button sits above the peek bar.
- Road problems draw a colored line along the block: red = damaged, ink with a wrench = crew working, dashed blue = ice or snow.
- Filters: one "Filter" button that opens a small menu (All, Road problems, Lights, Trash and rats, Hazards), with a count badge when a filter is on.
- Tap a marker → bottom sheet with photo, status tracker, "8 neighbors are on this", and buttons "Add my +1", "Still broken", "It's fixed".
- No dollars, ever (§7). No turn-by-turn routing; an optional "Open in Maps" link is fine.

**Declutter rule (both platforms).** At most 3 floating elements over the map at once. Filter chips collapse into one "Filter" button with a count badge. The legend is collapsed by default behind an "i" button. The location chip ("Hyde Park") stays small, top left. Everything floating over the map can be dismissed or collapsed.

### 6.3 City mode (`/city`)
- Same map + a block density layer toggle, red flags on blocks with a petition, and the "Now / After plan" toggle.
- **Left priority list:** disputed first, then petitions, then oldest open. Row click → `flyTo` + right panel.
- **Live monitoring strip** above the map: "New in last 24h", "Disputed", "Hazards now" (NumberFlow figures).
- **Right column:** the "2027 plan" cart (§7.4). Clicking a block or marker opens the block popup (§7.3); "See details" opens the full work-order panel (§7.3a).

### 6.4 Real-time
- Both maps subscribe to `reports` inserts and updates via Supabase realtime.
- A new resident report appears on the city map within seconds: the marker drops in with one subtle pulse and "New in last 24h" rolls up.
- Funding a repair in `/city` updates the resident marker and sheet to "The City scheduled this repair".
- Until the `reports` table is applied in Lovable, a same-browser cross-tab fallback (BroadcastChannel / `storage` events) keeps the two-tab demo working.

### 6.5 Seed data
- The disputed 23d pothole sits at **S Woodlawn Ave & E 58th St**, next to Booth's Harper Center.
- Every seeded marker's coordinates must match its address (check each one on the map).

---

## 7. Government Console (`/city`) — Nov 13 rewrite (supersedes §7.1, §7.4 and the §7.8 weights below)

- **Header:** "Fix311 Government Console · for City departments and staff", tabs Map / City Report, city switcher (same cities and phases as the About expansion map), account "City of Chicago · Department staff" (Simulated). Headline: "Every repair, priced and prioritized by AI."
- **KPI strip** (one strip with dividers): Open reports · Urgent (≥70) · Selected projects · Predicted total cost · Predicted crew-days · Schedule (Draft/Published).
- **AI Priority Queue** (right card): every candidate project (one per block) ranked by an urgency score 0–100 (`src/lib/priority.ts`, `src/lib/priority-queue.ts`, view `report_priority` in `docs/sql/011_urgency.sql`): severity from photos 25 · number of reports 20 (log-scaled, capped at 20) · days waiting 15 · safety risk 20 (school zone, dark crosswalk, bike lane, park, station, or the AI safety score) · neighbor petition 10 · "City said complete but still broken" 10. Weights are tunable (Weights panel). Rows: rank, type dot (Road / Streetlights / Trees / Sidewalks), location, score bar, AI predicted cost and time, one reason chip; expandable breakdown. "AI auto-select urgent" checks every project ≥ 70. Summary: "N projects selected · Total predicted cost $X · Total predicted crew time Y days". No budget, no cap. "Why the AI ranked these first": 3 sentences computed from data (not AI).
- **Work order card** (block click): AI predicted cost and time (`src/lib/prediction.ts`: nearest neighbors over ~400 completed City repairs, `src/lib/repair-history.ts`, Simulated), confidence, basis and the 3 most similar past jobs; the engineering estimate (quantities × unit costs) below it; "Add to repair schedule" / "Remove"; road: "Send to CDOT for patching".
- **Publish repair schedule** — "This is what the City will repair next, when, and what it will cost. — City of Chicago". Residents then see "Scheduled by the City · Apr 2027 · predicted $112K". Repair costs and timelines are public.
- **Prediction accuracy** card: cost and time error per quarter computed from the history; "Mark a project completed" adds a demo completion and the model updates.
- **City Report** tab (`/city/report`): year selector, KPIs, monthly spend, spend and construction time by type, most repaired areas (+ heat map), repeat locations, an AI summary ("Written by Claude", saved once per year, Simulated demo summary until generated; aggregates only), Export as PDF (print stylesheet).
- **Official replies** in a report's thread can "Notify everyone on this report" (in-app badge + "Update from the City" banner for residents who reported, +1'd, voted or commented).

## 7. City console (`/city`)

Light theme with an ink navy header branded "Fix311 Government Console", desktop-first (1440 wide), still usable at 1024. Staff reach it through `/city/sign-in`.

**Budget visibility.** Budget figures (menu budget, estimates, dollars) appear **only inside `/city`**. Residents never see dollar amounts anywhere: not on the home screen, the map, the tracker or the timeline. They see status only: "The City scheduled this repair for May 2027."

### 7.1 Layout and the budget bar (the plan works like a shopping cart)
Layout at 1440×900: **left** priority list (~320 px, §7.8), **center** map, **right** "2027 plan" (~360 px). The budget bar is **always visible** directly under the navy header.

Budget bar: one horizontal bar, not six cards. Text (en-US): "$1.50M budget", "$412K planned", "$1.09M left". `flag-blue` solid segments for blocks in the plan; the unplanned rest is a light `sky` track (green is reserved for fixed together). Hover a segment to see its block.
- Hovering a block **not** in the plan (on the map, popup or list) previews its cost as a **striped** segment on the bar.
- "Add to plan" turns the striped segment solid with a spring, and "left" rolls down (NumberFlow).
- The bar never exceeds 100%.

### 7.2 Map + block heat layer
- The shared map in city mode (§6.3) with a block-level choropleth (report density) toggle, red flags on petition blocks, the priority list and the live monitoring strip.
- Filters as icon chips: Road, Streetlights, Trees, Sidewalks, Hazards.
- "Now / After plan" toggle recolors funded blocks.

### 7.3 Block popup (click a block or marker)
A popover anchored on the map, never a page change:
- Block name, e.g. "S Woodlawn Ave, 57th–58th".
- Open problems with category icons: "9 open: 6 road, 2 lights, 1 sidewalk".
- Waiting: "Oldest 23 days, average 14".
- Petition, in marigold: "8 neighbors signed".
- Estimated repair with `AiChip`: "$104K–$121K, most likely $112K", "3 days on site".
- Buttons: **"Add to plan"** (primary) and **"See details"**. If the block is already in the plan, the primary becomes **"Remove from plan"**.
- Over budget: "Add to plan" is disabled and the popup shows "Over by $42K". If the patch-only alternative fits, offer **"Add patch only, $2.1K"**.

### 7.3a See details (full work-order panel)
"See details" opens the full work-order panel. It keeps everything the earlier "Fix this" sheet had:
- Header: block name, report counts by type, average days waiting, residents (if available).
- Photo strip of resident photos for this block.
- `AiChip` "Drafted from 6 resident photos + 19 City reports".
- Line items table (quantity × unit cost = total). **The AI picks the treatment and quantities; prices come from the `unit_costs` table, never from the model.**
- Estimate as a range: "$104K–$121K (most likely $112K)". Time: "3 days on site, Apr–Oct window".
- Alternative row: "Patch only ≈ $2.1K, likely to fail within a season."
- The same "Add to plan" / "Remove from plan" button, plus "Ask CDOT to patch now".

This replaces the earlier "Fix this" funding sheet. Its before/after striped preview now lives on the always-visible budget bar (§7.1).

### 7.3b Estimates are precomputed, not generated on click
- `draft-work-order` runs **once** for every block with open reports (at seed time, or the first time the block is opened) and saves the result in `work_orders` with status `'draft'`.
- It re-runs only when that block's reports change.
- The popup and the panel read the saved draft, so they open instantly.
- Every AI call is logged in `ai_calls`, so we can say "0 AI calls while planning".

### 7.4 The 2027 plan (cart) and Publish (checkout)
**Plan list (right column).**
- "Add to plan" moves the block into the "2027 plan" list. Each row: block name, top category icon, cost, and a small remove button.
- **"Fill by priority"** at the top of the list greedily adds the highest-priority blocks (`report_priority`, §7.8) that still fit the budget. They animate in one by one (150 ms stagger). No AI calls. An "Undo" toast reverts the whole fill.
- Footer: total, item count, **"Publish plan"** (primary), **"Clear plan"** (secondary).

**Publish (checkout).**
- A confirm dialog: "Publish 6 repairs, $1.38M, to residents?" with "Publish plan" / "Not yet".
- On confirm: plan status becomes Published and a toast says "Plan published".
- Every report in a published block gets a `CityReply` in its resident timeline: "The City scheduled this repair for [month] 2027."
- The resident map marker updates via realtime (§6.4).
- **Residents never see dollars.** This brings Publish back into P0 and replaces the earlier "on Fund the resident updates" behavior.

**Data.** Plan membership lives in the database: `work_orders.status` is `'draft' | 'in_plan' | 'published'`, plus `sort_order` for the plan list. Schema changes go in `docs/sql/003_plan.sql` for the user to apply in Lovable.

**Schedule (P2).** Published work orders become a 2027 Gantt-style strip by month.

### 7.5 AI accuracy over time (feedback #5, "keeps learning")
Implement a real, simple calibration loop. Do not claim model retraining.
- Each completed work order stores `estimate_total` and `actual_total`.
- For each treatment type, `calibration_factor = median(actual / estimate)` over the last 20 completed jobs. New estimates multiply by this factor.
- Range width = interquartile range of the same ratios.
- Chart: estimate error (MAPE %) by month over 18 months, falling as jobs accumulate. Seed 60 historical jobs whose error shrinks over time.
- Label the chart "Simulated job history". Caption: "Every finished job tightens the next estimate."

### 7.6 Savings panel (`/city/savings`)
Every number is computed from inputs the judge can see. An "Assumptions" drawer lists each input, its value, and its source (or "Team estimate").

| Metric | Formula |
|---|---|
| Duplicate work avoided | merged +1s × minutes to triage a request × staff hourly cost |
| Wasted dispatches avoided | disputed "completes" caught × cost of a return crew trip |
| Repeat patching avoided | blocks moved from repeat patching to resurfacing × (patches per year × patch cost) − resurfacing cost amortized over its life |
| Budget aimed at need | % of funded dollars on top-quartile blocks by verified reports, vs. even split baseline |

Show four big figures with tiny bar comparisons ("Before Fix311 / With Fix311"). Sliders in the drawer let you change assumptions live, which also answers "how did you get that number?"

### 7.7 Petitions + AI brief
Petitions that hit 8 signatures appear as a list with a red flag on the map. Clicking one calls `petition-brief` and shows a 3-sentence summary, the photos, and a recommended action, with `AiChip`.

---

### 7.8 Priority ranking (AI-assisted, formula-ranked)
**Principle: AI reads each photo once, at intake. Ranking is a transparent formula with no AI calls.**

**Intake (§12.1).** `analyze-photo` adds `severity` (1–5) and `hazard_to` (`cars` | `bikes` | `pedestrians`). A +1 on an existing report makes **no** AI call. Every AI call is logged in `ai_calls` with its function name, so we can state the exact number of AI calls per report.

**Score (0–100)** is a weighted sum of six components, each normalized to 0–1:

| Component | Formula | Source label |
|---|---|---|
| `danger` | severity × hazard multiplier (pedestrians 1.3, bikes 1.2, cars 1.0), normalized | AI read the photo (the only `AiChip`) |
| `trust` | 1 if disputed (City said done, neighbors say no), else 0 | Neighbors |
| `overdue` | days_open ÷ typical_days_for_type, capped at 3× (typical = median days to close per `sr_type`) | City of Chicago data |
| `place` | 1 if within 150 m of a sensitive place in the seeded `places` table (real Hyde Park schools, parks, CTA/Metra stations; "Simulated" if coordinates are approximate) | Map data |
| `community` | log(1 + distinct neighbors + signatures), capped | Neighbors |
| `hazard` | 1 for ice or snow while a weather alert is active | National Weather Service |

Weights live in `priority_weights` (one row per area). Defaults: danger 30, trust 20, overdue 20, place 15, community 10, hazard 5.

**Urgent flags** (hard rules, independent of the score). A report is urgent if any of these is true:
- severity 5 AND `hazard_to = pedestrians`
- ≥ 3 distinct "still broken" verifications on a City-complete report
- ice or snow on an arterial during an active NWS alert
- days_open > 2× typical for its type

**Implementation.** SQL view `report_priority` (`docs/sql/002_priority.sql`) returns `score`, each component's points, `urgent`, and `reasons` (jsonb, ordered by contribution) in plain language: "City said fixed, 3 neighbors say no", "Open 23 days (usually 7)", "Near Bret Harte school", "8 neighbors on this". It is mirrored in `src/lib/priority.ts` with unit tests, so the console can re-sort live.

**Console UI.**
- The left priority list is sorted urgent first, then by score.
- Each row: category icon, address, a red "Urgent" flag when urgent, a thin stacked bar of the six score components in their colors (hover shows the points per component), and the top 2 reasons as chips.
- Only the danger chip carries `AiChip` ("AI read the photo"). Every other reason chip is labeled by its source.
- Urgent reports get a red flag on the map.
- "Why is this urgent?" calls `priority-brief` (§12.8): one sentence, saved to the report, reused until the report changes. Never generated automatically.
- "Priority weights" settings: weight sliders that re-sort the list live with no AI calls, tagged "Your settings".
- Caption under the list: "Ranked by a public formula. AI only reads photos."

## 8. Real-time hazards (ice, snow)

- Categories `ice`, `snow`, `flooding` are reports with `expires_at = now() + 6h`. Each new confirmation extends it by 2h. Expired hazards disappear from the map.
- `weather-alerts` edge function calls `https://api.weather.gov/alerts/active?point=41.7886,-87.5955` (NWS requires a `User-Agent` header with contact info). Cache 10 minutes.
- If an alert is active (e.g., winter weather advisory), show a top banner in both apps and boost hazard markers. In the console, show "Hazard reports last 6h" as a live counter.
- For the demo, seed 3 ice reports on nearby arterials, tagged "Simulated".

---

## 9. Data

### 9.1 Tables (Supabase migration)

```sql
create type report_status as enum ('reported','crew_assigned','city_complete','verified_fixed','disputed');
create type report_source as enum ('photo','voice','shortcut','demo','imported_311');

create table cities (
  id text primary key,               -- 'chicago'
  name text not null,
  status text not null,              -- 'pilot' | 'next'
  center_lat double precision, center_lng double precision,
  open_data_url text,                -- SODA endpoint for 311
  ward_label text default 'Ward'
);

create table request_types (
  city_id text references cities(id),
  sr_type text, category text, department text,
  primary key (city_id, sr_type)
);

create table reports (
  id uuid primary key default gen_random_uuid(),
  city_id text references cities(id) default 'chicago',
  category text not null,            -- pothole, streetlight, trash, rodents, graffiti, sidewalk, tree, ice, snow, flooding, other
  sr_type text, department text,
  severity int check (severity between 1 and 5),
  title text, crew_note text, ai_json jsonb, ai_confidence real,
  lat double precision not null, lng double precision not null,
  address text, ward int, block_id text,
  photo_url text,
  source report_source not null,
  status report_status not null default 'reported',
  city_sr_number text,
  parent_id uuid references reports(id),   -- set when merged as a +1
  plus_ones int default 0,
  expires_at timestamptz,                   -- hazards only
  is_demo boolean default false,
  created_at timestamptz default now()
);

create table report_events (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports(id) on delete cascade,
  kind text,                         -- reported, plus_one, crew_assigned, city_complete, verify_fixed, verify_broken, funded
  actor text, note text, photo_url text,
  created_at timestamptz default now()
);

create table verifications (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports(id) on delete cascade,
  verdict text check (verdict in ('fixed','still_broken')),
  photo_url text not null, lat double precision, lng double precision,
  device_id text, created_at timestamptz default now()
);

create table petitions (
  id uuid primary key default gen_random_uuid(),
  report_id uuid references reports(id),
  threshold int default 8, sent_at timestamptz
);
create table petition_signatures (
  petition_id uuid references petitions(id) on delete cascade,
  device_id text, display_name text, created_at timestamptz default now(),
  primary key (petition_id, device_id)
);

create table blocks (
  id text primary key, ward int, name text,
  min_lat double precision, min_lng double precision,
  max_lat double precision, max_lng double precision,
  residents int
);

create table unit_costs (
  item text primary key, unit text, unit_cost numeric, source text
);

create table work_orders (
  id uuid primary key default gen_random_uuid(),
  block_id text references blocks(id), ward int,
  treatment text, line_items jsonb,
  estimate_total numeric, estimate_low numeric, estimate_high numeric,
  days_on_site int, work_window text, crew text,
  status text default 'draft',       -- draft | in_plan | published (then scheduled, done); see §7.4 and docs/sql/003_plan.sql
  sort_order int,                    -- position in the "2027 plan" list
  scheduled_month date,
  actual_total numeric, completed_at timestamptz,
  is_demo boolean default false
);

create table ward_budgets (
  ward int, year int, menu_total numeric, plan_status text default 'draft',
  primary key (ward, year)
);

create table assumptions (
  key text primary key, label text, value numeric, unit text, source text
);
```

Schema changes: write the SQL to `docs/sql/NNN_name.sql` and paste it into Lovable chat to apply. Do not edit `supabase/migrations/` or `drizzle/` directly (Lovable manages them).

RLS: enable on all tables with permissive anonymous read/insert policies for the demo. Note this in `/about` as a production to-do.

Duplicate search: a SQL function `nearby_open_reports(lat, lng, category, radius_m)` using a haversine expression (or enable `earthdistance`). Exclude `verified_fixed`.

### 9.2 Seed: unit costs
Use the prototype's figures as placeholders, `source = 'Prototype assumption'`: mill 2" & overlay $42/sq yd, pavement markings $3,500/block, ADA ramp $6,000/ramp, pothole patch $2,100/block, contingency 10%. The City publishes an aldermanic menu price list; if you find the current one, replace these and set `source` accordingly.

### 9.3 Seed: real City data (makes the map real)
One-time Node script `scripts/import-311.ts`, run locally by Claude Code, writes into Supabase:
- Source: Chicago Data Portal "311 Service Requests", dataset `v6vf-nfxy`, SODA endpoint `https://data.cityofchicago.org/resource/v6vf-nfxy.json`.
- First fetch `?$limit=1` and print the row so field names are confirmed before mapping (expect fields like sr_number, sr_type, owner_department, status, created_date, closed_date, street_address, latitude, longitude, ward).
- Query: records within ~1.5 km of Harper Center, last 120 days, request types mapped to our categories (`$where=within_circle(location, 41.7886, -87.5955, 1500) AND created_date > '2026-07-15'`, `$limit=5000`).
- Insert as `source = 'imported_311'`, keep `city_sr_number`, map City status to ours.
- Also fill `request_types` from `?$select=distinct sr_type`.
- Set the ward: read `ward` from the imported records nearest Harper Center (most common value among the 20 closest) and write it to `AREA_ID` in `src/lib/config.ts` (default 5, placeholder until this runs).
- Then layer simulated neighbor activity on top (verifications, +1s, petitions) with `is_demo = true`.
- Compute area-level stats in the console from this real data (open counts, average days open by type) and label them "City of Chicago data".

Do the import ahead of time. The demo never depends on the portal being up.

### 9.4 Simulated 311 submission
Do not call the City's live intake during the hackathon. Real requests would create real crew work. `Send to 311` creates the report row, generates a simulated SR number, and logs a `reported` event. The `/about` page notes the production path: Chicago's Open311-style API with an issued key.

---

## 10. Multi-city expansion (pilot → next cities)

- `cities` table drives everything: map center, open-data endpoint, ward label ("Ward", "Council District", "Borough").
- `src/lib/cities/adapter.ts` interface:
  ```ts
  interface CityAdapter {
    id: string;
    fetchRequests(bbox: BBox, since: Date): Promise<Report[]>;
    requestTypes(): Promise<RequestType[]>;
    mapCategory(srType: string): Category;
  }
  ```
- Ship `chicagoAdapter` only. Add disabled entries for 3–4 cities that publish 311 data on open-data portals (status `next`).
- City switcher: a "Chicago" chip with a separate "Pilot" badge next to it (no "Chicago · Pilot" string); other cities show a "Next" badge and open a one-screen preview: "Same app, their 311 data, one adapter file."

---

## 11. Images and icons (feedback #1)

**Best option: real photos taken tonight around Hyde Park** (potholes, a dark streetlight, dumped trash, graffiti). They also give you honest test inputs for the live AI. Compress to WebP, ≤ 300 KB, put in `public/demo/`.

**Fallback: photoreal generated images.** Keep them recognizably Chicago: flat terrain, brick two-flats and greystones, alley garages, CTA-style streetscape, overcast late-autumn light. The current "after" photo shows snow-capped mountains behind the street. Chicago has none, and judges will notice. Replace it.

Prompt template:
> Photorealistic smartphone photo, eye level, of [a 2-foot pothole in the curb lane] on a residential street in Hyde Park, Chicago. Brick two-flat apartment buildings, parked cars, bare trees, overcast November light, flat terrain. No text, no people's faces, no logos.

Generate matched before/after pairs from the same angle (same prompt, add "freshly patched asphalt" for the after).

**Map icon set:** 10 glossy 3D icons (pothole, streetlight, trash bag, rat, spray can, cracked sidewalk, fallen branch, snowflake, ice/car skid, water drop), transparent PNG, 128 px, consistent lighting. Prompt:
> Glossy 3D emoji-style icon of [a snowflake], soft studio lighting, centered, transparent background, no text, consistent style with a set.

Alt text on every photo.

---

## 12. Edge functions

All AI functions are TanStack server functions (`src/server-fns/*.functions.ts`, logic in `src/lib/ai/`). They call Claude through the **Lovable AI gateway** (`https://ai.gateway.lovable.dev/v1/messages`, Anthropic Messages format) with the managed `LOVABLE_API_KEY`, server-side only. Model: `anthropic/claude-haiku-4-5` (`src/lib/ai/models.ts`). 8 s timeout on every AI call, cached fallback on timeout or invalid output, every call logged with its function name (`ai_calls`). Ask for JSON via a JSON schema, validate, and fall back if invalid.

### 12.1 `analyze-photo`
Input: `{ image_base64, media_type, lat, lng }`. Server attaches the allowed `request_types` list for the city.
System prompt (summary): "You classify photos of urban infrastructure problems in Chicago for a 311 request. Choose `sr_type` only from the provided list. Estimate size only if something in the photo gives scale; otherwise null. Keep reasons under 10 words. Return only JSON matching the schema."
Output schema:
```json
{
  "category": "pothole",
  "sr_type": "string from allowed list",
  "department": "CDOT",
  "severity": 4,
  "severity_reason": "Deep, in curb lane, bike hazard",
  "hazard_to": "bikes",
  "size": { "width_in": 24, "depth_in": 4 } ,
  "reasons": { "category": "Dark depression, broken edges", "size": "Compared to curb height" },
  "title": "Pothole in curb lane",
  "crew_note": "≤ 25 words",
  "confidence": 0.86,
  "is_city_issue": true
}
```
If `confidence < 0.6` or `is_city_issue = false`, the UI asks the user to pick the category from tiles.

- `severity` (1–5) and `hazard_to` (`cars` | `bikes` | `pedestrians`) feed the priority score (§7.8). This is the only AI read of a report; ranking never calls the model again.
- A +1 on an existing report makes **no** AI call.
- Model: `anthropic/claude-haiku-4-5` through the Lovable AI gateway, with prompt caching on the system prompt + the request-type list (the gateway supports it and reports cache tokens).
- Every AI call writes a row to `ai_calls` (function name, report id, model, latency, cached or not), so the exact number of AI calls per report can be stated.

### 12.2 `parse-voice`
Input: `{ text, lat, lng, heading, speed }`. Reverse geocode with Nominatim (send a `User-Agent`, ≤ 1 req/s). Apply §5.3 routing. Output: the same schema minus size, plus `spoken` (a one-sentence confirmation).

### 12.3 `voice-report`
Public endpoint for the Shortcut. Checks `x-shortcut-token`. Calls `parse-voice`, runs duplicate search (150 m for highways), inserts or +1s, returns `{ spoken, report_id }`.

### 12.4 `find-duplicates`
Input `{ lat, lng, category }` → calls `nearby_open_reports` → returns up to 3 matches with photo, +1 count, days open.

### 12.5 `draft-work-order`
Input `{ block_id }`. Gathers the block's open reports, AI summaries and up to 6 photos. Model returns `{ treatment, quantities: {item: qty}, rationale[3], alternative }`. Server multiplies by `unit_costs`, adds contingency, applies `calibration_factor` and range (§7.5), and stores a draft `work_orders` row.

### 12.6 `petition-brief`
Input `{ petition_id }` → 3-sentence brief + recommended action, JSON.

### 12.7 `weather-alerts`
See §8. Returns `{ active: bool, headline, severity, expires }`.

### 12.8 `priority-brief`
Input `{ report_id }` → one plain-language sentence explaining why the report is ranked where it is, built from the `report_priority` reasons. Called only when staff click "Why is this urgent?". Saved on the report and reused until the report changes. Logged in `ai_calls`.

---

## 13. Acceptance tests

**30-second test (resident, phone viewport).** A stranger opens `/` (it is the resident home; no door to tap), taps "Report a problem", taps the Pothole tile, sees the AI fill the fields, taps "Add my +1", sees the tracker. ≤ 30 s, no instructions.

**First-screen test.** On a phone, `/` shows the one line "Snap a street problem. We'll file it with 311.", the map (≥ 60% visible), the collapsed "Heads up" peek bar and the Report button, with ≤ 3 floating elements over the map and no Government link. On desktop, the same app sits in the phone frame with the side panel and the "Government" nav link text link.

**Console test.** On desktop, open `/` in one tab, click "Government" nav link, sign in with the demo account. Click the reddest block: the popup opens instantly with open problems, waiting time, the petition and the saved estimate ("$104K–$121K, most likely $112K", `AiChip`). Hover it and see the striped preview on the budget bar; click "Add to plan" and watch the segment go solid and "left" roll down. Try "Fill by priority", then "Undo". Click "Publish plan", confirm "Publish plan". In a second tab, open the resident report and see "The City scheduled this repair for May 2027." as a official reply in the timeline, with no dollar amounts. The AI call log shows 0 calls during planning.

**Two-tab realtime test.** Open `/` and `/city` in two tabs. Submit a pothole in the resident tab; it appears on the city map without a refresh (marker drops in with one pulse, "New in last 24h" rolls up). Fund it in the city tab; the resident marker and sheet change to "The City scheduled this repair" without a refresh.

**Live AI test. Upload a real photo taken tonight; fields fill within 8 s or the fallback appears.

**Voice test.** "Hey Siri, report a road hazard" on a real iPhone creates a marker visible after a console refresh.

**Honesty test.** Every simulated number, record, or image on screen carries a "Simulated" / "Assumption" / "City of Chicago data" tag.

---

## 14. Build order (judging is 11/13)

**P0 — must work for the demo**
1. Lovable scaffold, GitHub connect, migrations, seed unit costs + demo rows.
2. `/` is the resident home + two separate platforms (resident "Fix311", staff "Fix311 Government Console" behind `/city/sign-in`, linked only from the desktop "Government" nav link text link).
3. Resident 3-screen flow with `analyze-photo` live + cached demo tiles + visible AI fill.
4. Map with markers (§6) using imported real 311 data (§9.3).
5. Report tracker with before/after + verify buttons.
6. Console: always-visible budget bar, block popup with the precomputed estimate → "Add to plan" (striped preview → solid) → "Fill by priority" → "Publish plan" → resident reports show the scheduled repair.

**P0.5 — right after the P0 console**
- Priority ranking (§7.8): intake adds `severity` + `hazard_to`, `report_priority` view + `src/lib/priority.ts` with tests, the priority list with score bars and reason chips, urgent flags on the map. Then the "Priority weights" weight sliders. `priority-brief` last.

**P1 — big wins if time allows**
7. In-app voice report, then the Siri Shortcut.
8. Ice/snow hazards + NWS banner.
9. Savings panel with assumptions drawer.
10. AI accuracy chart with calibration loop.
11. "Compare with the 311 form" toggle.

**P2 — polish**
12. City switcher + expansion preview.
13. Petitions → `petition-brief`.
14. Gantt schedule.

---

## 15. Lovable ⇄ Claude Code workflow

1. In Lovable, create the project with a short scaffold prompt: "Create a React app called Fix311 with Lovable Cloud enabled, two route groups /resident and /city, a landing page at / with two large buttons, Tailwind and shadcn/ui, and the Public Sans font." Let Lovable generate it.
2. Project settings → Git → GitHub → connect. Lovable creates the repo and starts two-way sync.
3. `git clone`, `npm install`, add `CLAUDE.md` at root and this file at `docs/SPEC.md`, commit, push.
4. Run Claude Code locally: "Read CLAUDE.md and docs/SPEC.md. Do P0 step N." Work one P-step per session; `npm run build` before each push.
5. Push to `main`. Check the Lovable preview updates. Use Lovable chat only for small visual tweaks, and `git pull` before the next Claude Code session.
6. `LOVABLE_API_KEY` is a managed Lovable secret (AI gateway). Set `SHORTCUT_TOKEN` in Lovable Cloud for the Siri endpoint.
7. Publish from Lovable and demo the published URL. Keep a screen recording as a backup in case venue Wi-Fi fails.
