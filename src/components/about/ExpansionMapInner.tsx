// Browser-only: imported lazily by ExpansionMapSlot (desktop widths only), so maplibre never runs
// during SSR and never downloads on phones.
//
// Same map setup as the app's ReportMap: CARTO Voyager, maplibre-gl v6 worker by URL, and the
// GeoJSON layer added through the map API (not <Source>/<Layer> JSX, which TanStack devtools'
// data-tsd-source prop breaks), re-added on every `styledata`.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import Map, { AttributionControl, Marker, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl, type GeoJSONSource, type Map as MaplibreMap } from "maplibre-gl";
// maplibre-gl v6 finds its worker by a relative URL, which Vite's dep pre-bundling breaks.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { FeatureCollection, LineString, Point as GeoPoint } from "geojson";
import type { ExpansionCity, PhaseId } from "@/content/about";
import { phaseOf } from "@/content/about";
import { BASEMAP_STYLE } from "@/lib/config";
import { cn } from "@/lib/utils";
import { CityDetails, PhaseBadge, fmtPop } from "./ExpansionMapParts";

setWorkerUrl(workerUrl);

/** Contiguous US, [west, south], [east, north]. */
const US_BOUNDS: [[number, number], [number, number]] = [
  [-124.8, 24.4],
  [-66.9, 49.4],
];
// Left/right leave room for the city labels (Los Angeles sits near the west edge).
const PADDING = { top: 56, bottom: 48, left: 96, right: 72 };
const POP_W = 288;
const LINE_ID = "expansion-lines";
const DOT_ID = "expansion-dots";

// At country scale the basemap's own city, road and POI labels compete with our markers.
const HIDE_LAYER =
  /^(place_country|place_city|place_capital|place_town|place_villages|place_hamlet|place_suburbs|poi_|roadname|housenumber)/;

type Side = "above" | "below" | "left" | "right";
/** Label side per marker, picked so labels clear each other in the crowded Midwest. */
const LABEL_SIDE: Record<string, Side> = {
  chicago: "above",
  minneapolis: "above",
  omaha: "left",
  pittsburgh: "above",
  nyc: "below",
  la: "below",
  illinois: "below",
};

/** One clickable marker: a city, or the Illinois group (its cities sit on top of Chicago at this scale). */
type Item = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  phase: PhaseId;
  pilot: boolean;
  cities: ExpansionCity[];
  group: boolean;
};

function itemsFrom(cities: ExpansionCity[]): Item[] {
  const out: Item[] = [];
  const il = cities.filter((c) => c.group === "illinois");
  for (const c of cities) {
    if (c.group) continue;
    out.push({ id: c.id, name: c.name, lat: c.lat, lng: c.lng, phase: c.phase, pilot: c.phase === "y1", cities: [c], group: false });
  }
  if (il.length) {
    // The group chip hangs below the southernmost Illinois city, centered on the group.
    const lng = il.reduce((s, c) => s + c.lng, 0) / il.length;
    const lat = Math.min(...il.map((c) => c.lat)) - 0.6;
    out.splice(1, 0, { id: "illinois", name: `${il.length} Illinois cities`, lat, lng, phase: il[0]!.phase, pilot: false, cities: il, group: true });
  }
  return out;
}
/** Great-circle arc between two [lng, lat] points (spherical interpolation). */
function arc(a: [number, number], b: [number, number], steps = 48): [number, number][] {
  const rad = Math.PI / 180;
  const toV = ([lng, lat]: [number, number]) => [
    Math.cos(lat * rad) * Math.cos(lng * rad),
    Math.cos(lat * rad) * Math.sin(lng * rad),
    Math.sin(lat * rad),
  ];
  const va = toV(a);
  const vb = toV(b);
  const dot = Math.min(1, Math.max(-1, va[0]! * vb[0]! + va[1]! * vb[1]! + va[2]! * vb[2]!));
  const omega = Math.acos(dot);
  if (omega < 1e-6) return [a, b];
  const out: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const k1 = Math.sin((1 - t) * omega) / Math.sin(omega);
    const k2 = Math.sin(t * omega) / Math.sin(omega);
    const x = k1 * va[0]! + k2 * vb[0]!;
    const y = k1 * va[1]! + k2 * vb[1]!;
    const z = k1 * va[2]! + k2 * vb[2]!;
    out.push([Math.atan2(y, x) / rad, Math.atan2(z, Math.hypot(x, y)) / rad]);
  }
  return out;
}

