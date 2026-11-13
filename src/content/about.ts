/**
 * Content for the About page ("/"). SKELETON by the orchestrator, filled by Subagent E with
 * researched, cited content (researched 2026-11-13; sources as comments AND in source/sources).
 * Subagent D renders it. Keep the exported names and types stable; optional fields added:
 *   Figure.note, hero.problemSource, ai.perReportNote (see the report back to the orchestrator).
 * Locale: every number is written en-US. No ward number appears here (WARD lives in src/lib/config.ts).
 */

export type Tag = "Assumption" | "Simulated" | "City of Chicago data" | "Unverified" | "Source";

export type Source = { label: string; url: string };

export type Figure = {
  /** The big figure as shown, en-US formatted, e.g. "2.2M". */
  value: string;
  /** ≤ 8 words under the figure. */
  label: string;
  tag?: Tag | undefined;
  source?: Source | undefined;
  /** Optional fine print (≤ 2 lines): context or a caveat for the figure. Added by Subagent E. */
  note?: string | undefined;
};

export type ShotAspect = "phone" | "desktop";
export type Step = { title: string; caption: string; screenshot: string; alt: string; aspect?: ShotAspect | undefined };

export type Feature = { caption: string; screenshot: string; alt: string; aspect?: ShotAspect | undefined };

export type AiTouchpoint = {
  name: string;
  what: string;
  when: string;
  model: string;
  /** Rough cost or count note, optional. */
  note?: string | undefined;
};

export type FinanceFigure = {
  label: string;
  value: string;
  /** The formula, in plain words. */
  formula: string;
  tag: "Assumption";
  source: Source | { label: string; url?: undefined };
};

export type Assumption = { input: string; value: string; source: Source | { label: string; url?: undefined } };

/** One cell in the competitor table. "Unverified" when it could not be confirmed. */
export type Cell = "Yes" | "No" | "Partial" | "Unverified";

export type Competitor = {
  name: string;
  maker: string;
  files311: Cell;
  dedupes: Cell;
  neighborsVerify: Cell;
  wardBudget: Cell;
  aiPhotoIntake: Cell;
  /** Short footnote for Partial/Unverified cells. */
  note?: string | undefined;
  sources: Source[];
};

export type TeamMember = { name: string; role: string; line: string; photo?: string | undefined };

export type RoadmapStage = {
  when: "Now" | "Next" | "Then" | "Later";
  title: string;
  detail: string;
  sources?: Source[] | undefined;
};

export type ExpansionCity = {
  id: "chicago" | "nyc" | "sf";
  name: string;
  status: "Pilot" | "Next";
  lat: number;
  lng: number;
  openData: Source;
};

/* ------------------------------------------------------------------------------------------ */
/* Sources used more than once                                                                 */
/* ------------------------------------------------------------------------------------------ */

// Chicago OIG, "Audit of 311 Service Request Process", published Feb 26, 2026 (OEMC audit).
// Report text (p. 1): "311 receives between 2.2 and 2.3 million requests each year."
// Finding 1: "311's public-facing platforms do not provide users with clear information on the
// overall process, request statuses, and work order timeframes."
// "black hole": OIG reports that ward staff "remarked that the process can be a 'black hole'" and
// that "Community members who responded to OIG's survey also used the term 'black hole'". The OIG
// quotes the phrase from ward staff and survey respondents; it is not the OIG's own finding wording.
const OIG_AUDIT: Source = {
  label: "Chicago Office of Inspector General, Audit of 311 Service Request Process (Feb 2026)",
  url: "https://igchicago.org/publications/311-service-request-audit/",
};
const OIG_PDF: Source = {
  label: "OIG audit report (PDF)",
  url: "https://igchicago.org/wp-content/uploads/2026/02/OIG-Audit-of-311-Service-Request-Process.pdf",
};
// OIG press release, Feb 26, 2026. IG Deborah Witzburg: "Seeing a status of 'complete' on an
// online service request when a pothole still gapes in your street" does not build trust.
const OIG_RELEASE: Source = {
  label: "OIG press release (Feb 26, 2026)",
  url: "https://igchicago.org/2026/02/26/oig-finds-lack-of-clarity-transparency-in-the-311-request-process/",
};

