/**
 * The six demo tiles on "What's wrong?" (SPEC §4.1) and their cached AI results.
 * Cached results are the 8-second fallback too: the live analyze-photo call replaces them later.
 *
 * TODO(before demo): check every `sr_type` below against the imported request_types list
 * (SPEC §9.3). Pothole and streetlight names are known City types; the rest need confirming.
 */
import type { AiField, Category, DemoPhotoKey } from "./demo-content";
import { POTHOLE_FIELDS } from "./demo-content";

export type ReportCategory = {
  key: Category;
  label: string;
  photo: DemoPhotoKey;
  title: string;
  fields: AiField[];
  /** Open nearby reports the duplicate check finds (cached). >0 turns the button into "Add my +1". */
  duplicates: number;
  hazard?: boolean;
};

const URGENCY = ["Low", "Medium", "High"];

function fields(
  problem: string,
  problemReason: string,
  srType: string,
  department: string,
  departmentReason: string,
  size: string,
  sizeReason: string,
  urgency: string,
  urgencyReason: string,
): AiField[] {
  return [
    { key: "problem", label: "Problem", value: problem, reason: problemReason },
    { key: "sr_type", label: "City request type", value: srType, reason: "Picked from the City's request types" },
    { key: "department", label: "Department", value: department, reason: departmentReason },
    { key: "size", label: "Size", value: size, reason: sizeReason },
    { key: "urgency", label: "Urgency", value: urgency, reason: urgencyReason, options: URGENCY, kind: "urgency" },
    { key: "location", label: "Location", value: "S Woodlawn Ave & E 58th St", reason: "From your phone's location", kind: "location" },
  ];
}

export const REPORT_CATEGORIES: ReportCategory[] = [
  // The hero report (m1, S Woodlawn Ave & E 58th St) already has 8 neighbors on it.
  { key: "pothole", label: "Pothole", photo: "tilePothole", title: "Pothole in curb lane", fields: POTHOLE_FIELDS, duplicates: 8 },
  {
    key: "streetlight",
    label: "Streetlight out",
    photo: "tileStreetlight",
    title: "Streetlight out",
    fields: fields("Streetlight out", "Fixture dark, others lit", "Street Light Out Complaint", "CDOT", "Streetlights go to Transportation", "1 light", "One pole in frame", "Medium", "Dark stretch near a crosswalk"),
    duplicates: 0,
  },
  {
    key: "trash",
    label: "Dumped trash",
    photo: "tileTrash",
    title: "Dumped mattress in alley",
    fields: fields("Dumped trash", "Mattress and bags in alley", "Fly Dumping Complaint", "Streets and Sanitation", "Alleys go to Sanitation", "About 1 truckload", "Mattress plus 4 bags", "Medium", "Blocks part of the alley"),
    duplicates: 0,
  },
  {
    key: "rodents",
    label: "Rats",
    photo: "tileRats",
    title: "Rats near trash carts",
    fields: fields("Rats", "Rat beside a garbage cart", "Rodent Baiting/Rat Complaint", "Streets and Sanitation", "Rat baiting is Sanitation", "Alley, 1 block", "Seen near the carts", "Medium", "Torn bags nearby"),
    duplicates: 0,
  },
  {
    key: "ice",
    label: "Ice on road",
    photo: "tileIce",
    title: "Ice on the road",
    fields: fields("Ice on road", "Glossy ice across the lane", "Ice and Snow Removal Request", "Streets and Sanitation", "Snow and ice go to Sanitation", "Whole intersection", "Ice spans both lanes", "High", "Cars and bikes can slide"),
    duplicates: 0,
    hazard: true,
  },
  {
    key: "graffiti",
    label: "Graffiti",
    photo: "tileGraffiti",
    title: "Graffiti on garage",
    fields: fields("Graffiti", "Spray paint on brick", "Graffiti Removal Request", "Streets and Sanitation", "Graffiti Blasters are Sanitation", "~6 ft wide", "Compared to the garage door", "Low", "No hate speech seen"),
    duplicates: 0,
  },
];

export function categoryFor(key: string | undefined) {
  return REPORT_CATEGORIES.find((c) => c.key === key);
}