function linesFrom(cities: ExpansionCity[]): FeatureCollection<LineString> {
  const pilot = cities.find((c) => c.phase === "y1");
  return {
    type: "FeatureCollection",
    features: pilot
      ? cities
          .filter((c) => c.phase !== "y1")
          .map((c) => ({
            type: "Feature" as const,
            properties: { id: c.id, color: phaseOf(c.phase).color },
            geometry: {
              type: "LineString" as const,
              coordinates: arc([pilot.lng, pilot.lat], [c.lng, c.lat]),
            },
          }))
      : [],
  };
}

/** Illinois cities as small static dots (their names live in the group chip's popover). */
function dotsFrom(cities: ExpansionCity[]): FeatureCollection<GeoPoint> {
  return {
    type: "FeatureCollection",
    features: cities
      .filter((c) => c.group)
      .map((c) => ({
        type: "Feature" as const,
        properties: { id: c.id, color: phaseOf(c.phase).color },
        geometry: { type: "Point" as const, coordinates: [c.lng, c.lat] },
      })),
  };
}

function ensureMapExtras(
  map: MaplibreMap,
  lines: FeatureCollection<LineString>,
  dots: FeatureCollection<GeoPoint>,
) {
  try {
    for (const layer of map.getStyle()?.layers ?? []) {
      if (HIDE_LAYER.test(layer.id) && map.getLayoutProperty(layer.id, "visibility") !== "none") {
        map.setLayoutProperty(layer.id, "visibility", "none");
      }
    }
    const src = map.getSource(LINE_ID) as GeoJSONSource | undefined;
    if (!src) map.addSource(LINE_ID, { type: "geojson", data: lines });
    else src.setData(lines);
    if (!map.getLayer(LINE_ID)) {
      map.addLayer({
        id: LINE_ID,
        type: "line",
        source: LINE_ID,
        layout: { "line-cap": "round", "line-join": "round" },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 1.75,
          "line-opacity": 0.9,
          "line-dasharray": [1.5, 2.5],
        },
      });
    }
    const dsrc = map.getSource(DOT_ID) as GeoJSONSource | undefined;
    if (!dsrc) map.addSource(DOT_ID, { type: "geojson", data: dots });
    else dsrc.setData(dots);
    if (!map.getLayer(DOT_ID)) {
      map.addLayer({
        id: DOT_ID,
        type: "circle",
        source: DOT_ID,
        paint: {
          "circle-radius": 5,
          "circle-color": ["get", "color"],
          "circle-stroke-color": "#FFFFFF",
          "circle-stroke-width": 2,
        },
      });
    }
  } catch {
    // The style is mid-swap; the next styledata will add it.
  }
}

/** Where the visible label sits relative to the 44 px marker. */
const LABEL_POS: Record<Side, string> = {
  above: "bottom-full left-1/2 -mb-1 -translate-x-1/2",
  below: "top-full left-1/2 -mt-1 -translate-x-1/2",
  left: "right-full top-1/2 -mr-1 -translate-y-1/2",
  right: "left-full top-1/2 -ml-1 -translate-y-1/2",
};

