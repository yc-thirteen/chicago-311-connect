/**
 * Content for the About page ("/"). Rewritten 2026-11-13 (Phase 2b, Subagent L) from the team's
 * TARGET USERS, MARKET and COMPETITORS copy, with every fact checked against a live source.
 * Sources sit as comments AND in `source`/`sources` fields. Locale: every number is en-US.
 * Phase 2b naming: the staff side is the City of Chicago's Government Console. No fixed budget.
 */

/* ------------------------------------------------------------------------------------------ */
/* Types                                                                                       */
/* ------------------------------------------------------------------------------------------ */

export type Tag = "Assumption" | "Simulated" | "City of Chicago data" | "Unverified" | "Source";

export type Source = { label: string; url: string };
export type MaybeSource = Source | { label: string; url?: undefined };

export type Figure = {
  /** The big figure as shown, en-US formatted, e.g. "2.2M". */
  value: string;
  /** ≤ 8 words under the figure. */
  label: string;
  tag?: Tag | undefined;
  source?: Source | undefined;
  /** Extra links shown after `source`. */
  sources?: Source[] | undefined;
  /** Optional fine print (≤ 2 lines). */
  note?: string | undefined;
};

/** phone = 390×844 resident screen; panel = a 440×640 crop of one Government Console side panel;
 *  desktop = a 16:10 console window. */
export type ShotAspect = "phone" | "panel" | "desktop";
export type Feature = { caption: string; screenshot: string; alt: string; aspect?: ShotAspect | undefined };

/** Lucide icon names used by the About page (mapped to components in src/components/about/icons.ts). */
export type IconKey =
  | "camera"
  | "mic"
  | "calculator"
  | "list-ordered"
  | "file-text"
  | "users"
  | "message"
  | "badge-check"
  | "map"
  | "layers"
  | "calendar"
  | "repeat"
  | "megaphone"
  | "clipboard-check"
  | "link"
  | "handshake"
  | "timer"
  | "globe"
  | "school"
  | "shield";

/** One short point: icon, bold title, ≤ 2 lines of body. */
export type Point = {
  icon: IconKey;
  title: string;
  body: string;
  /** "Why AI" line, How it works only. */
  why?: string | undefined;
  /** Fine print, e.g. an honesty note. */
  note?: string | undefined;
  /** This point is an AI output in the product: show the AI chip. */
  ai?: boolean | undefined;
  sources?: Source[] | undefined;
};

export type TeamMember = { name: string; role: string; line: string; photo?: string | undefined };

/** Expansion phases, shared by the Market timeline, the Next steps map and the console CitySwitcher. */
export type PhaseId = "y1" | "y23" | "y45" | "y67";

export type Phase = {
  id: PhaseId;
  /** "Year 1", "Years 2–3", … */
  label: string;
  /** Badge text on the map and in the CitySwitcher. */
  badge: string;
  /** Ordinal lake ramp, darkest = first. Validated with the dataviz validator (--ordinal; passes on
   *  #E9EEF2, #F2F3F0 and white; light end 2.19:1 on the map background). Never color alone:
   *  every marker and row also shows `badge` text. */
  color: string;
  /** City counts at the start and end of the phase, e.g. "24 → 60". */
  cities: string;
  title: string;
  /** Named cities of the phase, derived from EXPANSION_CITIES (never hand-typed). */
  examples?: string | undefined;
  body: string;
  sources?: Source[] | undefined;
};

export type ExpansionCity = {
  id: string;
  name: string;
  /** Two-letter state. */
  state: string;
  phase: PhaseId;
  /** Census Vintage 2024 estimate, July 1, 2024. */
  population: number;
  lat: number;
  lng: number;
  /** Illinois cities share one group marker on the US map (they sit on top of Chicago at that scale). */
  group?: "illinois" | undefined;
};

/** Competitor table cell. "Not listed": we found no public mention. "In use": the system itself. */
export type Cell = "Yes" | "No" | "Partial" | "Not listed" | "In use";

export type CompetitorRow = {
  feature: string;
  chi311: Cell;
  seeclickfix: Cell;
  civicplus: Cell;
  fix311: Cell;
  /** Short note under the row (why a cell is Partial/Not listed). */
  note?: string | undefined;
  /** Honesty note under the Fix311 cell (e.g. "Simulated in this demo"). */
  fix311Note?: string | undefined;
  sources?: Source[] | undefined;
};

export type CompetitorProfile = { name: string; maker: string; body: string; sources: Source[] };

export type PriceTier = {
  id: "tiny" | "very-small" | "mid" | "large" | "very-large";
  name: string;
  range: string;
  /** Population bounds, min inclusive, max exclusive. */
  min: number;
  max: number;
  /** Annual license, USD. */
  price: number;
};

/* ------------------------------------------------------------------------------------------ */
/* Sources                                                                                     */
/* ------------------------------------------------------------------------------------------ */

