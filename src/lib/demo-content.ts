/**
 * Real Fix311 demo content for the styleguide and seeds. Everything here is simulated unless
 * marked otherwise; the UI must tag it ("Simulated" / "Assumption" / "City of Chicago data").
 *
 * Photos: drop real Hyde Park photos (WebP, ≤ 300 KB) at these paths in public/demo/.
 * Until they exist, <DemoPhoto> renders a labeled placeholder.
 */
import { createdAtFromAge } from "./geo";

// Bump when files in public/demo/ change. These URLs 404'd before the photos existed, and
// browsers and the Lovable preview cache those 404s; a new query string sidesteps the stale cache.
const V = "?v=2";

export const PHOTOS = {
  potholeBefore: { src: `/demo/pothole-before.webp${V}`, alt: "Pothole in the curb lane on S Woodlawn Ave", label: "Pothole, before" },
  potholeAfter: { src: `/demo/pothole-after.webp${V}`, alt: "The same spot on S Woodlawn Ave, freshly patched", label: "Pothole, patched" },
  neighbor1: { src: `/demo/neighbor-1.webp${V}`, alt: "Neighbor's photo of the same pothole, closer", label: "Neighbor photo" },
  neighbor2: { src: `/demo/neighbor-2.webp${V}`, alt: "Neighbor's photo of the pothole at night", label: "Neighbor photo" },
  neighbor3: { src: `/demo/neighbor-3.webp${V}`, alt: "Neighbor's photo of a car swerving around the pothole", label: "Neighbor photo" },
  tilePothole: { src: `/demo/tile-pothole.webp${V}`, alt: "Pothole with broken edges in a residential street", label: "Pothole" },
  tileStreetlight: { src: `/demo/tile-streetlight.webp${V}`, alt: "A dark streetlight at dusk while the others are lit", label: "Streetlight out" },
  tileTrash: { src: `/demo/tile-trash.webp${V}`, alt: "A mattress and garbage bags dumped in an alley", label: "Dumped trash" },
  tileRats: { src: `/demo/tile-rats.webp${V}`, alt: "A rat next to a garbage cart in an alley", label: "Rats" },
  tileIce: { src: `/demo/tile-ice.webp${V}`, alt: "Ice and slush across a residential intersection", label: "Ice on road" },
  tileGraffiti: { src: `/demo/tile-graffiti.webp${V}`, alt: "Graffiti on a brick alley garage", label: "Graffiti" },
  roadWork: { src: `/demo/road-work.webp${V}`, alt: "Road crew resurfacing E 57th St", label: "Road work" },
  potholeEllis: { src: `/demo/pothole-ellis.webp${V}`, alt: "Small pothole near a crosswalk at S Ellis Ave & E 55th St", label: "Pothole" },
  trashAfter: { src: `/demo/trash-after.webp${V}`, alt: "The same alley with the mattress and bags removed", label: "Alley, cleared" },
  graffitiAfter: { src: `/demo/graffiti-after.webp${V}`, alt: "The same garage wall with the graffiti painted over", label: "Wall, painted over" },
  landingResident: { src: `/demo/landing-resident.webp${V}`, alt: "A resident's hand photographing a pothole with a phone", label: "Resident photo" },
} as const;
export type DemoPhotoKey = keyof typeof PHOTOS;

export type Neighbor = { id: string; name: string; tint: "marigold" | "sky" | "green" };
export const NEIGHBORS: Neighbor[] = [
  { id: "maya", name: "Maya R.", tint: "marigold" },
  { id: "dev", name: "Dev P.", tint: "sky" },
  { id: "luis", name: "Luis G.", tint: "green" },
  { id: "grace", name: "Grace O.", tint: "marigold" },
  { id: "sam", name: "Sam K.", tint: "sky" },
  { id: "ana", name: "Ana T.", tint: "green" },
  { id: "theo", name: "Theo W.", tint: "marigold" },
  { id: "priya", name: "Priya N.", tint: "sky" },
];
export const YOU: Neighbor = { id: "you", name: "You", tint: "marigold" };

export type AiField = {
  key: string;
  label: string;
  value: string;
  reason?: string;
  options?: string[];
  kind?: "urgency" | "location";
};

export const POTHOLE_FIELDS: AiField[] = [
  { key: "problem", label: "Problem", value: "Pothole", reason: "Dark depression, broken edges", options: ["Pothole", "Cracked pavement", "Sinkhole"] },
  { key: "sr_type", label: "City request type", value: "Pothole in Street Complaint", reason: "Picked from the City's request types" },
  { key: "department", label: "Department", value: "CDOT", reason: "Streets go to Transportation", options: ["CDOT", "Streets and Sanitation", "Water Management"] },
  { key: "size", label: "Size", value: "~2 ft wide, ~4 in deep", reason: "Estimated from the curb height" },
  { key: "urgency", label: "Urgency", value: "High", reason: "Curb lane on a bike route", options: ["Low", "Medium", "High"], kind: "urgency" },
  { key: "location", label: "Location", value: "S Woodlawn Ave & E 58th St", reason: "From your phone's location", kind: "location" },
];