export default function ExpansionMapInner({ cities }: { cities: ExpansionCity[] }) {
  const ref = useRef<MapRef>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // Escape returns focus to the marker; that focus must not reopen the popover.
  const skipFocusOpen = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const [painted, setPainted] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [pinned, setPinned] = useState(false);
  const [, setTick] = useState(0);
  // Measured popover height; used to flip it below when there's no room above.
  const [popH, setPopH] = useState(132);
  const popRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const uid = useId();

  const extras = useRef({ lines: linesFrom(cities), dots: dotsFrom(cities) });
  extras.current = { lines: linesFrom(cities), dots: dotsFrom(cities) };
  const items = itemsFrom(cities);

  // Layers + label hiding, re-applied whenever the style reloads. Keep the US fitted on resize.
  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    const onStyle = () => ensureMapExtras(map, extras.current.lines, extras.current.dots);
    const onResize = () => {
      map.fitBounds(US_BOUNDS, { padding: PADDING, animate: false });
      setTick((t) => t + 1);
    };
    onStyle();
    map.on("styledata", onStyle);
    map.on("resize", onResize);
    return () => {
      map.off("styledata", onStyle);
      map.off("resize", onResize);
    };
  }, [loaded]);

  // One popover at a time: Escape or a press outside closes it.
  useEffect(() => {
    if (!open) return;
    const close = () => {
      setOpen(null);
      setPinned(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const btn = document.getElementById(`${uid}-btn-${open}`);
      const hadFocus = !!btn?.parentElement?.contains(document.activeElement);
      close();
      if (hadFocus && btn) {
        skipFocusOpen.current = true;
        btn.focus();
        skipFocusOpen.current = false;
      }
    };
    const onDown = (e: PointerEvent) => {
      const box = document.getElementById(`${uid}-mk-${open}`);
      if (box && !box.contains(e.target as Node)) close();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, uid]);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  useLayoutEffect(() => {
    const h = popRef.current?.offsetHeight;
    if (h && Math.abs(h - popH) > 1) setPopH(h);
  }, [open, popH]);

  const show = (id: string) => {
    clearTimeout(closeTimer.current);
    if (open !== id) setPinned(false);
    setOpen(id);
  };
  const hideSoon = () => {
    clearTimeout(closeTimer.current);
    if (pinned) return;
    closeTimer.current = setTimeout(() => setOpen(null), 180);
  };

  // Keep the popover inside the map box: shift it sideways near the edges, flip it below when
  // the marker sits near the top.
  const placement = (it: Item, side: Side) => {
    const map = ref.current?.getMap();
    const w = wrap.current?.clientWidth ?? 0;
    if (!map || !w) return { shift: 0, below: false };
    const p = map.project([it.lng, it.lat]);
    let shift = 0;
    if (p.x - POP_W / 2 < 8) shift = 8 - (p.x - POP_W / 2);
    else if (p.x + POP_W / 2 > w - 8) shift = w - 8 - (p.x + POP_W / 2);
    const gapAbove = side === "above" ? 34 : 6;
    return { shift, below: p.y - 22 - gapAbove - popH < 8 };
  };

  return (
    <div ref={wrap} className="relative size-full">
      <Map
        ref={ref}
        onLoad={() => setLoaded(true)}
        onIdle={() => setPainted(true)}
        initialViewState={{ bounds: US_BOUNDS, fitBoundsOptions: { padding: PADDING } }}
        mapStyle={BASEMAP_STYLE}
        attributionControl={false}
        interactive={false}
        style={{ width: "100%", height: "100%" }}
      >
        <AttributionControl compact={false} position="bottom-right" />
        {items.map((it) => {
          const isOpen = open === it.id;
          const side = LABEL_SIDE[it.id] ?? "below";
          const phase = phaseOf(it.phase);
          const { shift, below } = isOpen ? placement(it, side) : { shift: 0, below: false };
          const popId = `${uid}-pop-${it.id}`;
          const name = it.group ? "Illinois" : it.name;
          return (
            <Marker
              key={it.id}
              longitude={it.lng}
              latitude={it.lat}
              anchor="center"
              style={{ zIndex: isOpen ? 20 : it.pilot ? 4 : 3 }}
            >
              <div
                id={`${uid}-mk-${it.id}`}
                className="relative size-11"
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") show(it.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") hideSoon();
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setOpen((o) => (o === it.id ? null : o));
                    setPinned(false);
                  }
                }}
              >
                <button
                  id={`${uid}-btn-${it.id}`}
                  type="button"
                  aria-label={
                    // Starts with the visible label text, word for word (WCAG 2.5.3).
                    it.group
                      ? `${it.name} ${phase.badge}: ${it.cities.map((c) => c.name).join(", ")}`
                      : `${it.name} ${it.pilot ? phase.badge : phase.label}`
                  }
                  aria-expanded={isOpen}
                  aria-controls={popId}
                  onFocus={() => {
                    if (!skipFocusOpen.current) show(it.id);
                  }}
                  onClick={() => {
                    if (isOpen && pinned) {
                      setOpen(null);
                      setPinned(false);
                    } else {
                      clearTimeout(closeTimer.current);
                      setOpen(it.id);
                      setPinned(true);
                    }
                  }}
                  className="group absolute inset-0 flex items-center justify-center rounded-full"
                >
                  {it.pilot && !reduce && painted ? (
                    <motion.span
                      aria-hidden="true"
                      className="absolute size-4 rounded-full"
                      style={{ backgroundColor: phase.color }}
                      initial={{ scale: 1, opacity: 0.55 }}
                      whileInView={{ scale: 3.2, opacity: 0 }}
                      viewport={{ once: true, amount: 1 }}
                      transition={{ duration: 1.6, ease: "easeOut", delay: 0.3 }}
                    />
                  ) : null}
                  {it.group ? (
                    // The group has no dot of its own: its four cities are the dots above it.
                    <span aria-hidden="true" className="relative h-3 w-0.5 rounded-full bg-[#9AA8B8]" />
                  ) : (
                    <span
                      aria-hidden="true"
                      className={cn(
                        "relative rounded-full shadow-float ring-[3px] ring-white transition-transform group-hover:scale-110",
                        it.pilot ? "size-4" : "size-3.5",
                        isOpen && "scale-110",
                      )}
                      style={{ backgroundColor: phase.color }}
                    />
                  )}
                  {/* Visible label; part of the button so it's clickable too. */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute flex h-7 items-center gap-1.5 rounded-chip bg-white/95 pr-1 pl-2 whitespace-nowrap shadow-float ring-1 ring-hairline",
                      LABEL_POS[side],
                    )}
                  >
                    <span className="text-caption font-semibold text-ink">{it.name}</span>{" "}
                    <PhaseBadge phase={it.phase} short={!it.pilot} />
                  </span>
                </button>

                {isOpen ? (
                  <div
                    ref={popRef}
                    id={popId}
                    role="group"
                    aria-labelledby={`${popId}-name`}
                    className={cn(
                      "absolute left-1/2 rounded-card bg-card p-4 text-left shadow-float ring-1 ring-hairline",
                      below
                        ? side === "below"
                          ? "top-[calc(100%+34px)]"
                          : "top-[calc(100%+6px)]"
                        : side === "above"
                          ? "bottom-[calc(100%+34px)]"
                          : "bottom-[calc(100%+6px)]",
                    )}
                    style={{ width: POP_W, transform: `translateX(calc(-50% + ${shift}px))` }}
                  >
                    {it.group ? (
                      <>
                        <p className="flex flex-wrap items-center gap-2">
                          <span id={`${popId}-name`} className="text-body-strong text-ink">
                            {name}: mid-size cities
                          </span>
                          <PhaseBadge phase={it.phase} />
                        </p>
                        <ul className="mt-2 flex flex-col gap-1">
                          {it.cities.map((c) => (
                            <li key={c.id} className="flex justify-between gap-3 text-caption">
                              <span className="font-semibold text-ink">{c.name}</span>
                              <span className="text-steel">{fmtPop(c.population)}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="mt-2 text-caption text-steel">Census, July 1, 2024.</p>
                      </>
                    ) : (
                      <CityDetails city={it.cities[0]!} headingId={`${popId}-name`} />
                    )}
                  </div>
                ) : null}
              </div>
            </Marker>
          );
        })}
      </Map>

      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-[15] flex items-center justify-center bg-[#E9EEF2] transition-opacity duration-300",
          painted ? "opacity-0" : "opacity-100",
        )}
      >
        {painted ? null : (
          <span className="rounded-chip bg-white/90 px-3 py-1.5 text-caption font-semibold text-steel">
            Loading map…
          </span>
        )}
      </div>
    </div>
  );
}