// Chicago OIG, "Audit of 311 Service Request Process", Feb 26, 2026.
// Report p. 1: "311 receives between 2.2 and 2.3 million requests each year."
// Finding 1: "311's public-facing platforms do not provide users with clear information on the
// overall process, request statuses, and work order timeframes."
// "black hole": the OIG press release says community members (OIG's resident survey) and City staff
// it interviewed used the term "black hole" for their experience with 311. It is their phrase, quoted
// by the OIG, not the OIG's own finding wording. Copy here attributes it to residents.
const OIG_AUDIT: Source = {
  label: "Inspector General, Audit of 311 Service Request Process (Feb 2026)",
  url: "https://igchicago.org/publications/311-service-request-audit/",
};
// OIG press release, Feb 26, 2026 (checked 2026-11-13). IG Deborah Witzburg: "Seeing a status of
// 'complete' on an online service request when a pothole still gapes in your street does not build
// trust." Also: "Community members ... used the term 'black hole'"; "no single City body" uses 311
// data citywide.
const OIG_RELEASE: Source = {
  label: "Inspector General press release (Feb 26, 2026)",
  url: "https://igchicago.org/2026/02/26/oig-finds-lack-of-clarity-transparency-in-the-311-request-process/",
};

// Chicago Data Portal, "311 Service Requests" (v6vf-nfxy). Re-queried 2026-11-13 via SODA:
//   created_date in 2025, duplicate = true, excluding "311 INFORMATION ONLY CALL": 73,056
//   (73,057 including information-only calls). 2025 total records: 1,960,595.
const CHICAGO_311_DATA: Source = {
  label: "City of Chicago Data Portal, 311 Service Requests",
  url: "https://data.cityofchicago.org/Service-Requests/311-Service-Requests/v6vf-nfxy",
};

// U.S. Census Bureau, Vintage 2024 city and town estimates (press release May 15, 2025), Table 4:
// "In 2024, 75 percent of its 19,479 incorporated places — 14,603 cities — had populations under
// 5,000." Size classes, July 1, 2024: under 5,000: 14,603; 5,000–9,999: 1,670; 10,000–49,999: 2,389;
// 50,000 and over: 817. So 10,000 and over = 2,389 + 817 = 3,206.
const CENSUS_RELEASE: Source = {
  label: "U.S. Census Bureau, Vintage 2024 city and town population estimates",
  url: "https://www.census.gov/newsroom/press-releases/2025/vintage-2024-popest.html",
};
// SUB-EST2024 dataset (all incorporated places, SUMLEV 162, POPESTIMATE2024). Counted 2026-11-13;
// reproduces the release exactly (19,479 places; 3,206 at 10,000+; 817 at 50,000+). Also the source
// of every city population below. (Vintage 2025 is out: 19,483 places, 3,224 at 10,000+; we keep
// Vintage 2024 so every figure on the page comes from one consistent release.)
const CENSUS_DATA: Source = {
  label: "U.S. Census Bureau, SUB-EST2024 incorporated place estimates (CSV)",
  url: "https://www2.census.gov/programs-surveys/popest/datasets/2020-2024/cities/totals/sub-est2024.csv",
};

// CivicPlus About page (checked 2026-11-13): "13K+ local government customers", "340M+ resident
// users", "strategic partner to more than 13,000 customers". The team draft said 12,000+ customers
// and "U.S. and Canada"; the live page says 13,000+ and names no countries, so we use the live wording.
const CIVICPLUS_ABOUT: Source = {
  label: "CivicPlus, About us",
  url: "https://www.civicplus.com/about-us/",
};
// GovTech, May 13, 2021, "CivicPlus Takes On Private Equity Owners in $290M Deal": Insight Partners
// "has bought majority ownership of CivicPlus for $290 million"; acquisitions "from Rec1 in 2017 to
// SeeClickFix in 2019."
const GOVTECH_290M: Source = {
  label: "GovTech (May 13, 2021)",
  url: "https://www.govtech.com/biz/civicplus-takes-on-private-equity-owners-in-290m-deal",
};
// Startland News, May 25, 2021: "announced the $290 million investment from New York-based global
// venture capital and private equity firm Insight Partners"; the investment "will shift majority
// ownership away from its founder". (The site redirects www → bare domain.)
// CBS Chicago, Nov 2018: the City planned $35 million in 311 upgrades (the current CHI311 system,
// launched Dec 2018).
const CBS_311_35M: Source = {
  label: "CBS Chicago (Nov 2018): $35 million in 311 upgrades",
  url: "https://www.cbsnews.com/chicago/news/311-upgrades-chicago/",
};
const STARTLAND_290M: Source = {
  label: "Startland News (May 25, 2021)",
  url: "https://startlandnews.com/2021/05/civicplus-insight-partners/",
};

const TEAM_ESTIMATE = { label: "Team estimate" } as const;

