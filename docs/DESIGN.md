# Fix311 — Design system

> **Nov 13 update (supersedes conflicting text below).** The staff side is the City of Chicago's
> **Government Console** ("for City departments and staff"), not a ward office tool: no "ward",
> "ward office" or "alderperson" in the UI. There is **no fixed budget** (the $1.5M menu budget, budget
> bar, presets, sliders and over-budget logic are removed). The console ranks every candidate repair in
> an **AI Priority Queue** (urgency score 0–100), predicts each repair's cost and time from past City
> repairs, and publishes a **repair schedule**. **Repair costs and timelines are public**: residents see
> "Scheduled by the City · Apr 2027 · predicted $112K". Sections below still describe the old ward/budget
> design where not yet rewritten.


Read this before any UI work. SPEC §2 is the summary; this file is the rulebook.
Status: approved 2026-11-12 with team edits. Tokens are implemented in `src/styles.css` (Phase D).

---

## 1. Concept

The resident app is a friendly, photo-led "fix my street" app that feels like a food-delivery help flow: one question per screen, big photo, bottom sheet, done. The city console is a calm, dense, map-led command center for City staff: light canvas, ink navy header, numbers in tables and bars. They are **two separate platforms** from the same city, not two modes of one app:
- **Fix311** (residents, `/`): light, photo-led. `/` IS the resident app (no landing split); `/resident` is an alias.
- **Fix311 Government Console** (staff, `/city`): navy header, staff-only, reached through `/city/sign-in`.

The resident app never links to the console on phones (City staff use a PC). On desktop the only way in is a small "Government" nav link text link at the bottom right of the page. There is no role toggle; the demo uses two browser tabs. **Budget dollars never appear on resident surfaces.** Residents see status only: "The City scheduled this repair for May 2027."

**Declutter the map (both platforms).** The map is the hero, so at most 3 elements float over it at once, and every one of them can be collapsed or dismissed. Filter chips collapse into one "Filter" button with a count badge when a filter is on; the legend stays collapsed behind an "i" button; the location chip ("Hyde Park") is small, top left; "Heads up near you" is a bottom sheet that rests as a 64 px peek bar and never covers "Report a problem". On map screens the map stays at least 60% visible.

**Community is the core idea.** A pothole is not one person's complaint; it is neighbors noticing together, the City answering, and the street getting fixed together. Every screen that shows a report also shows the people around it.

What the two apps share, and where they split:

| | Resident (`.theme-resident`) | City console (`.theme-city`) |
|---|---|---|
| Form factor | Mobile app (installable PWA). Phones: full-screen, no Government link. Desktop: the app in a 390×844 phone frame as the hero (scales down on short windows), side panel with headline, compact ImpactFlow, QR, Siri caption; "Government" nav link text link bottom right | Desktop website, full width. 1440×900 primary, usable at 1024; below 1024 a notice bar "The Government Console is built for desktop" |
| Canvas | `paper` #F7F9FB, photos full-bleed | `canvas` #EEF2F6, white panels with hairlines |
| Brand | "Fix311" | "Fix311 Government Console" |
| Header | Home: one line, the star + "Snap a street problem. We'll file it with 311."; nothing else above the map. Flow screens draw their own top bars | 56 px ink navy bar (the only dark surface): brand, "Map" nav, account chip + Sign out |
| Money | Never shown | Budget bar (always visible), block popup estimates, "2027 plan" cart |
| Base size | 16 px body | 14 px body |
| Shape | Soft: 28 px sheets, pill buttons | Tight: 10 px panels, 8 px buttons |
| Hero | One photo or the map | The map, ~60% of the width |
| Shared | Public Sans, flag palette, status colors, map markers, `AiChip`, `ActivityTimeline` | same |

### Layout sketches

Resident home, desktop hero (1440×900). The page backdrop carries the two light-blue stripes of the Chicago flag; the phone sits across them like the flag's stars:
```
┌──────────────────────────────────────────────────────────────────────┐
│              ╭────────────╮                                          │
│              │ 9:41  ▬▬  ▮│     ★ Fix311                             │
│░░░░░░░░░░░░░░│★ Snap a st…│░░░  See a street problem? Snap a ░░░░░░░░│ ← sky stripe
│              │[Hyde Park ⓘ]  [Filter]  photo. We'll get it to 311.   │
│              │   ● ◉  ●   │     Then follow it with your neighbors   │
│              │     ●   ●  │     until it's fixed.                    │
│              │            │     (MR)─(◉◉◉)─(⌂)─(✓)  one report → …   │
│░░░░░░░░░░░░░░│(Report a p…)│░░  [QR] Open on your phone ░░░░░░░░░░░░░│ ← sky stripe
│              │▔ 3 road pro…│     Driving? Say "Hey Siri, …"           │
│              ╰────────────╯                       Government (nav) │
└──────────────────────────────────────────────────────────────────────┘
```

