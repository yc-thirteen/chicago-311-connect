/** Small geo helpers shared by both map modes. */

export type LngLat = [number, number];

/** Great-circle distance in metres (haversine). */
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** "120 m" / "1.4 km" for list rows. */
export function formatDistance(m: number) {
  return m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
}

/** Midpoint of a line, for placing a marker on a block segment. */
export function midpoint(line: LngLat[]): LngLat {
  const a = line[0]!;
  const b = line[line.length - 1]!;
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

/** Parse a seed age label ("2h", "5d", "23d", "2h left") into an approximate createdAt. */
export function createdAtFromAge(age: string, now: number, hazardLifetimeH = 6) {
  const m = /^(\d+)\s*([mhd])(\s*left)?$/.exec(age.trim());
  if (!m) return now;
  const n = Number(m[1]);
  const unit = m[2] === "m" ? 60_000 : m[2] === "h" ? 3_600_000 : 86_400_000;
  // "2h left" on a 6 h hazard means it was reported 4 h ago.
  return m[3] ? now - (hazardLifetimeH * 3_600_000 - n * unit) : now - n * unit;
}