export type ReportStatus = "reported" | "crew_assigned" | "city_complete" | "verified_fixed" | "disputed";
export type Category = "pothole" | "streetlight" | "trash" | "rodents" | "graffiti" | "sidewalk" | "tree" | "ice" | "snow" | "flooding";

export type DemoMarker = {
  id: string;
  category: Category;
  status: ReportStatus;
  lat: number;
  lng: number;
  age: string;
  title: string;
  address: string;
  neighbors: number;
  hazard?: boolean;
  photo?: DemoPhotoKey;
  /** Road problems: [lng, lat] line along the block, drawn as a colored line (resident map). */
  segment?: [number, number][];
  /** "road_work" = a crew is working on the street (status crew_assigned). */
  kind?: "road_work";
  /** Road work end, e.g. "Fri". */
  until?: string;
  /** Disputed reports collect neighbor signatures to send to the City. */
  petition?: { signatures: number; threshold: number };
  /** Epoch ms. Seeds are relative to the demo clock (demoNow); feeds "New in last 24h". */
  createdAt?: number;
};

// Coordinates verified against OpenStreetMap (Overpass intersection nodes, and Nominatim street
// geometry solved on the Chicago grid where Overpass was down). Segments are [lng, lat] along the block.
const HOUR = 3_600_000;

/**
 * The demo clock: the start of the current hour (UTC and Chicago hours line up). Seed times derive
 * from it at read time, not at module load, so the server render and the browser's hydration agree
 * (a module-level Date.now() differs between the long-lived server and the browser, and is 0 in a
 * Worker's global scope). Server and browser only disagree in the seconds around the full hour.
 */
export function demoNow(t: number = Date.now()): number {
  return Math.floor(t / HOUR) * HOUR;
}

// createdAt is a getter: read (or spread) at render time it follows the demo clock.
const seed = (m: Omit<DemoMarker, "createdAt">): DemoMarker =>
  Object.defineProperty({ ...m } as DemoMarker, "createdAt", {
    get: () => createdAtFromAge(m.age, demoNow()),
    enumerable: true,
    configurable: true,
  });

export const HYDE_PARK_MARKERS: DemoMarker[] = [
  // The hero report used everywhere: next to Booth Harper Center. City marked it done; neighbors say still broken.
  seed({
    id: "m1",
    category: "pothole",
    status: "disputed",
    lat: 41.78962,
    lng: -87.59642,
    age: "23d",
    title: "Pothole in curb lane",
    address: "S Woodlawn Ave & E 58th St",
    neighbors: 8,
    photo: "potholeBefore",
    petition: { signatures: 7, threshold: 8 },
    segment: [
      [-87.59642, 41.78962],
      [-87.59638, 41.7878],
    ],
  }),
  seed({ id: "m2", category: "streetlight", status: "crew_assigned", lat: 41.79332, lng: -87.59164, age: "5d", title: "Streetlight out", address: "S Dorchester Ave & E 56th St", neighbors: 3, photo: "tileStreetlight" }),
  seed({
    id: "m3",
    category: "pothole",
    status: "reported",
    lat: 41.79518,
    lng: -87.60128,
    age: "1d",
    title: "Pothole near the corner",
    address: "S Ellis Ave & E 55th St",
    neighbors: 2,
    photo: "potholeEllis",
    segment: [
      [-87.60128, 41.79518],
      [-87.60135, 41.79321],
    ],
  }),
  seed({ id: "m4", category: "trash", status: "city_complete", lat: 41.79955, lng: -87.58909, age: "1d", title: "Dumped mattress in alley", address: "E 53rd St & S Harper Ave", neighbors: 2, photo: "tileTrash" }),
  seed({ id: "m5", category: "graffiti", status: "verified_fixed", lat: 41.79814, lng: -87.58548, age: "9d", title: "Graffiti on viaduct", address: "S Cornell Ave & E 54th St", neighbors: 4, photo: "tileGraffiti" }),
  seed({
    id: "m6",
    category: "ice",
    status: "reported",
    lat: 41.7952,
    lng: -87.58754,
    age: "2h left",
    title: "Ice on the road",
    address: "S Lake Park Ave & E 55th St",
    neighbors: 5,
    hazard: true,
    photo: "tileIce",
    segment: [
      [-87.58754, 41.7952],
      [-87.58794, 41.79336],
    ],
  }),
  seed({ id: "m7", category: "rodents", status: "reported", lat: 41.78778, lng: -87.59799, age: "3d", title: "Rats near trash carts", address: "S University Ave & E 59th St", neighbors: 1, photo: "tileRats" }),
  // Road work: a crew is on the street. Drawn as an ink line with a wrench on the resident map.
  seed({
    id: "m8",
    category: "pothole",
    kind: "road_work",
    status: "crew_assigned",
    // Kimbark end of the Woodlawn-Kimbark segment, so it never stacks on the hero at 58th.
    lat: 41.79145,
    lng: -87.5949,
    age: "2d",
    title: "Road work on E 57th St",
    address: "E 57th St, Woodlawn to Kimbark",
    until: "Fri",
    neighbors: 0,
    photo: "roadWork",
    segment: [
      [-87.59643, 41.79143],
      [-87.59483, 41.79145],
    ],
  }),
];