Resident home, phone (390×844): one line on top, the map below it (≥ 60% visible), ≤ 3 floating elements (location chip with the legend "i", Filter button, the Report button above the "Heads up" peek bar).
```
┌──────────────────────────┐
│ ★ Snap a street problem. We'll file it with 311.
├──────────────────────────┤
│ [◎ Hyde Park ⓘ]  [Filter²]│
│        ●     ◉           │
│    ●      ●     ●        │
│                          │
│  (   Report a problem   )│
│ ▔▔ 3 road problems near you ⌃│ ← 64 px peek; half / full snap points
└──────────────────────────┘
```

Resident, report sheet (the AI moment):
```
┌──────────────────────────┐
│  [ photo, full-bleed ]   │
│                          │
├──╮────────────────────╭──┤  ← 28 px sheet corners
│   Here's what we'll send │
│   Problem      Pothole ★AI
│   dark depression, broken edges
│   Request type …       ★AI
│   Department   CDOT    ★AI
│   Size  ~2 ft × 4 in   ★AI
│   Urgency  (High)      ★AI
│   [map thumb] S Woodlawn & E 58th  Change
│ ┌──────────────────────┐ │
│ │ ◉◉◉◉ 4 neighbors already reported this
│ └──────────────────────┘ │
│  (     Add my +1      )  │  ← 56 px lake pill
└──────────────────────────┘
```

City console:
```
┌────────────────────────────────────────────────────────────┐
│ ★ Fix311 Government Console   Map        [City of Chicago · Department staff] Sign out │ ← ink navy
├────────────────────────────────────────────────────────────┤
│ $1.50M budget  ████▓▓▓▒▒▒░░░░░░  $412K planned  $1.09M left    │ ← always visible
├────────────┬─────────────────────────────┬─────────────────┤
│ Priority   │          map (Voyager)      │ 2027 plan       │
│ ▸ Urgent … │   ● ●  ┌───────────────┐    │ [Fill by prio.] │
│ ▸ S Ellis  │        │ S Woodlawn …  │    │ S Woodlawn $112K│
│ ▸ …        │   ◉    │ 9 open  ★AI   │    │ E 57th   $412K  │
│            │        │ [Add to plan] │    │ Total · Publish │
│ ~320 px    │        └───────────────┘    │ ~360 px         │
└────────────┴─────────────────────────────┴─────────────────┘
```
*Clicking a block opens the block popup; "Add to plan" puts it in the cart (§6d). Alignment: left-aligned everywhere. Centered text only on the staff sign-in card and the "Sent" check screen.

---

## 2. Color

All colors are defined as oklch in `src/styles.css` (Lovable convention). Hex here is the source of truth.

### Base palette

