/**
 * App-wide config. One place for values that the demo, the map and the copy all share.
 */

/**
 * Ward shown everywhere in the UI ("Ward 5 office", console header).
 * PLACEHOLDER: Hyde Park is split between wards. The 311 import step (SPEC §9.3) replaces this
 * with the most common `ward` among the imported records nearest Harper Center.
 */
export const WARD = 5;
export const WARD_IS_PLACEHOLDER = true;

/** Demo point: Charles M. Harper Center, 5807 S Woodlawn Ave (verified with OpenStreetMap / Nominatim). */
export const DEMO_POINT = { lat: 41.78893, lng: -87.59553 } as const;

/** CARTO Voyager (light) basemap for both apps. Free; attribution required. */
export const BASEMAP_STYLE = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
export const BASEMAP_ATTRIBUTION = "© OpenStreetMap contributors © CARTO";

/**
 * Published resident app URL, used for the "Open on your phone" QR (public/qr-resident.svg).
 * UNCONFIRMED: assumed Lovable domain. If it changes, regenerate the QR SVG too.
 */
export const PUBLISHED_URL = "https://chicago-311-connect.lovable.app";
