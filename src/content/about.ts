/**
 * Content for the About page ("/"). SKELETON by the orchestrator: Subagent E owns this file and
 * fills it with researched, cited content (sources as comments). Subagent D renders it.
 * Keep the exported names and types stable; add optional fields if needed and say so.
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
};

export type Step = { title: string; caption: string; screenshot: string; alt: string };

export type Feature = { caption: string; screenshot: string; alt: string };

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

export const ABOUT = {
  hero: {
    headline: "Report a street problem in one photo. Follow it with your neighbors until it's fixed.",
    problem: "TODO(E): one sentence on the problem.",
    figures: [] as Figure[],
    ctaResident: "Try the resident app",
    ctaWard: "Open the ward console",
  },
  howItWorks: [] as Step[],
  features: [] as Feature[],
  ai: {
    touchpoints: [] as AiTouchpoint[],
    perReport: "AI calls per report: at most 3",
    principle: "Ranked by a public formula. AI only reads photos.",
  },
  finance: {
    figures: [] as FinanceFigure[],
    assumptions: [] as Assumption[],
    businessModel: "TODO(E)",
  },
  competitors: { asOf: "As of Nov 2026", columns: [] as string[], rows: [] as Competitor[] },
  team: { members: [] as TeamMember[], needFromUser: [] as string[] },
  nextSteps: { roadmap: [] as RoadmapStage[], cities: [] as ExpansionCity[] },
};