// Chicago Data Portal, "311 Service Requests", dataset v6vf-nfxy (attribution: City of Chicago;
// rows updated 2026-11-13). Counts queried 2026-11-13 via SODA:
//   created_date in 2025, all records:                          1,960,595
//   created_date in 2025, excluding "311 INFORMATION ONLY CALL": 1,269,293
//     of which duplicate = true:                                  73,056
//   2025, Completed, not duplicate, Pothole in Street + Alley Pothole + Street Light Out: 65,196
//   (2024, all records: 1,913,929)
const CHICAGO_311_DATA: Source = {
  label: "City of Chicago Data Portal, 311 Service Requests (v6vf-nfxy)",
  url: "https://data.cityofchicago.org/Service-Requests/311-Service-Requests/v6vf-nfxy",
};

// Aldermanic menu: $1.5M per ward per year.
// CBS Chicago, Oct 22, 2026: each ward "has $1.5 million in annual spending for
// neighborhood-specific improvements."
// City of Chicago OBM quarterly menu report: "Each of Chicago's 50 wards receives an annual
// allotment of $1.5 Million in capital bond funds." (City PDFs block automated fetches; quoted
// from the search index.) A City summary notes the allotment rose from $1.32M to $1.5M.
const MENU_CBS: Source = {
  label: "CBS Chicago, Oct 22, 2026: alders get $1.5 million for their wards each year",
  url: "https://www.cbsnews.com/chicago/news/chicago-city-council-participatory-budgeting-ward-money/",
};
const MENU_OBM: Source = {
  label: "City of Chicago OBM, Aldermanic Menu Program report, 2025 Q4",
  url: "https://www.chicago.gov/content/dam/city/depts/obm/supp_info/CIP_Archive/Aldermanic%20Menu/Menu%20Report%202025%20Q4.pdf",
};

const TEAM_ESTIMATE = { label: "Team estimate" } as const;
const APP_UNIT_COSTS = { label: "Fix311 unit costs (prototype assumption, src/lib/ward.ts)" } as const;

// NYC Open Data split the old "311 Service Requests from 2010 to Present" into two datasets:
// "311 Service Requests from 2020 to Present" (erm2-nwe9, same URL as before; rows updated
// 2026-11-13) and "311 Service Requests from 2010 to 2019" (76ig-c548). Verified via the
// Socrata views API on 2026-11-13. The old title no longer exists as one dataset.
const NYC_311: Source = {
  label: "NYC Open Data, 311 Service Requests from 2020 to Present (erm2-nwe9)",
  url: "https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2020-to-Present/erm2-nwe9",
};
const NYC_311_HISTORY: Source = {
  label: "NYC Open Data, 311 Service Requests from 2010 to 2019 (76ig-c548)",
  url: "https://data.cityofnewyork.us/Social-Services/311-Service-Requests-from-2010-to-2019/76ig-c548",
};
// DataSF "311 Cases" (vw6y-z8j6), attribution San Francisco 311, SF311 cases since 7/1/2008,
// rows updated 2026-11-13. The portal moved from data.sfgov.org to data.sf.gov (301 redirect).
const SF_311: Source = {
  label: "DataSF, 311 Cases (vw6y-z8j6)",
  url: "https://data.sf.gov/City-Infrastructure/311-Cases/vw6y-z8j6",
};