// Competitor sources, all checked 2026-11-13 (HTTP 200 or read via fetch; chicago.gov blocks bots,
// read with curl).
// OIG audit PDF: intake by phone, web and app; Salesforce "frequently fails to couple duplicate
// complaints"; staff notes exist but "the public cannot see them on the CHI311 website or mobile
// application".
const OIG_PDF: Source = {
  label: "Chicago Inspector General, 311 audit report (PDF)",
  url: "https://igchicago.org/wp-content/uploads/2026/02/OIG-Audit-of-311-Service-Request-Process.pdf",
};
// chicago.gov 311: "create new service requests; check the status of existing requests", "the time it
// will take to resolve", "provide feedback upon completion".
const CHI311_PAGE: Source = { label: "City of Chicago, 311 City Services", url: "https://www.chicago.gov/city/en/depts/311.html" };
// App Store: "Snap a photo and submit it with a request"; v1.7.0 "Show count of duplicate requests".
const CHI311_APP: Source = { label: "CHI311 on the App Store", url: "https://apps.apple.com/us/app/chi311/id1441580123" };
const SCF_DUPLICATE: Source = {
  label: "SeeClickFix help: Mark a request as a duplicate",
  url: "https://www.civicplus.help/seeclickfix/docs/mark-a-request-as-a-duplicate",
};
const SCF_STATUS: Source = {
  label: "SeeClickFix help: Change request status",
  url: "https://www.civicplus.help/seeclickfix/docs/change-request-status",
};
const SCF_FAQ: Source = {
  label: "SeeClickFix help: Resident FAQ",
  url: "https://www.civicplus.help/seeclickfix/docs/resident-frequently-asked-questions",
};
const SCF_PRIORITY: Source = {
  label: "SeeClickFix help: Prioritize a request",
  url: "https://www.civicplus.help/hc/en-us/articles/1500011542821-Prioritize-a-Request",
};
const SCF_REPORTS: Source = {
  label: "SeeClickFix help: Requests reports",
  url: "https://www.civicplus.help/seeclickfix/docs/understand-and-use-requests-reports",
};
const SCF_INTEGRATIONS: Source = {
  label: "SeeClickFix integrations",
  url: "https://www.civicplus.com/seeclickfix-311-crm/integrations/",
};
// CivicPlus, Jan 29, 2026: six AI releases incl. "AI-Improved Category Search and Photo Analysis in
// SeeClickFix 311 CRM": "AI tools analyze photo content and suggest the correct service request
// category." None covers cost estimates, urgency explanations or an open priority formula.
const CP_AI_2026: Source = {
  label: "CivicPlus: six new AI product releases (Jan 2026)",
  url: "https://www.civicplus.com/news/nn/civicplus-announces-ai-capabilities-with-six-new-intelligent-product-releases/",
};
const CP_CRM_BROCHURE: Source = {
  label: "CivicPlus 311 CRM brochure",
  url: "https://www.civicplus.com/brochures/crm/311-crm-product-brochure/",
};
// "tracks costs associated with work orders, such as labor, materials, and equipment usage";
// "allows users to schedule preventive maintenance tasks".
const CP_WORK_ORDERS: Source = {
  label: "CivicPlus work order management",
  url: "https://www.civicplus.com/asset-management-software/work-order-management-software/",
};
const CP_BEEHIVE: Source = {
  label: "CivicPlus acquires Beehive's asset management software (Jan 2025)",
  url: "https://www.civicplus.com/news/nn/civicplus-acquires-beehives-asset-management-and-utility-billing-software/",
};
const CP_BLOG_LEADERS: Source = {
  label: "CivicPlus blog: Map it, measure it, fund it (Feb 2026)",
  url: "https://www.civicplus.com/blog/crm/map-it-measure-it-fund-it-and-build-trust/",
};
const GOVTECH_SCF: Source = {
  label: "GovTech: CivicPlus acquires SeeClickFix (Oct 2019)",
  url: "https://www.govtech.com/biz/CivicPlus-Acquires-311-Software-Company-SeeClickFix.html",
};

/* ------------------------------------------------------------------------------------------ */
/* Market math (computed, never typed in)                                                      */
/* ------------------------------------------------------------------------------------------ */

/** Annual license by city population. Team pricing (Assumption). */
export const PRICE_TIERS: PriceTier[] = [
  { id: "tiny", name: "Tiny", range: "Under 20K people", min: 0, max: 20_000, price: 10_000 },
  { id: "very-small", name: "Very small", range: "20K–50K", min: 20_000, max: 50_000, price: 45_000 },
  { id: "mid", name: "Mid-size", range: "50K–200K", min: 50_000, max: 200_000, price: 95_000 },
  { id: "large", name: "Large", range: "200K–500K", min: 200_000, max: 500_000, price: 155_000 },
  { id: "very-large", name: "Very large", range: "Over 500K", min: 500_000, max: Infinity, price: 185_000 },
];

/**
 * U.S. incorporated places by population, July 1, 2024 (Census Vintage 2024, SUB-EST2024,
 * SUMLEV 162). Counted 2026-11-13 from CENSUS_DATA. The market counts only places of 10,000+
 * people, so the Tiny tier here is 10,000–19,999.
 */
export const CENSUS_PLACES = {
  total: 19_479,
  under5k: 14_603,
  from5kTo10k: 1_670,
  /** Places of 10,000+ people, by price tier. Sums to 3,206. */
  byTier: {
    tiny: 1_283, // 10,000–19,999
    "very-small": 1_106, // 20,000–49,999
    mid: 689, // 50,000–199,999
    large: 90, // 200,000–499,999
    "very-large": 38, // 500,000+
  } satisfies Record<PriceTier["id"], number>,
} as const;

export type MarketLine = { tier: PriceTier; cities: number; revenue: number };

/**
 * Annual market at list prices: every U.S. city and town of 10,000+ people × its tier price.
 * Note: the team draft said "about $110 million". That figure prices every 10K–50K place at the
 * $10,000 Tiny rate (2,389 × $10K + 50K+ tiers = $110.3M). With the 20K–50K tier at $45,000, as on
 * the price list, the total is $149.0M.
 */
export function marketSize(
  counts: Record<PriceTier["id"], number> = CENSUS_PLACES.byTier,
  tiers: PriceTier[] = PRICE_TIERS,
): { lines: MarketLine[]; cities: number; total: number } {
  const lines = tiers.map((tier) => ({ tier, cities: counts[tier.id], revenue: counts[tier.id] * tier.price }));
  return {
    lines,
    cities: lines.reduce((s, l) => s + l.cities, 0),
    total: lines.reduce((s, l) => s + l.revenue, 0),
  };
}

