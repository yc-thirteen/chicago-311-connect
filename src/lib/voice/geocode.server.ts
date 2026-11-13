/**
 * Reverse geocoding with OpenStreetMap Nominatim (server only). Usage policy: a real
 * User-Agent, at most 1 request per second, no bulk use. A slow or failed lookup never
 * blocks a report: the spoken line just says "near you".
 */
import { matchExpressway, shortStreet, type Expressway } from "./rules";

const NOMINATIM = "https://nominatim.openstreetmap.org/reverse";
const USER_AGENT = "Fix311-demo/0.1";
const TIMEOUT_MS = 3_000;

export type Place = { street: string | null; address: string | null; expressway: Expressway | null };

let lastCall = 0;
async function politeGate() {
  const wait = lastCall + 1_000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall = Date.now();
}

type NominatimReverse = {
  name?: string;
  display_name?: string;
  address?: { road?: string; house_number?: string; neighbourhood?: string; suburb?: string };
  extratags?: { ref?: string } | null;
  namedetails?: { ref?: string; name?: string } | null;
};

/** One Nominatim lookup at street zoom. Returns null when the point has no named road. */
async function lookup(lat: number, lng: number, fetchImpl: typeof fetch): Promise<Place | null> {
  await politeGate();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const url = `${NOMINATIM}?format=jsonv2&zoom=16&namedetails=1&extratags=1&lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}`;
    const res = await fetchImpl(url, {
      signal: controller.signal,
      headers: { "user-agent": USER_AGENT, "accept-language": "en-US" },
    });
    if (!res.ok) return null;
    const body = (await res.json()) as NominatimReverse;
    const road = body.address?.road || body.namedetails?.name || body.name || null;
    if (!road) return null;
    const ref = body.namedetails?.ref ?? body.extratags?.ref ?? null;
    const street = shortStreet(road);
    return {
      street,
      address: body.address?.house_number ? `${body.address.house_number} ${street}` : street,
      expressway: matchExpressway({ name: road, ref }),
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Street for a point. Plazas and campus paths (Harper Center sits on one) have no road, so if
 * the exact point fails we try two nearby points (~60 m west, ~45 m north) before giving up.
 */
export async function reverseGeocode(lat: number, lng: number, fetchImpl: typeof fetch = fetch): Promise<Place> {
  const tries: [number, number][] = [
    [lat, lng],
    [lat, lng - 0.0008],
    [lat + 0.0004, lng],
  ];
  for (const [la, ln] of tries) {
    const place = await lookup(la, ln, fetchImpl);
    if (place) return place;
  }
  return { street: null, address: null, expressway: null };
}