/* ------------------------------------------------------------------------------------------ */
/* Finance inputs (every figure below is computed from these; see the formulas)                */
/* ------------------------------------------------------------------------------------------ */
// Average ward = citywide 2025 count ÷ 50 wards (no ward number hardcoded here).
//   Duplicates per ward:          73,056 ÷ 50 = 1,461
//   Completes per ward:           65,196 ÷ 50 = 1,304
// 1. Duplicate work avoided  = 1,461 × 50% caught as +1s × 6 min ÷ 60 × $45/h  = $3,287  → "$3.3K"
// 2. Wasted dispatches avoided = 1,304 × 3% disputed × $250 per return trip      = $9,779  → "$9.8K"
// 3. Repeat patching avoided = 5 blocks × (4 patches × $2,100 − $96,250 ÷ 15 yr) = $9,917  → "$9.9K"
//    $96,250 = (2,000 sq yd × $42 + $3,500 markings) × 1.10 contingency, the app's unit costs.
// 4. Budget aimed at need: "Fill by priority" (src/lib/fill-by-priority.ts, density score, no AI)
//    over the 12 seeded demo blocks (src/lib/ward.ts, Simulated) with $1.5M fills $1,436,085, of
//    which $940,236 (65%) goes to the top quarter of blocks by report count (3 of 12). An even
//    split would put 25% there.