const MARKET = marketSize();

const fmtInt = (n: number) => n.toLocaleString("en-US");
/** $149.0M → "$149M"; $12.83M → "$12.8M"; $10,000 → "$10,000". */
export function fmtUsd(n: number, compact = false) {
  if (!compact) return n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
  const m = n / 1_000_000;
  const d = m >= 100 ? 0 : 1;
  return `$${m.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d })}M`;
}

/* ------------------------------------------------------------------------------------------ */
/* Expansion (one list for the Market timeline, the map and the console CitySwitcher)          */
/* ------------------------------------------------------------------------------------------ */

// Populations: Census Vintage 2024 (SUB-EST2024, POPESTIMATE2024, July 1, 2024), read 2026-11-13.
// Coordinates: approximate city centers (city halls). Illinois picks are mid-size (50K–200K) and
// spread across the state so they read on a US map; Aurora (180,710), Naperville (153,124) and
// Joliet (151,837) also qualify but sit on top of Chicago at country scale.
export const EXPANSION_CITIES: ExpansionCity[] = [
  { id: "chicago", name: "Chicago", state: "IL", phase: "y1", population: 2_721_308, lat: 41.8837, lng: -87.6319 },
  { id: "rockford", name: "Rockford", state: "IL", phase: "y23", population: 147_486, lat: 42.2711, lng: -89.094, group: "illinois" },
  { id: "peoria", name: "Peoria", state: "IL", phase: "y23", population: 111_696, lat: 40.6936, lng: -89.589, group: "illinois" },
  { id: "springfield-il", name: "Springfield", state: "IL", phase: "y23", population: 112_949, lat: 39.7817, lng: -89.6501, group: "illinois" },
  { id: "champaign", name: "Champaign", state: "IL", phase: "y23", population: 91_961, lat: 40.1164, lng: -88.2434, group: "illinois" },
  { id: "minneapolis", name: "Minneapolis", state: "MN", phase: "y45", population: 428_579, lat: 44.9778, lng: -93.265 },
  { id: "omaha", name: "Omaha", state: "NE", phase: "y45", population: 489_265, lat: 41.2565, lng: -95.9345 },
  { id: "pittsburgh", name: "Pittsburgh", state: "PA", phase: "y45", population: 307_668, lat: 40.4406, lng: -79.9959 },
  { id: "nyc", name: "New York", state: "NY", phase: "y67", population: 8_478_072, lat: 40.7128, lng: -74.006 },
  { id: "la", name: "Los Angeles", state: "CA", phase: "y67", population: 3_878_704, lat: 34.0537, lng: -118.2428 },
];


