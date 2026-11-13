/**
 * Simulated conversation for the hero pothole (m1, S Woodlawn Ave & E 58th St). Fictional
 * neighbors from NEIGHBORS, demo photos from PHOTOS. Tagged "Simulated" wherever it shows.
 *
 * Dates follow the hero story used everywhere (resident.r.$id.tsx DATES, StatusTracker):
 * reported Tue Oct 20 → crew assigned Oct 26 → City marked it complete Mon Nov 2 →
 * neighbors dispute it (Nov 3 to Nov 9) → the City answers. Times are Chicago time
 * (CDT until Nov 1, CST after). The same rows are inserted by docs/sql/007_comments.sql
 * with the same demo_key, so once the table exists the database copy replaces these.
 *
 * Neighbor count: Maya reported it and 7 neighbors joined by Oct 30, so Priya's join reads
 * "8 neighbors now", the seeded count of the hero (HYDE_PARK_MARKERS m1.neighbors = 8).
 */
import type { DemoPhotoKey } from "./demo-content";

export type SeedKind = "comment" | "verification" | "official_reply" | "join";

export type SeedMessage = {
  demoKey: string;
  reportId: string;
  kind: SeedKind;
  author: string;
  body: string;
  photos: DemoPhotoKey[];
  verdict?: "fixed" | "still_broken";
  aiLabel?: string;
  at: string;
};

/** Status events of the hero story (not messages; they come from the report's status history). */
export type SeedMilestone = {
  key: "reported" | "city_complete" | "disputed";
  reportId: string;
  at: string;
};

export const HERO_ID = "m1";

export const HERO_MILESTONES: SeedMilestone[] = [
  { key: "reported", reportId: HERO_ID, at: "2026-10-20T07:42:00-05:00" },
  { key: "city_complete", reportId: HERO_ID, at: "2026-11-02T14:20:00-06:00" },
  { key: "disputed", reportId: HERO_ID, at: "2026-11-09T09:00:00-06:00" },
];

export const SEED_MESSAGES: SeedMessage[] = [
  {
    demoKey: "m1-c1",
    reportId: HERO_ID,
    kind: "comment",
    author: "Dev P.",
    body: "Same one from the bike lane side. My front wheel dropped right into it.",
    photos: ["neighbor1"],
    at: "2026-10-20T18:10:00-05:00",
  },
  {
    demoKey: "m1-c2",
    reportId: HERO_ID,
    kind: "comment",
    author: "Luis G.",
    body: "Watched two cars swerve into the oncoming lane to miss it this morning.",
    photos: ["neighbor3"],
    at: "2026-10-22T08:05:00-05:00",
  },
  {
    demoKey: "m1-c3",
    reportId: HERO_ID,
    kind: "comment",
    author: "Grace O.",
    body: "Worse after last night's rain. The edge broke off and it's deeper now.",
    photos: [],
    at: "2026-10-24T07:30:00-05:00",
  },
  {
    demoKey: "m1-c4",
    reportId: HERO_ID,
    kind: "official_reply",
    author: "City of Chicago",
    body: "Thanks, everyone. CDOT has this on the patch list. Crew assigned for Oct 28.",
    photos: [],
    at: "2026-10-26T10:12:00-05:00",
  },
  {
    demoKey: "m1-c5",
    reportId: HERO_ID,
    kind: "join",
    author: "Priya N.",
    body: "8 neighbors now",
    photos: [],
    at: "2026-10-30T19:20:00-05:00",
  },
  {
    demoKey: "m1-c6",
    reportId: HERO_ID,
    kind: "verification",
    author: "Sam K.",
    body: "The patch is already gone. Same hole.",
    photos: ["neighbor2"],
    verdict: "still_broken",
    aiLabel: "pothole still visible",
    at: "2026-11-03T07:55:00-06:00",
  },
  {
    demoKey: "m1-c7",
    reportId: HERO_ID,
    kind: "verification",
    author: "Ana T.",
    body: "Still there a week after the City closed it.",
    photos: ["tilePothole"],
    verdict: "still_broken",
    aiLabel: "pothole still visible",
    at: "2026-11-08T17:40:00-06:00",
  },
  {
    demoKey: "m1-c8",
    reportId: HERO_ID,
    kind: "official_reply",
    author: "City of Chicago",
    body: "Sending a crew back. Added to the 2027 resurfacing plan.",
    photos: [],
    at: "2026-11-10T11:05:00-06:00",
  },
];