export const ABOUT = {
  hero: {
    headline: "Report a street problem in one photo. Follow it with your neighbors until it's fixed.",
    // Grounded in OIG Finding 1 and the IG's "complete" pothole quote (OIG_AUDIT, OIG_RELEASE).
    problem:
      "People file 311 requests and lose track of them: statuses are unclear, and a request can read “complete” while the pothole is still there.",
    problemSource: OIG_RELEASE as Source | undefined,
    figures: [
      {
        // OIG audit (Feb 2026), p. 1: "311 receives between 2.2 and 2.3 million requests each year."
        // Cross-check: City of Chicago Data Portal v6vf-nfxy has 1,960,595 records created in 2025
        // (1,269,293 excluding information-only calls), queried 2026-11-13.
        value: "2.2–2.3M",
        label: "311 requests in Chicago every year",
        tag: "Source",
        source: OIG_AUDIT,
        note: "Inspector General figure. The City's open 311 data logs 1.96M records for 2025.",
      },
      {
        // OIG audit, Feb 2026: ward staff and survey respondents called 311 a "black hole".
        value: "“Black hole”",
        label: "How residents and ward staff describe 311",
        tag: "Source",
        source: OIG_AUDIT,
        note: "Inspector General audit, Feb 2026: 311 doesn't clearly show the process, request statuses or timeframes.",
      },
      {
        // CBS Chicago (Oct 22, 2026) and City OBM menu report: $1.5M per ward per year.
        value: "$1.5M",
        label: "Menu money per ward, every year",
        tag: "Source",
        source: MENU_CBS,
        note: "Aldermanic menu: capital funds each of the 50 wards directs to streets, lights and sidewalks.",
      },
    ] as Figure[],
    ctaResident: "Try the resident app",
    ctaWard: "Open the ward console",
  },

  howItWorks: [
    {
      title: "Snap a photo",
      caption: "AI fills the 311 request for you",
      screenshot: "/about/ai-fill.webp",
      alt: "Resident report screen mid-reveal: a pothole photo above Problem, City request type and Department filled in with AI chips, while Size is still fading in.",
      aspect: "phone",
    },
    {
      title: "Neighbors join",
      caption: "One tap adds a +1, not a duplicate",
      screenshot: "/about/neighbors-join.webp",
      alt: "The pothole's sheet on the resident map: 32 neighbors are on this, an Add my +1 button, the status steps and a link to 7 messages about the report.",
      aspect: "phone",
    },
    {
      title: "Neighbors verify",
      caption: "Marked complete? Neighbors confirm with a photo",
      screenshot: "/about/verify-sheet.webp",
      alt: "Still broken sheet over the report's before and after photos, asking for a photo neighbors can see: Take photo, Use demo photo or Confirm without photo.",
      aspect: "phone",
    },
    {
      title: "The ward plans the fix",
      caption: "Ranked, budgeted, scheduled, and residents see it",
      screenshot: "/about/plan-budget.webp",
      alt: "Ward console 2027 plan beside the budget bar showing planned and remaining dollars.",
      aspect: "desktop",
    },
  ] as Step[],

  features: [
    {
      caption: "AI fills the 311 form from one photo",
      screenshot: "/about/ai-fill.webp",
      alt: "Resident report screen: a pothole photo with AI-filled fields and the reason under each one, each marked with an AI chip.",
      aspect: "phone",
    },
    {
      caption: "Neighbors add +1s; the ward sees one block",
      screenshot: "/about/block-popup.webp",
      alt: "Ward console block popup: open problems by type, days waiting, neighbors signed, and the saved repair estimate with an AI chip.",
      aspect: "desktop",
    },
    {
      caption: "Neighbors confirm the fix with a photo",
      screenshot: "/about/verify-sheet.webp",
      alt: "Still broken sheet asking for a photo, with Take photo, Use demo photo and Confirm without photo.",
      aspect: "phone",
    },
    {
      caption: "Ward priority list ranked by a public formula",
      screenshot: "/about/ward-priority.webp",
      alt: "Ward console priority list: urgent flags, score bars split into six factors, and reason chips such as Open 23 days (usually 7).",
      aspect: "desktop",
    },
    {
      caption: "Plan repairs against the ward's yearly budget",
      screenshot: "/about/plan-budget.webp",
      alt: "Ward console 2027 plan with the budget bar, Fill by priority, and Publish plan.",
      aspect: "desktop",
    },
    {
      caption: "One thread: neighbors, verifications, ward replies",
      screenshot: "/about/neighbors-thread.webp",
      alt: "Report thread: neighbor comments, an official reply that a crew is assigned, City marked it complete, then a neighbor's Still broken check with an AI chip.",
      aspect: "phone",
    },
  ] as Feature[],

  ai: {
    // Every call below goes through the Lovable AI gateway (src/lib/ai/anthropic.server.ts), has an
    // 8 s timeout (30 s for precomputed drafts), a non-AI fallback, no retries, and is logged per
    // attempt to ai_calls (src/lib/ai/log.server.ts). Model slugs from src/lib/ai/models.ts and
    // src/lib/voice/models.ts. SPEC §12 also lists ward-brief and parse-voice; ward-brief is NOT
    // implemented, and parse-voice is implemented as the voice classify step below.
    touchpoints: [
      {
        // src/server-fns/analyze-photo.functions.ts → src/lib/ai/analyze-photo.server.ts; called from
        // src/components/fix311/live-intake.ts. Demo tiles use a cached result (no call).
        name: "Read the photo (analyze-photo)",
        what: "Picks the problem, City request type and department, rates severity 1–5 and who is at risk, writes the crew note.",
        when: "Once, when a resident takes or uploads a photo.",
        model: "anthropic/claude-haiku-4-5",
        note: "1 call per photo report. Demo tiles and +1s: 0. Below 60% confidence, the resident picks a tile.",
      },
      {
        // src/server-fns/safety-score.functions.ts → src/lib/ai/safety-score.server.ts; fired from
        // src/lib/reports-store.ts after a new report saves. Feeds the "danger" score component.
        name: "Safety check (safety-score)",
        what: "Reads the saved report text and scores the risk to people from 0 to 1, with a short reason.",
        when: "Once, right after a new report is saved. Never for a +1.",
        model: "anthropic/claude-haiku-4-5",
        note: "1 call per new report, ever. Its score is the danger input to the priority formula.",
      },
      {
        // src/server-fns/verify-photo.functions.ts → src/lib/ai/verify-photo.server.ts; called from
        // src/components/fix311/VerifyButtons.tsx via submitVerification().
        name: "Check a neighbor's photo (verify-photo)",
        what: "Compares the neighbor's photo with the original: is the problem still visible?",
        when: "When a neighbor taps Still broken or It's fixed and adds a photo.",
        model: "anthropic/claude-haiku-4-5",
        note: "1 call per neighbor check, at most once per device per report every 10 minutes. The vote counts even if AI fails.",
      },
      {
        // src/server-fns/draft-work-order.functions.ts → src/lib/ai/draft-work-order.server.ts;
        // precomputed by usePrecomputeDrafts in src/lib/drafts.ts. Sonnet slug not yet called live
        // from this repo (comment in models.ts).
        name: "Draft the work order (draft-work-order)",
        what: "Chooses the treatment and quantities from up to 6 photos and the block's notes. Prices come from the unit cost table, never the model.",
        when: "Ahead of time, per block: on first console load or when a block's reports change.",
        model: "anthropic/claude-sonnet-5",
        note: "1 call per block, shared by all its reports. Opening a block or planning makes 0 calls.",
      },
      {
        // src/server-fns/priority-brief.functions.ts → src/lib/ai/priority-brief.server.ts; called from
        // src/components/fix311/BlockPopover.tsx via getPriorityBrief().
        name: "Why is this urgent? (priority-brief)",
        what: "Turns the formula's reasons into one plain sentence for ward staff.",
        when: "Only when staff click Why is this urgent?",
        model: "anthropic/claude-haiku-4-5",
        note: "1 call on the first click, then reused until the report's priority inputs change.",
      },
      {
        // src/lib/voice/classify.server.ts, logged as "voice-report"; used by the in-app voice screen
        // (src/lib/voice/voice-report.functions.ts) and the Siri Shortcut endpoint (/api/voice-report).
        name: "Voice report (voice-report)",
        what: "Turns a spoken report into a category, urgency, short title and crew note.",
        when: "When someone reports by voice in the app or through the Siri Shortcut.",
        model: "anthropic/claude-haiku-4-5",
        note: "1 call per voice report; a keyword classifier answers if AI fails. A +1 by voice still makes this 1 call.",
      },
    ] as AiTouchpoint[],
    // Corrected from "at most 3" (the skeleton). Counted from the code: a new photo report makes
    // 2 calls at intake (analyze-photo + safety-score); a demo-tile report makes 1 (safety-score);
    // a +1 makes 0; each neighbor photo check adds 1; "Why is this urgent?" adds 1 per priority
    // state; the block's work order draft is 1 call per block, not per report. So there is no
    // fixed cap of 3 per report.
    perReport: "AI calls per new report: 2 (photo read + safety check). A +1: 0. Planning: 0.",
    perReportNote:
      "Each neighbor photo check adds 1. Why is this urgent? adds 1 per change. Work order drafts are 1 per block, not per report.",
    // Corrected from "AI only reads photos": safety-score and voice-report read text, and the safety
    // score is the formula's danger input. The order itself comes from the public formula.
    principle: "Ranked by a public formula. AI supplies one input, danger; it never sets the order.",
  },

  finance: {
    // All four figures are per average Chicago ward, per year. Inputs and arithmetic are in the
    // "Finance inputs" comment block above.
    figures: [
      {
        label: "Duplicate work avoided",
        value: "$3.3K a year",
        formula: "1,461 duplicates × 50% joined as +1s × 6 min to triage × $45 an hour",
        tag: "Assumption",
        source: { label: "City of Chicago data (2025 duplicates) + Team estimate", url: undefined },
      },
      {
        label: "Wasted dispatches avoided",
        value: "$9.8K a year",
        formula: "1,304 completed pothole and streetlight requests × 3% disputed by neighbors × $250 per return trip",
        tag: "Assumption",
        source: { label: "City of Chicago data (2025 completes) + Team estimate", url: undefined },
      },
      {
        label: "Repeat patching avoided",
        value: "$9.9K a year",
        formula: "5 blocks × (4 patches a year × $2,100 − $96,250 resurfacing ÷ 15-year life)",
        tag: "Assumption",
        source: { label: "Fix311 unit costs (prototype assumption) + Team estimate", url: undefined },
      },
      {
        label: "Budget aimed at need",
        value: "65% vs. 25%",
        formula: "Share of planned dollars on the top quarter of blocks by reports: Fill by priority vs. an even split",
        tag: "Assumption",
        source: { label: "Simulated demo blocks with a $1.5M budget (src/lib/ward.ts)", url: undefined },
      },
    ] as FinanceFigure[],
    assumptions: [
      { input: "Wards in Chicago", value: "50", source: MENU_OBM },
      { input: "Menu budget per ward", value: "$1,500,000 a year", source: MENU_CBS },
      {
        input: "Duplicate 311 requests, 2025 (citywide ÷ 50 wards)",
        value: "73,056 ÷ 50 = 1,461 per ward",
        source: CHICAGO_311_DATA,
      },
      {
        input: "Completed pothole and streetlight requests, 2025 (citywide ÷ 50 wards)",
        value: "65,196 ÷ 50 = 1,304 per ward",
        source: CHICAGO_311_DATA,
      },
      { input: "Duplicates that become +1s in Fix311", value: "50%", source: TEAM_ESTIMATE },
      { input: "Staff time to triage one request", value: "6 minutes", source: TEAM_ESTIMATE },
      { input: "Loaded staff cost", value: "$45 an hour", source: TEAM_ESTIMATE },
      { input: "Completes that neighbors dispute", value: "3%", source: TEAM_ESTIMATE },
      { input: "Cost of a return crew trip", value: "$250", source: TEAM_ESTIMATE },
      { input: "Blocks moved from patching to resurfacing", value: "5 a year", source: TEAM_ESTIMATE },
      { input: "Patches per failing block", value: "4 a year", source: TEAM_ESTIMATE },
      { input: "Pothole patch, per block", value: "$2,100", source: APP_UNIT_COSTS },
      {
        input: "Resurfacing one block (2,000 sq yd at $42 + $3,500 markings + 10% contingency)",
        value: "$96,250",
        source: APP_UNIT_COSTS,
      },
      { input: "Resurfacing life", value: "15 years", source: TEAM_ESTIMATE },
      { input: "Console price", value: "$500 per ward a month ($6,000 a year)", source: TEAM_ESTIMATE },
    ] as Assumption[],
    // Price is a team assumption: $6,000 a year is 0.4% of one ward's $1.5M menu budget, and all
    // 50 Chicago wards would be $300,000 a year.
    businessModel:
      "Free for residents. Ward offices and cities pay for the console: $500 per ward a month (Assumption), $300K a year for all 50 Chicago wards.",
  },

  competitors: {
    asOf: "As of Nov 2026",
    columns: [
      "Files to the City's 311",
      "Dedupes reports",
      "Neighbors verify “complete”",
      "Ward budget planning",
      "AI photo intake",
    ],
    rows: [
      {
        // CHI311 App Store listing (seller: City of Chicago): "Create new service requests", "Snap a
        // photo and submit it with a request", "Discover requests in your neighborhood"; v1.7.0 notes:
        // "Show count of duplicate requests in the details screen". No AI or fix-confirmation feature
        // listed. FAQ: status lookup by SR number. OIG (Feb 2026): departments don't classify duplicates
        // consistently; statuses can read complete while the problem remains.
        name: "CHI311",
        maker: "City of Chicago",
        files311: "Yes",
        dedupes: "Partial",
        neighborsVerify: "Unverified",
        wardBudget: "No",
        aiPhotoIntake: "Unverified",
        note: "Shows a duplicate count; the Inspector General found duplicates classified inconsistently. No dispute or photo AI in its listing.",
        sources: [
          { label: "CHI311 on the App Store", url: "https://apps.apple.com/us/app/chi311/id1441580123" },
          { label: "CHI 311 FAQs", url: "https://311.chicago.gov/s/faqs?language=en_US" },
          OIG_AUDIT,
        ],
      },
      {
        // SeeClickFix is a 311 CRM that cities license; Chicago runs its own CHI311, so a SeeClickFix
        // report does not reach Chicago 311. Staff "Mark as Duplicate"; call takers see "Potential
        // Duplicates" within ~100 m. Residents can "Reopen Issue" on a closed issue unless the city
        // restricts it. CivicPlus Agent gathers images in a chat; no AI reading of photos found.
        name: "SeeClickFix",
        maker: "CivicPlus",
        files311: "Partial",
        dedupes: "Yes",
        neighborsVerify: "Partial",
        wardBudget: "No",
        aiPhotoIntake: "Unverified",
        note: "Is the 311 system in cities that buy it, not Chicago. Residents can reopen closed issues if the city allows. No photo AI found.",
        sources: [
          { label: "SeeClickFix: Mark a request as a duplicate", url: "https://www.civicplus.help/seeclickfix/docs/mark-a-request-as-a-duplicate" },
          {
            label: "SeeClickFix: How do I reopen an issue that has been closed?",
            url: "https://www.seeclickfixusers.civicplus.help/hc/en-us/articles/360043575173-How-do-I-reopen-an-Issue-that-has-been-closed",
          },
          { label: "SeeClickFix: Chatbot integrations", url: "https://www.civicplus.help/seeclickfix/docs/integrating-seeclickfix-with-a-chatbot-service" },
        ],
      },
      {
        // FixMyStreet sends reports to UK councils. Pro suggests duplicates by location + category
        // within a radius (per category since Apr 2024). Admin manual: "fixed - user" when a user marks
        // a report fixed in an update; FAQ: reporters may switch it back to "not fixed" where the council
        // allows. Jan 2026 photo-first flow reads the photo's location data only, no AI classification.
        name: "FixMyStreet",
        maker: "mySociety",
        files311: "Partial",
        dedupes: "Yes",
        neighborsVerify: "Partial",
        wardBudget: "No",
        aiPhotoIntake: "No",
        note: "Sends to UK councils, not US 311s. Users can mark reports fixed; reopening depends on the council. Photos give location only.",
        sources: [
          { label: "FixMyStreet: Information for citizens (FAQ)", url: "https://www.fixmystreet.com/faq" },
          { label: "FixMyStreet Administrator's Manual", url: "https://fixmystreet.org/running/admin_manual/" },
          {
            label: "SocietyWorks: duplicate report radius per category (Apr 2024)",
            url: "https://www.societyworks.org/2024/04/02/you-can-now-customise-fixmystreet-pros-duplicate-report-radius-per-category/",
          },
          {
            label: "mySociety: start your report with a photo (Jan 2026)",
            url: "https://www.mysociety.org/2026/01/22/faster-reporting-on-fixmystreet-start-your-report-with-a-photo/",
          },
        ],
      },
      {
        // Citizen covers a subset of 911-reported, in-progress public safety incidents; users report
        // by live video ("Alert Community"). Not a 311 tool. Whether it merges user reports into one
        // incident could not be confirmed (help center blocks automated reads).
        name: "Citizen",
        maker: "Citizen (sp0n Inc.)",
        files311: "No",
        dedupes: "Unverified",
        neighborsVerify: "No",
        wardBudget: "No",
        aiPhotoIntake: "No",
        note: "Covers 911-type safety incidents, not 311 repairs. Whether user videos merge into one incident is unconfirmed.",
        sources: [
          { label: "Citizen Help Center: Can I report an incident on Citizen?", url: "https://support.citizen.com/hc/en-us/articles/115000424533-Can-I-report-an-incident-on-Citizen" },
          { label: "Citizen (app), Wikipedia", url: "https://en.wikipedia.org/wiki/Citizen_(app)" },
        ],
      },
      {
        // Agencies post on Nextdoor and point residents to their own 311 apps; the City of Edina's
        // post says the City "cannot see residents' conversations or posts" unless they comment on
        // one of its posts. No 311 filing found.
        name: "Nextdoor",
        maker: "Nextdoor",
        files311: "No",
        dedupes: "No",
        neighborsVerify: "No",
        wardBudget: "No",
        aiPhotoIntake: "No",
        note: "Cities post there and point people to their 311 apps; agencies can't see residents' posts.",
        sources: [
          { label: "City of Edina on Nextdoor: Report a pothole", url: "https://nextdoor.com/agency-post/mn/edina/city-of-edina/report-a-pothole-105600349/" },
        ],
      },
      {
        // Waze help: pothole is a hazard type; reports stay on the map for a time that "changes
        // according to the number of Wazers who react", and "Not there" shortens it. No 311 filing.
        // Waze for Cities is a two-way data exchange with agencies (aggregated feed), not a request.
        name: "Waze",
        maker: "Google",
        files311: "No",
        dedupes: "Unverified",
        neighborsVerify: "Partial",
        wardBudget: "No",
        aiPhotoIntake: "No",
        note: "Drivers tap Not there to shorten a hazard's life. Cities get a data feed, not 311 requests. Merging unconfirmed.",
        sources: [
          { label: "Waze Help: Report road hazards", url: "https://support.google.com/waze/answer/13739290?hl=en" },
          { label: "Waze Partners Help: About the Waze for Cities program", url: "https://support.google.com/waze/partners/answer/10618477?hl=en" },
        ],
      },
    ] as Competitor[],
  },

  team: {
    members: [
      { name: "[Name]", role: "[Role]", line: "[One line]" },
      { name: "[Name]", role: "[Role]", line: "[One line]" },
      { name: "[Name]", role: "[Role]", line: "[One line]" },
      { name: "[Name]", role: "[Role]", line: "[One line]" },
    ] as TeamMember[],
    needFromUser: [
      "Each team member's full name as it should appear",
      "Each member's role on the team (e.g. product, engineering, design, research)",
      "One line per member (≤ 12 words): background or what they built",
      "Optional: a square headshot per member (WebP, ≤ 300 KB, for public/about/team/)",
      "Optional: a LinkedIn or personal link per member",
      "School and program (e.g. Chicago Booth, MBA class year) and the hackathon name to show",
      "Team size, if not 4",
      "Confirm the console price assumption ($500 per ward a month) or give your own",
    ] as string[],
  },

  nextSteps: {
    roadmap: [
      {
        when: "Now",
        title: "Chicago pilot: Hyde Park, one ward",
        detail: "Real City 311 data on the map. Submission is simulated until the City issues an intake key.",
        sources: [CHICAGO_311_DATA],
      },
      {
        when: "Next",
        title: "All 50 Chicago wards",
        detail: "Same data and app, one console per ward office, each with its own menu budget.",
        sources: [CHICAGO_311_DATA, MENU_CBS],
      },
      {
        when: "Then",
        title: "New York City and San Francisco",
        detail: "Both publish 311 requests as open data, updated daily, so the map works on day one.",
        sources: [NYC_311, NYC_311_HISTORY, SF_311],
      },
      {
        when: "Later",
        title: "More cities, one adapter each",
        detail: "A city adapter maps its 311 request types to ours (planned, SPEC §10).",
      },
    ] as RoadmapStage[],
    cities: [
      // Chicago pilot point: Charles M. Harper Center, Hyde Park (DEMO_POINT in src/lib/config.ts).
      { id: "chicago", name: "Chicago", status: "Pilot", lat: 41.7889, lng: -87.5955, openData: CHICAGO_311_DATA },
      // City Hall, New York (approx. city center).
      { id: "nyc", name: "New York City", status: "Next", lat: 40.7128, lng: -74.006, openData: NYC_311 },
      // San Francisco City Hall area (approx. city center).
      { id: "sf", name: "San Francisco", status: "Next", lat: 37.7749, lng: -122.4194, openData: SF_311 },
    ] as ExpansionCity[],
  },
};
