// Browser-only: imported lazily by AreasMap through <ClientOnly>, so maplibre never runs during SSR.
//
// Same setup as the app's other maps (ReportMapInner, ExpansionMapInner): CARTO basemap from config,
// maplibre-gl v6 worker by URL, and the heat layer added through the map API (not <Source>/<Layer>
// JSX), re-added on every `styledata`.
import { useEffect, useMemo, useRef, useState } from "react";
import Map, { AttributionControl, Marker, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl, type GeoJSONSource, type Map as MaplibreMap } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { FeatureCollection, Point } from "geojson";
import { BASEMAP_STYLE, DEMO_POINT } from "@/lib/config";
import type { AreaRow } from "@/lib/city-report";
import { cn } from "@/lib/utils";

setWorkerUrl(workerUrl);

const HEAT_ID = "city-report-heat";
const PADDING = { top: 28, bottom: 28, left: 28, right: 28 };
/**
 * Map render size while printing: the panel's content width on A4/Letter with 12 mm margins
 * (~670–690 px) by the print height in CityReportPage (300 px). The print CSS stretches the box and
 * canvas to 100% of the panel (object-fit: cover), so a few px of difference never leaves a grey band.
 */
const PRINT_MAP = { w: 680, h: 300 };
/** The compact attribution's "i" button at a real 44 px (the map's only control). */
const ATTRIB_CSS = `
@media screen {
.city-report-map .maplibregl-ctrl-attrib.maplibregl-compact { min-height: 40px; padding: 2px 44px 2px 0; margin: 6px; border-radius: 22px; }
.city-report-map .maplibregl-ctrl-attrib.maplibregl-compact-show { padding: 0 48px 0 12px; line-height: 44px; }
.city-report-map .maplibregl-ctrl-attrib.maplibregl-compact .maplibregl-ctrl-attrib-button {
  position: absolute; top: 0; right: 0; width: 44px; height: 44px; border-radius: 22px; background-position: center; background-repeat: no-repeat;
}
.city-report-map .maplibregl-ctrl-attrib-button::after { inset: 0; }
.city-report-map .maplibregl-ctrl-attrib a { padding-block: 0; }
}
`;
const PRINT_CSS = `
@media print {
  .city-report-map { width: 100% !important; height: 100% !important; }
  .city-report-map .maplibregl-map,
  .city-report-map .maplibregl-canvas-container { width: 100% !important; height: 100% !important; }
  .city-report-map canvas.maplibregl-canvas { width: 100% !important; height: 100% !important; object-fit: cover; }
  .city-report-map .maplibregl-ctrl-attrib-button { display: none !important; }
}
`;

function toGeo(areas: AreaRow[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: areas.map((a) => ({
      type: "Feature" as const,
      properties: { repairs: a.repairs },
      geometry: { type: "Point" as const, coordinates: [a.lng, a.lat] },
    })),
  };
}

function ensureHeat(map: MaplibreMap, data: FeatureCollection<Point>, maxRepairs: number) {
  try {
    const src = map.getSource(HEAT_ID) as GeoJSONSource | undefined;
    if (!src) map.addSource(HEAT_ID, { type: "geojson", data });
    else src.setData(data);
    if (!map.getLayer(HEAT_ID)) {
      map.addLayer({
        id: HEAT_ID,
        type: "heatmap",
        source: HEAT_ID,
        paint: {
          "heatmap-weight": ["interpolate", ["linear"], ["get", "repairs"], 0, 0, Math.max(2, maxRepairs), 1],
          "heatmap-intensity": 1.6,
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 12, 26, 14, 48, 16, 80],
          "heatmap-opacity": 0.8,
          // One hue, light to dark (sequential): sky → flag blue → lake → lake deep.
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0,
            "rgba(230,245,252,0)",
            0.12,
            "rgba(230,245,252,0.75)",
            0.35,
            "#41B6E6",
            0.65,
            "#0E6E9E",
            1,
            "#0A587F",
          ],
        },
      });
    } else {
      map.setPaintProperty(HEAT_ID, "heatmap-weight", ["interpolate", ["linear"], ["get", "repairs"], 0, 0, Math.max(2, maxRepairs), 1]);
    }
  } catch {
    // The style is mid-swap; the next styledata adds it.
  }
}

