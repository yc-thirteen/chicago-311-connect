/**
 * Real Fix311 demo content for the styleguide and seeds. Everything here is simulated unless
 * marked otherwise; the UI must tag it ("Simulated" / "Assumption" / "City of Chicago data").
 *
 * Photos: drop real Hyde Park photos (WebP, ≤ 300 KB) at these paths in public/demo/.
 * Until they exist, <DemoPhoto> renders a labeled placeholder.
 */
import { DEMO_POINT } from "./config";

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
};

export const HYDE_PARK_MARKERS: DemoMarker[] = [
  { id: "m1", category: "pothole", status: "reported", lat: DEMO_POINT.lat, lng: DEMO_POINT.lng, age: "2h", title: "Pothole in curb lane", address: "S Woodlawn Ave & E 58th St", neighbors: 4, photo: "potholeBefore" },
  { id: "m2", category: "streetlight", status: "crew_assigned", lat: 41.7935, lng: -87.5918, age: "5d", title: "Streetlight out", address: "S Dorchester Ave & E 56th St", neighbors: 3, photo: "tileStreetlight" },
  { id: "m3", category: "pothole", status: "disputed", lat: 41.7951, lng: -87.6013, age: "23d", title: "Pothole, marked done, still broken", address: "S Ellis Ave & E 55th St", neighbors: 6, photo: "neighbor2" },
  { id: "m4", category: "trash", status: "city_complete", lat: 41.7995, lng: -87.588, age: "1d", title: "Dumped mattress in alley", address: "E 53rd St & S Harper Ave", neighbors: 2, photo: "tileTrash" },
  { id: "m5", category: "graffiti", status: "verified_fixed", lat: 41.797, lng: -87.5845, age: "9d", title: "Graffiti on viaduct", address: "S Cornell Ave & E 54th St", neighbors: 4, photo: "tileGraffiti" },
  { id: "m6", category: "ice", status: "reported", lat: 41.7951, lng: -87.5853, age: "2h left", title: "Ice on the road", address: "S Lake Park Ave & E 55th St", neighbors: 5, hazard: true, photo: "tileIce" },
  { id: "m7", category: "rodents", status: "reported", lat: 41.7878, lng: -87.5985, age: "3d", title: "Rats near trash carts", address: "S University Ave & E 59th St", neighbors: 1, photo: "tileRats" },
];

export type BudgetProject = { id: string; name: string; amount: number };
export const WARD_MENU_BUDGET = 1_500_000;
export const FUNDED_PROJECTS: BudgetProject[] = [
  { id: "p1", name: "E 57th St resurfacing", amount: 412_000 },
  { id: "p2", name: "S Woodlawn Ave ADA ramps", amount: 96_000 },
  { id: "p3", name: "E 55th St lane markings", amount: 28_000 },
];
export const NEXT_PROJECT: BudgetProject = { id: "p4", name: "S Dorchester Ave, 5600 block", amount: 112_000 };