/** City names of one phase, in list order, joined for copy: "Minneapolis, Omaha and Pittsburgh". */
export function phaseCityNames(id: PhaseId, opts: { andPeers?: boolean } = {}): string {
  const names = EXPANSION_CITIES.filter((c) => c.phase === id).map((c) => c.name);
  if (opts.andPeers) return `${names.join(", ")} and peers`;
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

export const PHASES: Phase[] = [
  {
    id: "y1",
    label: "Year 1",
    badge: "Year 1 · Pilot",
    color: "#0B3550",
    cities: "1",
    title: "Chicago",
    // OIG: 2.2–2.3M requests a year; residents used the phrase "black hole" (OIG_RELEASE).
    body: "2.2–2.3 million 311 requests a year, and a 2026 Inspector General audit where residents called 311 a “black hole.” The best place to prove Fix311 works.",
    sources: [OIG_RELEASE],
  },
  {
    id: "y23",
    label: "Years 2–3",
    badge: "Years 2–3",
    color: "#0E6E9E",
    cities: "24 → 60",
    title: "Illinois and other states",
    examples: `Starting with ${phaseCityNames("y23")}`,
    body: "Mid-size cities and small towns decide faster, and a $10,000 entry price makes a first contract easy.",
  },
  {
    id: "y45",
    label: "Years 4–5",
    badge: "Years 4–5",
    color: "#2B8FC6",
    cities: "115 → 204",
    title: "More states, first large cities",
    examples: `Such as ${phaseCityNames("y45")}`,
    body: "Earlier customers become references. We add cities of 200,000 to 500,000 people.",
  },
  {
    id: "y67",
    label: "Years 6–7",
    badge: "Years 6–7",
    color: "#5EAAD8",
    cities: "325 → 514",
    // Derived from EXPANSION_CITIES so the order matches the map and the CitySwitcher.
    title: phaseCityNames("y67", { andPeers: true }),
    body: "The most reports and the longest buying process, so we approach them last, with seven years of results.",
  },
];

export const phaseOf = (id: PhaseId) => PHASES.find((p) => p.id === id)!;


/* ------------------------------------------------------------------------------------------ */
/* Page content                                                                                */
/* ------------------------------------------------------------------------------------------ */

export const ABOUT = {
  hero: {
    headline: "Report a street problem in one photo. Follow it with your neighbors until it's fixed.",
    // Grounded in OIG Finding 1 and the IG's "complete" pothole quote (OIG_RELEASE).
    problem:
      "People file 311 requests and lose track of them: statuses are unclear, and a request can read “complete” while the pothole is still there.",
    problemSource: OIG_RELEASE as Source | undefined,
    figures: [
      {
        // OIG audit (Feb 2026), p. 1: "311 receives between 2.2 and 2.3 million requests each year."
        value: "2.2–2.3M",
        label: "311 requests in Chicago every year",
        tag: "Source",
        source: OIG_AUDIT,
        note: "Inspector General figure. The City's open 311 data logs 1.96M records for 2025.",
      },
      {
        // OIG press release: community members and City staff used the term "black hole".
        value: "“Black hole”",
        label: "How residents and staff describe 311",
        tag: "Source",
        source: OIG_RELEASE,
        note: "Inspector General audit, Feb 2026: 311 doesn't clearly show the process, statuses or timeframes.",
      },
      {
        // Chicago Data Portal v6vf-nfxy, re-queried 2026-11-13: 73,056 requests created in 2025 with
        // duplicate = true (excluding information-only calls). Replaces the old dollar figure.
        value: "73K",
        label: "Duplicate 311 requests in Chicago in 2025",
        tag: "City of Chicago data",
        source: CHICAGO_311_DATA,
        note: "73,056 requests flagged as duplicates: the same problem, filed again.",
      },
    ] as Figure[],
    ctaResident: "Try the resident app",
    ctaGov: "Open the Government Console",
  },

  howItWorks: {
    /** Real resident screen shown next to the resident column. */
    residentShot: {
      screenshot: "/about/ai-fill.webp",
      alt: "Resident report screen: a pothole photo above Problem, City request type and Department, each filled in by AI with an AI chip.",
    },
    residents: [
      {
        icon: "camera",
        title: "One photo files the report",
        body: "AI names the problem and fills in the City's form for you.",
        // Not counted: 311.chicago.gov forms load in a JS app we could not read reliably, so no number.
        why: "Chicago's 311 asks many questions per issue, so reporting is slow.",
        note: "Submission is simulated in this demo.",
        ai: true,
      },
      {
        icon: "mic",
        title: "Voice and GPS for drivers",
        body: "Speak the hazard hands-free. AI adds your exact GPS location.",
        why: "Drivers can speak, but can't type or tap through a form.",
        ai: true,
      },
    ] as Point[],
    government: [
      {
        icon: "calculator",
        title: "Predicts cost and time",
        body: "AI predicts each repair's cost and crew time, and learns from every job.",
        why: "The City sees the price before it decides, not after the work.",
        ai: true,
      },
      {
        icon: "list-ordered",
        title: "Ranks by urgency",
        body: "Safety, severity, waiting time, petitions, and “marked complete but still broken.”",
        why: "Thousands of reports, one ordered list, with the reason for each rank in plain words.",
        ai: true,
      },
      {
        icon: "file-text",
        title: "Writes the yearly City Report",
        body: "AI drafts the yearly report: what was reported, what got fixed, what it cost.",
        why: "Staff review a draft instead of compiling one from scratch.",
        ai: true,
      },
    ] as Point[],
  },

  features: [
    {
      caption: "AI fills the 311 form from one photo",
      screenshot: "/about/ai-fill.webp",
      alt: "Resident report screen: a pothole photo with AI-filled fields and the reason under each one, each marked with an AI chip.",
      aspect: "phone",
    },
    {
      caption: "Neighbors confirm the fix with a photo",
      screenshot: "/about/verify-sheet.webp",
      alt: "Still broken sheet asking for a photo, with Take photo, Use demo photo and Confirm without photo.",
      aspect: "phone",
    },
    {
      caption: "One thread: neighbors, checks, City replies",
      screenshot: "/about/neighbors-thread.webp",
      alt: "Report thread: neighbor comments, an official City of Chicago reply that a crew is assigned, then a neighbor's Still broken check with an AI chip.",
      aspect: "phone",
    },
    {
      caption: "AI priority queue, ranked by an open formula",
      screenshot: "/about/priority-queue.webp",
      alt: "Government Console AI Priority Queue: AI auto-select on, 3 projects selected for $947K and 21 crew days, then the top 3 repair projects with score bars (81, 79, 71), Urgent tags and AI predicted cost ranges.",
      aspect: "panel",
    },
    {
      caption: "Predicted cost and time for every repair",
      screenshot: "/about/work-order.webp",
      alt: "Government Console work order for S Woodlawn Ave, 58th–59th, score 81 of 100, Urgent: AI predicted cost $101K–$123K, most likely $107K, 3 days on site, with the three most similar past City repairs.",
      aspect: "panel",
    },
    {
      caption: "Repair schedule, public to residents",
      screenshot: "/about/repair-schedule.webp",
      alt: "Government Console repair schedule: header totals $947K and 21 crew-days in Draft, 3 projects selected by AI auto-select, and the Publish repair schedule button.",
      aspect: "panel",
    },
    {
      caption: "A yearly City Report, ready as a PDF",
      screenshot: "/about/city-report.webp",
      alt: "City Report 2026 (Simulated): spending by month with an October peak of $1.06M, spending by type led by roads at $3.81M, and construction time by type against the 2025 average.",
      aspect: "panel",
    },
  ] as Feature[],

  whoFor: {
    residents: {
      title: "Residents",
      price: "Free, forever",
      points: [
        { icon: "camera", title: "One photo is enough", body: "AI reads the photo and fills in what it is, where, and how serious it looks.", ai: true },
        { icon: "users", title: "No duplicate reports", body: "Already reported? Add your voice with one tap instead of filing again." },
        { icon: "message", title: "A real conversation", body: "Every report has a thread for neighbors, with replies from the City." },
        { icon: "badge-check", title: "Proof it was fixed", body: "When the City marks a repair done, neighbors confirm it with a photo." },
        { icon: "map", title: "A live map", body: "See hazards and repairs around you." },
      ] as Point[],
      whyFree:
        "Residents never pay. If reporting cost money, the blocks that could pay would get a louder voice. Free reporting gives every block the same voice, and the City better data.",
    },
    government: {
      title: "City government",
      price: "AI that helps you manage, decide and save",
      points: [
        { icon: "layers", title: "See everything in one place", body: "Every open issue on one map and one list, duplicates merged." },
        { icon: "list-ordered", title: "Know what to fix first", body: "Open formula: danger, reports, wait time. AI explains each rank; you set weights.", ai: true },
        { icon: "calculator", title: "Know the cost before you decide", body: "AI estimates each repair's cost before work starts, from past City jobs.", ai: true },
        { icon: "calendar", title: "Plan the repair schedule", body: "Pick projects, see predicted cost and crew time live, and fix repeat spots once." },
        { icon: "megaphone", title: "Keep residents informed", body: "One reply reaches everyone on a report; neighbor photos confirm the work held." },
        { icon: "file-text", title: "A yearly City Report", body: "Spending by type and by month, what got done this year, exported as a PDF.", ai: true },
      ] as Point[],
      softwareOnly:
        "We sell software only. Fix311 works on top of the 311 system a city already has: nothing to replace, no custom build, no consultants on site.",
    },
  },

  vision: {
    points: [
      {
        icon: "users",
        title: "Neighbors talk on every issue",
        body: "Residents contribute more and build stronger neighborhoods. They feel heard, and trust their government more.",
      },
      {
        icon: "globe",
        title: "Every repair in the open",
        body: "Repair costs and timelines are public. Anyone can follow a project from report to verified fix.",
      },
    ] as Point[],
    /** Example project trail. Simulated: an illustration, not a real record. */
    trail: [
      { label: "Reported", detail: "Pothole, photo", tone: "reported" },
      { label: "Neighbors joined", detail: "8 neighbors", tone: "community" },
      { label: "Scheduled by the City", detail: "Apr 2027 · predicted $112K", tone: "city" },
      { label: "City says done", detail: "Crew finished", tone: "done" },
      { label: "Verified fixed", detail: "Confirmed by neighbors", tone: "fixed" },
    ] as { label: string; detail: string; tone: "reported" | "community" | "city" | "done" | "fixed" }[],
  },

  business: {
    governments: [
      {
        icon: "link",
        title: "One platform, report to repair",
        // Not verified that filing and tracking are on different Chicago sites, so the neutral wording.
        // OIG Finding 1: public platforms don't clearly show request statuses or timeframes.
        body: "Today, filing a report and following the repair are separate steps.",
      },
      {
        icon: "handshake",
        title: "Brings neighbors together",
        body: "Threads and +1s show the City what each neighborhood needs most.",
      },
      {
        icon: "timer",
        title: "Saves staff time",
        body: "AI sorts, summarizes and reports on requests.",
        ai: true,
      },
    ] as Point[],
    investors: {
      dek: "Cities already pay for 311 software, and investors pay for the companies that sell it.",
      points: [
        {
          title: "The budget already exists.",
          body: "Cities already buy 311 software. Chicago put about $35 million into upgrading its current system. We sell into a line item that is already there.",
          sources: [CBS_311_35M],
        },
        {
          title: "Investors have already backed this category.",
          // CivicPlus About us: 13,000+ customers. Insight Partners' $290M majority investment (2021).
          // SeeClickFix acquired by CivicPlus in 2019 (GovTech).
          body: "CivicPlus, one of the largest companies in this space, has more than 13,000 government customers and a $290 million investment from Insight Partners. SeeClickFix, the best-known 311 app, is now part of it.",
          sources: [CIVICPLUS_ABOUT, GOVTECH_290M, STARTLAND_290M],
        },
        {
          title: "The most valuable part is still open.",
          body: "Every tool today stops at the work order. No one tells a city what a repair will cost before it decides, what to fix first, or what next year's budget should be. That is what Fix311 does.",
          sources: [] as Source[],
        },
      ] as { title: string; body: string; sources: Source[] }[],
      aiNative: [
        "Photo and voice filing",
        "Duplicate merging",
        "Cost and time prediction",
        "Verified outcomes",
      ],
    },
    audit: OIG_RELEASE,
  },

  market: {
    headline: "Every city has a 311. Almost none of them close the loop.",
    problem:
      "Every American city and town takes reports about potholes, broken streetlights and damaged sidewalks. Today's systems take the report and stop there: residents never learn whether anything was fixed.",
    problemQuote: "In a 2026 Inspector General audit, Chicago residents called 311 a “black hole.”",
    problemSource: OIG_RELEASE,
    figures: [
      {
        value: fmtInt(CENSUS_PLACES.total),
        label: "Cities and towns in the United States",
        tag: "Source",
        source: CENSUS_RELEASE,
      },
      {
        value: fmtInt(MARKET.cities),
        label: "Of them have more than 10,000 people",
        tag: "Source",
        source: CENSUS_RELEASE,
      },
      {
        value: `About ${fmtUsd(MARKET.total, true)}`,
        label: "A year, those cities alone, at Fix311 prices",
        tag: "Assumption",
        source: CENSUS_DATA,
      },
    ] as Figure[],
    market: MARKET,
    tiers: PRICE_TIERS,
    included: [
      { title: "Implementation", body: "Setup, connection to the city's current 311 system, and staff onboarding." },
      { title: "Upgrades", body: "Every new feature, at no extra charge." },
      { title: "Software maintenance", body: "Hosting, security, support and bug fixes." },
      { title: "AI usage", body: "Every photo read, every cost estimate, every priority explanation." },
      { title: "Data storage", body: "Every report, photo and repair record, kept year after year." },
      { title: "Cost estimate model", body: "Predicts each repair's cost and time, calibrated on the city's own past jobs." },
    ],
    noFees: "No setup fee. No per-report fee.",
    whyTiers:
      "Bigger cities pay more: more reports, more departments to onboard, more data to store, more repair history to calibrate.",
    phases: PHASES,
    /** Team planning targets (Assumption). Revenue and gross profit in $M; null = break-even. */
    targets: [
      { year: 1, cities: 1, revenue: 0.2, grossProfit: null },
      { year: 2, cities: 24, revenue: 1.8, grossProfit: 1.2 },
      { year: 3, cities: 60, revenue: 4.2, grossProfit: 2.9 },
      { year: 4, cities: 115, revenue: 7.3, grossProfit: 4.9 },
      { year: 5, cities: 204, revenue: 12.1, grossProfit: 8.3 },
      { year: 6, cities: 325, revenue: 18.2, grossProfit: 12.4 },
      { year: 7, cities: 514, revenue: 28.0, grossProfit: 19.5 },
    ] as { year: number; cities: number; revenue: number; grossProfit: number | null }[],
    targetsSource: TEAM_ESTIMATE as MaybeSource,
    softwareOnly: "We sell software only: one product, one price list, every city.",
  },

  competitors: {
    title: "Others stop at the work order. Fix311 goes all the way to the repair decision.",
    asOf: "Nov 2026",
    footnote: "Based on public product pages, Nov 2026. “Not listed” means we found no public mention.",
    profiles: [
      {
        // chicago.gov 311 page: request by phone, web and app; "create new service requests; check the
        // status of existing requests". OIG PDF: "dialing 311; visiting 311.chicago.gov; using the
        // CHI311 mobile application".
        name: "CHI311",
        maker: "What Chicago uses today",
        body: "Takes reports by phone, web and app. No cost estimates, open ranking or neighbor checks.",
        sources: [CHI311_PAGE, CHI311_APP, OIG_PDF],
      },
      {
        // Duplicates: staff "merge Requests together into one". Comments: status changes require "a
        // comment that will be public". Reopen: "If an issue is closed, you do have the option of
        // reopening it" until "approximately 7 days have passed".
        name: "SeeClickFix",
        maker: "A CivicPlus product",
        body: "Used by many cities. Merges duplicates, has comments, and lets residents reopen a closed request for about 7 days.",
        sources: [SCF_DUPLICATE, SCF_FAQ, SCF_STATUS],
      },
      {
        // GovTech Oct 2019: CivicPlus acquired SeeClickFix. Asset management came from Beehive
        // Industries (Jan 2025); its work orders track "labor, materials, and equipment usage".
        name: "CivicPlus",
        maker: "The full suite",
        body: "Owns SeeClickFix. Its asset management records what a repair cost after the work. It looks backward.",
        sources: [CP_WORK_ORDERS, CP_BEEHIVE, GOVTECH_SCF],
      },
    ] as CompetitorProfile[],
    rows: [
      {
        feature: "AI fills the whole form from one photo",
        // CHI311 App Store listing: "Snap a photo and submit it with a request", no AI. CivicPlus,
        // Jan 29, 2026: "AI tools analyze photo content and suggest the correct service request
        // category" in SeeClickFix. Team draft had No / No / No.
        chi311: "Not listed",
        seeclickfix: "Partial",
        civicplus: "Partial",
        fix311: "Yes",
        note: "Since Jan 2026, SeeClickFix suggests the request category from a photo. It doesn't fill the rest of the form.",
        sources: [CP_AI_2026, CHI311_APP],
      },
      {
        feature: "Merges duplicate reports",
        // OIG: Salesforce "frequently fails to couple duplicate complaints"; App Store v1.7.0: "Show
        // count of duplicate requests". SeeClickFix: staff "merge Requests together into one". CivicPlus
        // 311 CRM brochure: "duplicate detection".
        chi311: "Partial",
        seeclickfix: "Yes",
        civicplus: "Yes",
        fix311: "Yes",
        note: "The Inspector General found Chicago's system often fails to combine duplicate complaints.",
        sources: [OIG_PDF, SCF_DUPLICATE, CP_CRM_BROCHURE],
      },
      {
        feature: "Comment thread with government replies",
        // OIG: staff notes exist but "the public cannot see them on the CHI311 website or mobile
        // application". SeeClickFix: status changes require "a comment that will be public".
        chi311: "No",
        seeclickfix: "Yes",
        civicplus: "Yes",
        fix311: "Yes",
        sources: [OIG_PDF, SCF_STATUS],
      },
      {
        feature: "Neighbors confirm it was really fixed",
        // chicago.gov 311: "provide feedback upon completion" (the filer, not neighbors). SeeClickFix
        // resident FAQ: reopen a closed issue within ~7 days. Team draft had CHI311 = No.
        chi311: "Partial",
        seeclickfix: "Partial",
        civicplus: "Partial",
        fix311: "Yes",
        note: "CHI311 asks the filer for feedback on completion. SeeClickFix lets residents reopen within about 7 days.",
        sources: [CHI311_PAGE, SCF_FAQ],
      },
      {
        feature: "AI repair cost estimates, before work starts",
        // No AI cost estimate found in CivicPlus's Jan or Oct 2026 AI releases. Work orders track
        // "labor, materials, and equipment usage" (actuals). Team draft had No; no page shows absence.
        chi311: "Not listed",
        seeclickfix: "Not listed",
        civicplus: "Not listed",
        fix311: "Yes",
        note: "CivicPlus asset management tracks what a work order actually cost.",
        sources: [CP_WORK_ORDERS],
      },
      {
        feature: "AI explains why an issue is urgent",
        chi311: "Not listed",
        seeclickfix: "Not listed",
        civicplus: "Not listed",
        fix311: "Yes",
      },
      {
        feature: "Open priority formula the city can tune",
        // SeeClickFix: "Choose a priority from the drop-down list" (High/Normal/Low, by hand). The CivicPlus
        // CRM brochure mentions "automated routing, prioritization" without describing a formula.
        chi311: "Not listed",
        seeclickfix: "Not listed",
        civicplus: "Not listed",
        fix311: "Yes",
        note: "SeeClickFix staff set priority by hand: High, Normal or Low.",
        sources: [SCF_PRIORITY],
      },
      {
        feature: "Repair schedule with predicted cost and time",
        // chicago.gov 311 shows "the time it will take to resolve" (OIG: these estimates "do not align
        // with how long it actually takes"). CivicPlus "allows users to schedule preventive maintenance
        // tasks". Team draft had CHI311 = No, SeeClickFix = No.
        chi311: "Partial",
        seeclickfix: "Not listed",
        civicplus: "Partial",
        fix311: "Yes",
        note: "CHI311 shows an expected time to resolve. CivicPlus schedules preventive maintenance.",
        sources: [CHI311_PAGE, CP_WORK_ORDERS],
      },
      {
        feature: "A console built for City decision-makers",
        // SeeClickFix Reports tab: "analytics and performance metrics". CivicPlus blog (Feb 2026):
        // "leaders real-time insight into infrastructure needs". Team draft had No / No / No.
        chi311: "Not listed",
        seeclickfix: "Partial",
        civicplus: "Partial",
        fix311: "Yes",
        note: "SeeClickFix and CivicPlus offer reporting dashboards for staff and leaders.",
        sources: [SCF_REPORTS, CP_BLOG_LEADERS],
      },
      {
        feature: "Works on top of the current system, no replacement",
        // SeeClickFix lists hosted integrations with enterprise CRMs and work-order systems (Cityworks,
        // Maximo, …), but a city still buys it as the resident app. Team draft had No / No.
        chi311: "In use",
        seeclickfix: "Partial",
        civicplus: "Partial",
        fix311: "Yes",
        note: "SeeClickFix connects to many CRMs and work-order systems, but a city still adopts it as its 311 app.",
        fix311Note: "Simulated in this demo",
        sources: [SCF_INTEGRATIONS],
      },
    ] as CompetitorRow[],
    wins: [
      { icon: "calculator", title: "We look forward", body: "Others record what a repair cost after it is done. Fix311 tells the City what it will cost before anyone decides." },
      { icon: "list-ordered", title: "Built for the person who decides", body: "Other tools are built for the crew that does the work. Fix311 is built for the City officials who choose what to fix." },
      { icon: "badge-check", title: "Residents have the last word", body: "A repair is finished when neighbors confirm it, and that number is visible to everyone." },
      { icon: "layers", title: "Nothing to replace", body: "Fix311 sits on top of the system a city already runs." },
    ] as Point[],
  },

  team: {
    // Provided by the team (Nov 13). Photos: public/about/team/*.webp (320 px, from the team's headshots).
    members: [
      { name: "Nancy", role: "CEO", line: "Vision and pitch.", photo: "/about/team/nancy.webp" },
      { name: "Julia", role: "CFO", line: "Business model and fundraising.", photo: "/about/team/julia.webp" },
      { name: "Quentin", role: "CPO", line: "Product and design.", photo: "/about/team/quentin.webp" },
      { name: "Yishan", role: "CTO", line: "Engineering and AI reporting.", photo: "/about/team/yishan.webp" },
      { name: "William", role: "CSO", line: "Cost, time and urgency models.", photo: "/about/team/william.webp" },
    ] as TeamMember[],
    needFromUser: [] as string[],
  },

  nextSteps: {
    steps: [
      {
        icon: "globe",
        title: "Beyond Chicago",
        body: "From Chicago to cities in other states, in the order of the plan above.",
      },
      {
        icon: "school",
        title: "Parks and schools",
        body: "A simple way for students to report damaged shared spaces.",
      },
      {
        icon: "shield",
        title: "Stronger AI, security and privacy",
        body: "Automatic blurring of faces and license plates, and data protection.",
      },
    ] as Point[],
    cities: EXPANSION_CITIES,
    populationSource: CENSUS_DATA,
  },
};
