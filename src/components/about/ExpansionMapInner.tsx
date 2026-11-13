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
import type { FeatureCollection, LineString } from "geojson";
import type { ExpansionCity } from "@/content/about";
import { BASEMAP_STYLE } from "@/lib/config";
import { cn } from "@/lib/utils";
import { CityDetails, CityStatusBadge } from "./ExpansionMapParts";

setWorkerUrl(workerUrl);

/** Contiguous US, [west, south], [east, north]. */
const US_BOUNDS: [[number, number], [number, number]] = [
  [-124.8, 24.4],
  [-66.9, 49.4],
];
// Left/right leave room for the centered city labels (San Francisco sits on the west edge).
const PADDING = { top: 52, bottom: 48, left: 88, right: 64 };
// Chicago and New York are close at this zoom: Chicago's label sits above its dot, the rest below.
const LABEL_ABOVE = new Set<ExpansionCity["id"]>(["chicago"]);
const POP_W = 288;
const LINE_ID = "expansion-lines";

// At country scale the basemap's own city, road and POI labels compete with our three markers.
const HIDE_LAYER =
  /^(place_city|place_capital|place_town|place_villages|place_hamlet|place_suburbs|poi_|roadname|housenumber)/;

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
  const pilot = cities.find((c) => c.status === "Pilot");
  return {
    type: "FeatureCollection",
    features: pilot
      ? cities
          .filter((c) => c.status === "Next")
          .map((c) => ({
            type: "Feature" as const,
            properties: { id: c.id },
            geometry: {
              type: "LineString" as const,
              coordinates: arc([pilot.lng, pilot.lat], [c.lng, c.lat]),
            },
          }))
      : [],
  };
}

function ensureMapExtras(map: MaplibreMap, lines: FeatureCollection<LineString>) {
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
          "line-color": "#0E6E9E", // lake
          "line-width": 1.75,
          "line-opacity": 0.85,
          "line-dasharray": [1.5, 2.5],
        },
      });
    }
  } catch {
    // The style is mid-swap; the next styledata will add it.
  }
}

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
  // Measured popover height (the source link can wrap to two lines); used to flip it below.
  const [popH, setPopH] = useState(132);
  const popRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const uid = useId();

  const lines = useRef(linesFrom(cities));
  lines.current = linesFrom(cities);

  // Layers + label hiding, re-applied whenever the style reloads. Keep the US fitted on resize.
  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    const onStyle = () => ensureMapExtras(map, lines.current);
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
  const placement = (c: ExpansionCity) => {
    const map = ref.current?.getMap();
    const w = wrap.current?.clientWidth ?? 0;
    if (!map || !w) return { shift: 0, below: false };
    const p = map.project([c.lng, c.lat]);
    let shift = 0;
    if (p.x - POP_W / 2 < 8) shift = 8 - (p.x - POP_W / 2);
    else if (p.x + POP_W / 2 > w - 8) shift = w - 8 - (p.x + POP_W / 2);
    // Above needs: half the 44 px marker + the gap (clearing the label if it's on top) + the
    // popover + 8 px margin.
    const gapAbove = LABEL_ABOVE.has(c.id) ? 34 : 6;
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
        {cities.map((c) => {
          const isOpen = open === c.id;
          const pilot = c.status === "Pilot";
          const labelAbove = LABEL_ABOVE.has(c.id);
          const { shift, below } = isOpen ? placement(c) : { shift: 0, below: false };
          const popId = `${uid}-pop-${c.id}`;
          return (
            <Marker
              key={c.id}
              longitude={c.lng}
              latitude={c.lat}
              anchor="center"
              style={{ zIndex: isOpen ? 20 : pilot ? 4 : 3 }}
            >
              <div
                id={`${uid}-mk-${c.id}`}
                className="relative size-11"
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") show(c.id);
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === "mouse") hideSoon();
                }}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                    setOpen((o) => (o === c.id ? null : o));
                    setPinned(false);
                  }
                }}
              >
                <button
                  id={`${uid}-btn-${c.id}`}
                  type="button"
                  aria-label={`${c.name}, ${c.status}`}
                  aria-expanded={isOpen}
                  aria-controls={popId}
                  onFocus={() => {
                    if (!skipFocusOpen.current) show(c.id);
                  }}
                  onClick={() => {
                    if (isOpen && pinned) {
                      setOpen(null);
                      setPinned(false);
                    } else {
                      clearTimeout(closeTimer.current);
                      setOpen(c.id);
                      setPinned(true);
                    }
                  }}
                  className="group absolute inset-0 flex items-center justify-center rounded-full"
                >
                  {pilot && !reduce && painted ? (
                    <motion.span
                      aria-hidden="true"
                      className="absolute size-4 rounded-full bg-lake"
                      initial={{ scale: 1, opacity: 0.55 }}
                      whileInView={{ scale: 3.2, opacity: 0 }}
                      viewport={{ once: true, amount: 1 }}
                      transition={{ duration: 1.6, ease: "easeOut", delay: 0.3 }}
                    />
                  ) : null}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "relative rounded-full shadow-float ring-[3px] transition-transform group-hover:scale-110",
                      pilot ? "size-4 bg-lake ring-white" : "size-3.5 bg-white ring-ink",
                      isOpen && "scale-110",
                    )}
                  />
                  {/* Visible label; part of the button so it's clickable too. */}
                  <span
                    aria-hidden="true"
                    className={cn(
                      "absolute left-1/2 flex h-7 -translate-x-1/2 items-center gap-1.5 rounded-chip bg-white/95 pr-1 pl-2 whitespace-nowrap shadow-float ring-1 ring-hairline",
                      labelAbove ? "bottom-full -mb-1" : "top-full -mt-1",
                    )}
                  >
                    <span className="text-caption font-semibold text-ink">{c.name}</span>
                    <CityStatusBadge status={c.status} />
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
                        ? labelAbove
                          ? "top-[calc(100%+6px)]"
                          : "top-[calc(100%+34px)]"
                        : labelAbove
                          ? "bottom-[calc(100%+34px)]"
                          : "bottom-[calc(100%+6px)]",
                    )}
                    style={{ width: POP_W, transform: `translateX(calc(-50% + ${shift}px))` }}
                  >
                    <CityDetails city={c} headingId={`${popId}-name`} />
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