function boundsOf(areas: AreaRow[]): [[number, number], [number, number]] {
  if (!areas.length) return [[DEMO_POINT.lng - 0.01, DEMO_POINT.lat - 0.01], [DEMO_POINT.lng + 0.01, DEMO_POINT.lat + 0.01]];
  const lngs = areas.map((a) => a.lng);
  const lats = areas.map((a) => a.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}

export default function AreasMapInner({ areas, top }: { areas: AreaRow[]; top: AreaRow[] }) {
  const ref = useRef<MapRef>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [painted, setPainted] = useState(false);
  const data = useMemo(() => toGeo(areas), [areas]);
  const maxRepairs = useMemo(() => Math.max(0, ...areas.map((a) => a.repairs)), [areas]);
  const bounds = useMemo(() => boundsOf(areas), [areas]);
  const latest = useRef({ data, maxRepairs });
  latest.current = { data, maxRepairs };

  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    const onStyle = () => ensureHeat(map, latest.current.data, latest.current.maxRepairs);
    onStyle();
    map.on("styledata", onStyle);
    return () => {
      map.off("styledata", onStyle);
    };
  }, [loaded]);

  // New year → new data and bounds.
  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    ensureHeat(map, data, maxRepairs);
    map.fitBounds(bounds, { padding: PADDING, animate: false, maxZoom: 15 });
  }, [data, maxRepairs, bounds, loaded]);

  // Keep the area fitted when the panel resizes (window resize, print layout).
  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    const onResize = () => map.fitBounds(bounds, { padding: PADDING, animate: false, maxZoom: 15 });
    map.on("resize", onResize);
    return () => {
      map.off("resize", onResize);
    };
  }, [bounds, loaded]);

  // "Export as PDF": no script runs while the print layout is active, so on beforeprint (and when
  // the print media query turns on, e.g. emulated print) the map is rendered at the print size
  // (PRINT_MAP), refitted and redrawn synchronously; PRINT_CSS stretches it to the panel. Restored
  // after printing. Any other size change (window resize, layout) refits through the observer.
  useEffect(() => {
    const map = ref.current?.getMap();
    const box = boxRef.current;
    if (!map || !box || !loaded) return;
    let printing = false;
    const refit = () => {
      map.resize();
      map.fitBounds(bounds, { padding: PADDING, animate: false, maxZoom: 15 });
      map.redraw();
    };
    const before = () => {
      if (printing) return;
      printing = true;
      box.style.width = `${PRINT_MAP.w}px`;
      box.style.height = `${PRINT_MAP.h}px`;
      refit();
    };
    const after = () => {
      if (!printing) return;
      printing = false;
      box.style.width = "";
      box.style.height = "";
      refit();
    };
    const mq = window.matchMedia("print");
    const onMq = (e: MediaQueryListEvent) => (e.matches ? before() : after());
    let raf = 0;
    const ro = new ResizeObserver(() => {
      if (printing) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(refit);
    });
    ro.observe(box);
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    mq.addEventListener("change", onMq);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("beforeprint", before);
      window.removeEventListener("afterprint", after);
      mq.removeEventListener("change", onMq);
    };
  }, [bounds, loaded]);

  // Attribution starts collapsed to its 44 px "i" button (maplibre opens a compact attribution
  // expanded until the first drag, and this map never gets dragged). Collapse it whenever maplibre
  // expands it on its own, until the user taps the button.
  useEffect(() => {
    const root = boxRef.current;
    if (!root) return;
    const collapse = () =>
      root.querySelectorAll(".maplibregl-ctrl-attrib.maplibregl-compact-show").forEach((el) => el.classList.remove("maplibregl-compact-show"));
    const mo = new MutationObserver(collapse);
    const onUser = (e: Event) => {
      if ((e.target as Element | null)?.closest?.(".maplibregl-ctrl-attrib-button")) mo.disconnect();
    };
    mo.observe(root, { subtree: true, attributes: true, attributeFilter: ["class"], childList: true });
    root.addEventListener("pointerdown", onUser, true);
    root.addEventListener("keydown", onUser, true);
    collapse();
    return () => {
      mo.disconnect();
      root.removeEventListener("pointerdown", onUser, true);
      root.removeEventListener("keydown", onUser, true);
    };
  }, []);

  return (
    <div ref={boxRef} className="city-report-map relative size-full">
      <style>{ATTRIB_CSS}</style>
      <style media="print">{PRINT_CSS}</style>
      <Map
        ref={ref}
        onLoad={() => setLoaded(true)}
        onIdle={() => setPainted(true)}
        initialViewState={{ bounds, fitBoundsOptions: { padding: PADDING, maxZoom: 15 } }}
        mapStyle={BASEMAP_STYLE}
        attributionControl={false}
        interactive={false}
        // Keeps the WebGL frame so the map shows up in "Export as PDF".
        canvasContextAttributes={{ preserveDrawingBuffer: true }}
        style={{ width: "100%", height: "100%" }}
      >
        <AttributionControl compact position="bottom-right" />
        {top.map((a, i) => (
          <Marker key={a.areaId} longitude={a.lng} latitude={a.lat} anchor="center" style={{ zIndex: 20 - i }}>
            <span
              aria-hidden="true"
              className="flex size-6 items-center justify-center rounded-full bg-white text-[11px] font-bold text-ink shadow-float ring-2 ring-ink"
            >
              {i + 1}
            </span>
          </Marker>
        ))}
      </Map>
      <div
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute inset-0 z-[15] flex items-center justify-center bg-[#E9EEF2] transition-opacity duration-300",
          painted ? "opacity-0" : "opacity-100",
        )}
      >
        {painted ? null : <span className="rounded-chip bg-white/90 px-3 py-1.5 text-caption font-semibold text-steel">Loading map…</span>}
      </div>
    </div>
  );
}
