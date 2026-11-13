/**
 * App-wide config. One place for values that the demo, the map and the copy all share.
 */

/**
 * The pilot area's id in the database. Never shown in the UI (the console is the City of
 * Chicago's Government Console). It fills the `ward` column of work_orders, which the applied
 * schema (docs/sql/001–003) uses to partition plan rows; that column name is legacy.
 */
export const AREA_ID = 5;

/** Demo point: Charles M. Harper Center, 5807 S Woodlawn Ave (verified with OpenStreetMap / Nominatim). */
export const DEMO_POINT = { lat: 41.78893, lng: -87.59553 } as const;

/** CARTO Voyager (light) basemap for both apps. Free; attribution required. */
export const BASEMAP_STYLE = "https://basemaps.cartocdn.com/gl/voyager-gl-style/style.json";
export const BASEMAP_ATTRIBUTION = "© OpenStreetMap contributors © CARTO";

/**
 * Public (published) site URL. The "Open on your phone" QR encodes PUBLIC_APP_URL + "/resident".
 * Never localhost or the Lovable editor preview URL (that one needs a Lovable login).
 * UNCONFIRMED: assumed Lovable domain (returned "Project not found" on 2026-11-13, i.e. not
 * published yet or a different slug). If it changes, update it here and regenerate the QR.
 */
export const PUBLIC_APP_URL = "https://chicago-311-connect.lovable.app";
export const PUBLIC_APP_URL_CONFIRMED = false;
/** @deprecated use PUBLIC_APP_URL */
export const PUBLISHED_URL = PUBLIC_APP_URL;
/** What the QR on the desktop resident page opens. */
export const RESIDENT_APP_URL = `${PUBLIC_APP_URL}/resident`;

/**
 * Database features waiting on a SQL file in docs/sql/ that the user applies in Lovable.
 * "auto": use the table when it exists, otherwise fall back to local mock data (tagged Simulated).
 * "mock": always use mock data. "db": always use the database (errors surface).
 */
export type DbMode = "auto" | "mock" | "db";
export const DB_FEATURES: { comments: DbMode; verifyWithoutPhoto: DbMode; repairHistory: DbMode } = {
  comments: "auto", // docs/sql/007_comments.sql
  verifyWithoutPhoto: "auto", // docs/sql/008_verify_no_photo.sql
  repairHistory: "auto", // docs/sql/009_repair_history.sql
};