| Token | Hex | Role | Text on it |
|---|---|---|---|
| `lake` | `#0E6E9E` | **Primary.** Buttons, links, focus ring, selected tab | White (5.6:1) |
| `lake-deep` | `#0A587F` | Button hover/pressed | White |
| `flag-blue` | `#41B6E6` | Fills, badges, map rings, "City says done", chart primary | Ink only (never white) |
| `sky` | `#E6F5FC` | Light tint: AI-filled rows, resident accents, selected map row | Ink |
| `flag-red` | `#E4002B` | **Problems only:** reported, still broken, disputed, alerts. Also the brand star | White (4.9:1) |
| `red-tint` | `#FDE8EC` | Background behind a "Still broken" tag or alert banner | `flag-red` for icons, ink for text |
| `marigold` | `#F2A541` | **Community only:** neighbor avatars, +1s, petition progress | Ink only |
| `marigold-tint` | `#FEF3E2` | Background of the neighbor banner and `NeighborStack` row | Ink |
| `marigold-ink` | `#8A5300` | Marigold-family text on white ("+1 from you") | — (6.3:1 on white) |
| `fixed-green` | `#2FA36B` | Verified fixed: rings, fills, check marks | Ink only |
| `green-ink` | `#1E7A4E` | Green text ("Fixed together") | — (5.3:1 on white) |
| `ink` | `#14213D` | Text; city header background | White |
| `steel` | `#5B6B82` | Secondary text, icons | — (5.2:1 on paper) |
| `hairline` | `#DDE3EA` | Borders, dividers, table rules | — |
| `paper` | `#F7F9FB` | Resident background | — |
| `canvas` | `#EEF2F6` | City console background (cooler and greyer than paper, so the two apps don't blur) | — |
| `white` | `#FFFFFF` | Sheets, panels, cards | — |

**Blue = the City, marigold = neighbors, green = fixed together, red = a problem.**

Rules:
- `lake` is the only button color. `flag-blue` never carries white text.
- `flag-red` appears only when something is wrong. No red "Delete"-style decoration, no red for brand flourishes except the star mark.
- Marigold is only for neighbors and community. It is never a status color.
- Warmth comes from photos, neighbor avatars, and marigold. No cream backgrounds, no terracotta, no gradients.

### Status colors (everywhere: map rings, tracker, tags, charts)

| Status | Color | Non-color cue (so it isn't color-only) |
|---|---|---|
| Reported | `flag-red` | Solid ring |
| Crew assigned | `ink` | Solid ring + wrench glyph (tracker and marker badge) |
| City says done | `flag-blue` | Solid ring + single check |
| Verified fixed | `fixed-green` | Solid ring + double check |
| Disputed ("City says done, still broken") | `flag-red` | Pulse + "!" badge |
| Hazard (ice, snow, flooding) | `flag-blue` | **Dashed** ring + "2h left" badge |

Budget bar (city): funded projects are `flag-blue` blocks with 2 px gaps (blue = the City spending); the unfunded rest is a `sky` track. SPEC §7.1 said "remaining in green", but green is reserved for fixed together.

Reported and disputed are red because they are problems. City says done is blue because the City said it. Verified fixed is green because neighbors confirmed it together.

### shadcn variable mapping (Phase D)

| shadcn var | Resident | City |
|---|---|---|
| `--background` | paper | canvas |
| `--card` / `--popover` | white | white |
| `--primary` / `--primary-foreground` | lake / white | lake / white |
| `--secondary` | sky | `#E4EAF0` |
| `--accent` | sky | sky |
| `--destructive` | flag-red | flag-red |
| `--muted-foreground` | steel | steel |
| `--border` / `--input` | hairline | hairline |
| `--ring` | lake | lake |
| `--chart-1…5` | flag-blue, marigold, fixed-green, flag-red, steel (marigold only for neighbor series) | same |

---

### Priority ranking (console)

Score bar component colors: a **categorical set**, used only for the six score components (SPEC §7.8) and never for status. Validated with the dataviz palette checker in this order (adjacent pairs pass normal-vision and CVD separation). Red is not in the set; red stays for problems and the Urgent flag.

| Order | Component | Color | Hex |
|---|---|---|---|
| 1 | Danger (AI read the photo) | Deep violet | `#5E4BA8` |
| 2 | Trust (disputed) | Plum | `#B24C8E` |
| 3 | Overdue | Olive | `#7A9A2E` |
| 4 | Place (near a school, park, station) | Teal | `#0086A0` |
| 5 | Community | Amber (deep) | `#C07514` |
| 6 | Hazard (ice, snow) | Lake blue (deep) | `#1F7FC4` |

- Thin stacked bar, 6 px, fully rounded ends, 1 px white gaps between segments, widths proportional to points. All six colors are at least 3:1 on white (validator: all checks pass, adjacent CVD ΔE ≥ 8.2), and the bar still ships with hover/focus tooltips ("Danger 21 pts") so identity never relies on color alone.
- **Urgent flag:** a small `flag-red` pill with a white flag glyph and the word "Urgent", `text-caption` semibold. On the map, a marker shows ONE red badge at its top-right: the flag when urgent (console), otherwise "!" when disputed; both reasons are in its accessible name.
- **Reason chips:** `bg-muted`, `text-caption`, the reason in `ink` plus its source label in `steel`: "AI read the photo" (danger only, with `AiChip`), "Neighbors", "City of Chicago data", "Map data", "Weather alert". Top 2 per row.
- **Copy:** caption under the queue: "Ranked by a public formula" (AI supplies inputs: photo severity, the safety score, and cost/time predictions; it never sets the order) Settings panel title "Priority weights", tagged "Your settings". Button "Why is this urgent?" (never auto-runs).

## 3. Type

**Public Sans Variable** only (`@fontsource-variable/public-sans`, self-hosted, weights 100–900). No second family, no monospace.

- `font-variant-numeric: tabular-nums` on every number (set on `body`; this also keeps NumberFlow digits from jittering): money, counts, dates, time badges, table cells. Set globally on `.num` and on every data token below.
- Sentence case everywhere: buttons, tabs, headers, tags. No all-caps, no letter-spaced eyebrow labels.
- Max line length 60 ch on resident, 80 ch on city.

### Resident scale (base 16, ratio ~1.25)

| Token | Size / line-height | Weight | Tracking | Use |
|---|---|---|---|---|
| `display` | 40 / 44 | 800 | −0.025em | Landing doors, "Sent" screen |
| `title-1` | 28 / 32 | 750 | −0.02em | Screen question ("What's wrong?") |
| `title-2` | 20 / 26 | 700 | −0.01em | Sheet title, card title |
| `body` | 16 / 24 | 400 | 0 | Body copy |
| `body-strong` | 16 / 24 | 600 | 0 | AI field values, button labels (17 / 24 on 56 px buttons) |
| `caption` | 13 / 18 | 500 | 0.005em | AI reasons, timestamps, field labels |
| `data-xl` | 48 / 48 | 800 | −0.03em | Big figures ("8 neighbors") |
| `data` | 16 / 20 | 650 | 0 | Inline numbers, SR number |

### City scale (base 14, ratio ~1.2, denser)

| Token | Size / line-height | Weight | Tracking | Use |
|---|---|---|---|---|
| `title-1` | 22 / 28 | 700 | −0.015em | Page title |
| `title-2` | 16 / 22 | 650 | −0.005em | Panel title |
| `body` | 14 / 20 | 400 | 0 | Body, table text |
| `body-strong` | 14 / 20 | 600 | 0 | Row labels, button labels |
| `caption` | 12 / 16 | 500 | 0.01em | Axis labels, tags, meta |
| `data-xl` | 36 / 40 | 750 | −0.025em | Budget remaining, savings figures |
| `data` | 13 / 18 | 550 | 0 | Table numbers, time badges |

Weight is the hierarchy tool, not color: titles stay `ink`, secondary text drops to `steel`, never to light grey.

---

## 4. Shape and depth

Radius follows hierarchy: the bigger and more "on top" a surface is, the softer it is. Never one radius for everything.

| Element | Resident | City |
|---|---|---|
| Bottom sheet / side panel | 28 px (top corners only) | 10 px panel, 0 px when docked to an edge |
| Photo, card | 20 px | 8 px |
| Photo tile, map thumbnail | 16 px | 6 px |
| Input, segmented control | 12 px | 6 px |
| Primary button | pill (999), 56 px tall | 8 px, 36 px tall |
| Chip, tag, `AiChip` | pill | 4 px |
| Avatar, map marker | circle | circle |
| Time badge on marker | pill | pill |

**Depth.** One shadow, `--shadow-float`, used only for things that float above other content: bottom sheets, popovers, tooltips, map markers, the floating "Report" button.

```
--shadow-float: 0 1px 2px rgb(20 33 61 / 0.08), 0 12px 32px -8px rgb(20 33 61 / 0.22);
```

Cards and panels sit flat: white on paper/canvas, or a 1 px `hairline` border. No hover lift, no shadow under cards. Grouping is done with tint (sky, marigold-tint) and spacing, not boxes.

Spacing: 4 px base. Resident uses 16 / 24 px gutters; city uses 12 / 16 px.

**Focus.** `outline: 2px solid lake; outline-offset: 2px` on every interactive element via `:focus-visible`. On the ink header, the outline switches to `flag-blue`.

---

## 5. Motion

Library: `motion` (`motion/react`) for component animation; maplibre's own camera for the map; NumberFlow for digits.
Everything except the landing `ImpactFlow` answers a user action.

| # | Animation | Trigger | Duration / easing |
|---|---|---|---|
| 1 | Compact `ImpactFlow` in the desktop hero panel: 4 steps light up in order, the connecting line draws, neighbor avatars pop in at step 2. Never blocks anything (pointer-events none) | Page load, once per session | 2.4 s total; each step 400 ms, 200 ms gap; ease-out |
| 2 | `AiFieldReveal`: each field resolves from a skeleton to its value, then its reason line fades in | `analyze-photo` returns (user tapped a tile or took a photo) | 250 ms stagger; value 320 ms ease-out (opacity + 4 px y); reason +120 ms, 200 ms |
| 3 | Bottom sheet open / close | Tap marker, finish photo | vaul default spring (~500 ms) |
| 3a | "Heads up near you" sheet snaps between peek (64 px), half and full; snaps back to peek when the map moves | Tap the peek bar, drag, or pan/zoom the map | vaul snap-point spring (~400 ms); reduced motion = instant |
| 4 | `StatusTracker` advance: line fills to next node, node fills and scales 1 → 1.12 → 1 | Status changes | Line 600 ms ease-in-out; node 220 ms |
| 5 | `BudgetBar` hover preview: a block not in the plan shows its cost as a striped `flag-blue` segment on the always-visible bar | Hover a block (map, popup, list) | 150 ms fade in; no layout jump |
| 5a | Add to plan: the striped segment turns solid with a spring and "left" rolls down | Click "Add to plan" | Spring (stiffness 170, damping 26, ~700 ms); stripes → solid 200 ms; NumberFlow ~900 ms |
| 5b | Fill by priority: blocks animate into the plan list and onto the bar one by one | Click "Fill by priority" | 150 ms stagger per block; same spring as 5a; reduced motion: all at once |
| 5c | Publish: confirm dialog, then a "Plan published" toast | Confirm "Publish plan" | Dialog 200 ms; sonner default toast |
| 6 | Add my +1: your avatar slides into `NeighborStack`, count rolls 4 → 5 | Tap "Add my +1" | 300 ms spring; NumberFlow 600 ms |
| 7 | Map `flyTo` selected report | Select marker or list row | 1200 ms, curve 1.4 |
| 8 | Selected marker grows 44 → 56 px, ring 3 → 4 px | Select marker | 180 ms ease-out |
| 9 | "Sent" check stroke draws | Tap "Send to 311" | 500 ms ease-out |
| 10 | `CityReply` bubble appears in the timeline | Console sends a reply | 240 ms (opacity + scale 0.96 → 1) |
| 11 | Disputed marker pulse | Status = disputed (a state signal, not decoration) | 1.6 s loop, ring scales 1 → 1.6, fades out |
| 12 | `BeforeAfter` slider | Drag | Direct manipulation, no easing |
| 13 | Button press | Pointer down | scale 0.98, 80 ms |
| 14 | Toasts | Action confirmed | sonner default |
| 15 | New marker drop-in: the marker scales 0.6 → 1 and its ring gives **one** subtle pulse (one-shot, never loops) | A report arrives over realtime or the cross-tab fallback | ~600 ms total, ease-out. Reduced motion: appears in place, no pulse |
| 16 | Road lines (resident mode): the colored line along a damaged block fades in with its marker | Map load, filter change | 200 ms opacity only; no drawing animation |

Not allowed: scroll-triggered fade-ups, hover lifts on cards, animated gradients, parallax, looping decoration.

**Reduced motion** (`prefers-reduced-motion: reduce`): wrap the app in `<MotionConfig reducedMotion="user">`; `ImpactFlow` renders in its final state; AI fields appear together with no stagger; map uses `jumpTo` instead of `flyTo`; the disputed pulse becomes a static double ring; NumberFlow jumps (its `respectMotionPreference` default).

---

## 6. Signature moments

Boldness goes in four places. Everything else stays quiet.

**a. The AI filling the 311 request, field by field.** The sheet shows six labeled rows: Problem, City request type, Department, Size, Urgency, Location. Each row resolves in turn (motion #2) and carries an `AiChip` and a one-line reason in `caption` ("Dark depression, broken edges"). AI-filled rows sit on a `sky` tint. Tapping a row edits it; the chip then changes from "AI" to "Edited" in `steel`, and the tint goes away. The `AiChip` mark is the Chicago flag's six-pointed star in `lake` (not a sparkle), so AI reads as "the City's helper", not a generic AI glyph.

**b. The map, shared by both platforms.** One `<ReportMap mode="resident" | "city" />` on the CARTO Voyager basemap: same data, same markers, different purpose (SPEC §6). Markers are 44 px glossy circles: category icon in the center (generated set in `public/icons/`), 3 px status ring, `ink` pill time badge bottom-right ("23d", "2h left"). Disputed markers pulse. Selecting one runs a smooth `flyTo` and opens the sheet (resident) or right panel (city).
- *Resident mode* is the home screen: floating "Report a problem" button, a "Heads up near you" card with the 3 closest road issues, and road problems drawn as a line along the block (red = damaged, `ink` with a wrench = crew working, dashed `flag-blue` = ice or snow). Filter chips: All, Road problems, Lights, Trash and rats, Hazards. No dollars.
- *City mode* adds the block density layer, red petition flags, the "Now / After plan" toggle, a priority list (disputed, then petitions, then oldest), and a live strip ("New in last 24h", "Disputed", "Hazards now" as NumberFlow figures).
- *Legend:* one small collapsible legend in a map corner, identical in both modes: category icon + status color, sentence case labels ("Reported", "Crew assigned", "City says done", "Fixed together", "Still broken", "Hazard"). Collapsed by default to a "Legend" chip; it never covers the floating Report button or the city panels.
- *Real-time:* a new report drops into the other platform's map within seconds (motion #15).

**c. Neighbors together.** `NeighborStack` (overlapping 32 px avatars with a 2 px white border, newest gets a marigold ring) appears wherever a report appears: "8 neighbors are on this with you." `ActivityTimeline` tells the same story in both apps, and `FixedTogether` closes it with names, not just a status.

**d. The plan is a shopping cart (city).** The budget bar sits under the navy header at all times: "$1.50M budget", "$412K planned", "$1.09M left". Clicking a block on the map opens a popover with its open problems, waiting time, petition (marigold) and the saved estimate with `AiChip` ("$104K–$121K, most likely $112K"). Hovering a block previews its cost as a striped segment on the bar; "Add to plan" turns the stripes solid with a spring and rolls "left" down. "Fill by priority" drops the top-priority blocks that still fit into the "2027 plan" list one by one. "Publish plan" is the checkout: a confirm dialog, then every affected resident report gets a official reply "The City scheduled this repair for May 2027." Estimates are precomputed, so planning makes zero AI calls; residents never see dollars.

### Community components

| Component | What it shows |
|---|---|
| `NeighborStack` | Up to 5 avatars + "+3", and one sentence: "8 neighbors are on this with you". Marigold-tint row |
| `ActivityTimeline` | Vertical, real sequence: resident report (photo thumb) → neighbors joined (avatars + photo thumbs) → city reply bubble → repair scheduled (date) → verify (button). Node color = status. Used in both apps: resident reads it, city adds to it |
| `CityReply` | A chat-style bubble from "City of Chicago" with a small City mark, `ink` text on `white` with a `lake` left edge, time stamp, and a "Simulated" tag |
| `FixedTogether` | Before/after photos, then three people in a row: who reported (resident avatar), who fixed it (crew), who confirmed it (neighbor avatars). Green check, "Fixed together" in `green-ink` |
| `ImpactFlow` | One resident → neighbors → City government → fixed together. A true sequence, so step numbers 1–4 are allowed here. It is the only landing-page animation. It plays beside or behind the two door buttons, which are visible and clickable from the first frame; the animation never covers them, never captures pointer events (`pointer-events: none`), and never delays them |

Avatars: initials on soft tints (marigold-tint, sky, a light green). No stock or AI-generated faces.

No ward numbers in the UI (Nov 13). The pilot area's DB id is `AREA_ID` in `src/lib/config.ts`. The 311 import step (SPEC §9.3) sets it from the `ward` field of the records nearest Harper Center.

---

## 7. Anti-default review

Checked the plan against common tells of AI-generated design. Where the first draft matched one, it was revised.

| Tell | Status in this plan |
|---|---|
| Purple / indigo gradients | None. No gradients anywhere. Palette is the Chicago flag plus marigold |
| Near-black + one neon accent | None. No dark themes (team override). The only dark surface is the ink navy city header, and it is navy, not #0B0B0B |
| Warm cream + terracotta | None. Paper is a cool #F7F9FB; warmth comes from photos and marigold |
| Identical rounded cards, same shadow | Radii change by hierarchy (§4). One shadow, only on floating layers. Cards are flat. **Revised:** the first draft of the city console had a row of 6 KPI cards; replaced by one budget bar strip (as SPEC §7.1 asks) |
| ALL-CAPS eyebrow labels | None. Sentence case everywhere. Field labels are `caption` in `steel`, sentence case |
| Monospace data labels | None. Public Sans with tabular numerals, including SR numbers and time badges |
| "A · B · C" meta strings | **Revised:** SPEC's city chip "Chicago · Pilot" becomes a "Chicago" chip with a separate "Pilot" badge. Report meta ("Pothole · 23d · Ward 5") is shown as an icon + value per item, or as separate tags |
| Arrows appended to buttons | None. Buttons say what happens; no "→" |
| 01 / 02 / 03 on non-sequences | Only on `ImpactFlow`, which is a real sequence. `StatusTracker` and `ActivityTimeline` use status glyphs, not numerals |
| Fade-up on every section | None. One orchestrated moment (landing). All other motion answers an action (§5) |
| Inter / system font | Public Sans Variable, self-hosted. The Google Fonts link in `__root.tsx` is removed in Phase D |
| Sparkle ✨ AI icon | **Revised:** `AiChip` uses the Chicago six-pointed star instead |
| Hazard ring same blue as "City says done" | **Revised:** hazards use a dashed ring, so status is not color-only |

---

## 8. Copy rules

- Plain verbs, sentence case, no filler. Write for a resident standing on a curb.
- ≤ 2 lines of body text per card; captions ≤ 8 words.
- Buttons say exactly what happens, and the result uses the same verb: "Send to 311" → "Sent to 311". "Add my +1" → "You're on it with 8 neighbors". "Add to plan" → "Remove from plan"; "Fill by priority" (with an "Undo" toast); "Publish plan" → "Plan published" (confirm with "Publish plan" / "Not yet"); "Clear plan"; "See details". Over budget: "Over by $42K", and if it fits, "Add patch only, $2.1K". Budget bar text: "$1.50M budget", "$412K planned", "$1.09M left". "Still broken" / "It's fixed". "Sign in" (staff demo account).
- Repair costs and timelines are public (Nov 13): residents see "Scheduled by the City · Apr 2027 · predicted $112K". Earlier rule, superseded: "funded $112K".
- Name things the way residents do: "City request type", not "sr_type"; "City government", not "admin".
- Numbers are figures, not words: "8 neighbors", "23 days", and in the console "$1.21M left".
- Honesty tags, exact wording: "Simulated", "Assumption", "City of Chicago data". Tag every simulated or assumed number, record, or image.
- Errors say what happened and what to do: "Couldn't read the photo. Pick what you see." Never apologize, never "Oops".
- Empty states invite an action: "No reports on your block yet. Report the first one."

---

## 9. Libraries (Phase B)

| Library | Used for |
|---|---|
| `motion` (`motion/react`) | Field-by-field AI reveal, status tracker advancing, budget bar movement, `ImpactFlow`, +1 avatar slide |
| `@number-flow/react` | Animated money and counts: budget remaining, savings figures, neighbor counts |
| `maplibre-gl` + `react-map-gl` (`react-map-gl/maplibre`) | Both maps, CARTO Voyager GL style, with "© OpenStreetMap contributors © CARTO" attribution. Client-only (SSR). Fallback: `react-leaflet` + CARTO Voyager raster tiles |
| `@fontsource-variable/public-sans` | Self-hosted Public Sans Variable, replaces the Google Fonts link |
| `date-fns` | "23d", "2h left", "May 2027" labels (already installed) |
| shadcn `drawer` (vaul) | Resident bottom sheets: report confirmation, marker details (already present) |
| shadcn `sheet` | City right panel for work orders (already present) |
| shadcn `sonner` | Confirmation toasts (already present) |
| shadcn `chart` (recharts) | AI accuracy chart, savings before/after bars (already present) |
| shadcn `tooltip` | Budget bar segment hover, assumption sources (already present) |
| shadcn `toggle-group` | Map category filters, "Now / After plan" (already present) |
| shadcn `progress` | Petition progress "6 of 8 neighbors" (already present) |
| shadcn `tabs` | City console sections (already present) |
