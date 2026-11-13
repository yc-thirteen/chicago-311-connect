/**
 * Sensitive places around Hyde Park for the priority score's "place" component (SPEC §7.8).
 * Coordinates verified 2026-11-12 with OpenStreetMap Nominatim (search by name + street address).
 * `approx: true` = a point stands in for a large area (the UI tags it "Simulated").
 */
export type PlaceKind = "school" | "park" | "station";

export type Place = {
  id: string;
  name: string;
  /** Short form used in reasons: "Near Bret Harte school". */
  label: string;
  kind: PlaceKind;
  lat: number;
  lng: number;
  approx?: boolean;
};

export const PLACES: Place[] = [
  { id: "bret-harte", name: "Bret Harte Elementary School", label: "Bret Harte school", kind: "school", lat: 41.793679, lng: -87.5866244 },
  { id: "ray", name: "William H. Ray Elementary School", label: "Ray school", kind: "school", lat: 41.7922672, lng: -87.5943349 },
  { id: "kenwood", name: "Kenwood Academy", label: "Kenwood Academy", kind: "school", lat: 41.8039551, lng: -87.5895086 },
  { id: "murray", name: "Murray Language Academy", label: "Murray school", kind: "school", lat: 41.7987753, lng: -87.5930218 },
  { id: "lab", name: "University of Chicago Laboratory Schools", label: "the Lab School", kind: "school", lat: 41.788546, lng: -87.5931348 },
  { id: "nichols", name: "Nichols Park", label: "Nichols Park", kind: "park", lat: 41.7970294, lng: -87.5941778 },
  // The Midway is a mile-long strip; Nominatim returns its center point.
  { id: "midway", name: "Midway Plaisance", label: "the Midway", kind: "park", lat: 41.7875691, lng: -87.5939421, approx: true },
  { id: "harold-washington", name: "Harold Washington Park", label: "Harold Washington Park", kind: "park", lat: 41.8026101, lng: -87.5826483 },
  { id: "metra-55", name: "Metra 55th-56th-57th St station", label: "the 55th-56th-57th St Metra", kind: "station", lat: 41.7925061, lng: -87.5877553 },
  { id: "metra-59", name: "Metra 59th St (University of Chicago) station", label: "the 59th St Metra", kind: "station", lat: 41.7873718, lng: -87.5889215 },
];

/** Place component weight by kind: kids walking to school count most. Documented in SPEC §7.8. */
export const PLACE_KIND_WEIGHT: Record<PlaceKind, number> = { school: 1, park: 0.8, station: 0.7 };
export const PLACE_RADIUS_M = 150;

/** Haversine distance in meters. */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export type NearPlace = Place & { distanceM: number };

/** Places within `radius` meters, nearest first. */
export function placesNear(point: { lat: number; lng: number }, radius = PLACE_RADIUS_M, places: Place[] = PLACES): NearPlace[] {
  return places
    .map((p) => ({ ...p, distanceM: distanceM(point, p) }))
    .filter((p) => p.distanceM <= radius)
    .sort((a, b) => a.distanceM - b.distanceM);
}
