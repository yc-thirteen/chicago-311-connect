// Browser-only: loaded lazily by CityMap so maplibre never runs during SSR.
import { useEffect, useMemo, useRef, useState } from "react";
import Map, { AttributionControl, Marker, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl, type GeoJSONSource, type Map as MaplibreMap } from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { FeatureCollection, Polygon } from "geojson";
import { BASEMAP_STYLE } from "@/lib/config";
import type { DemoMarker } from "@/lib/demo-content";
import { BLOCKS, totalReports } from "@/lib/ward";
import { MapMarker } from "./MapMarker";

setWorkerUrl(workerUrl);

// Report density is what neighbors are saying, so it uses the marigold ramp (light → deep).
// Funded blocks in the "After plan" view switch to flag blue: the City is acting.
const DENSITY = ["#FCE7C4", "#F7C77E", "#F2A541", "#D9822B"];
const FUNDED = "#41B6E6";

type BlocksData = FeatureCollection<Polygon>;

/**
 * Add the block source + layers if they're missing. Called on every `styledata`, not just once:
 * react-map-gl re-applies the basemap style with style diffing, and when that async style lands
 * maplibre drops any layer the style doesn't define, ours included (intermittently, by timing).
 * Added through the map API rather than <Source>/<Layer> JSX because, in dev, TanStack's devtools
 * plugin stamps a data-tsd-source prop on every JSX element and maplibre rejects it.
 */
function ensureBlockLayers(map: MaplibreMap, data: BlocksData) {
  if (!map.isStyleLoaded()) return;
  if (!map.getSource("blocks")) map.addSource("blocks", { type: "geojson", data });
  if (!map.getLayer("blocks-fill")) {
    map.addLayer({
      id: "blocks-fill",
      type: "fill",
      source: "blocks",
      paint: { "fill-color": ["get", "fill"], "fill-opacity": ["case", ["==", ["get", "hover"], 1], 0.85, 0.7] },
    });
  }
  if (!map.getLayer("blocks-line")) {
    map.addLayer({
      id: "blocks-line",
      type: "line",
      source: "blocks",
      paint: {
        "line-color": ["case", ["==", ["get", "selected"], 1], "#14213D", "#ffffff"],
        "line-width": ["case", ["==", ["get", "selected"], 1], 3, 2],
      },
    });
  }
}

export default function CityMapInner({
  markers,
  selectedBlock,
  onSelectBlock,
  fundedIds,
  afterPlan,
  selectedMarker,
  onSelectMarker,
}: {
  markers: DemoMarker[];
  selectedBlock: string | null;
  onSelectBlock: (id: string | null) => void;
  fundedIds: string[];
  afterPlan: boolean;
  selectedMarker?: string | null | undefined;
  /** When given, markers are clickable (otherwise clicks pass through to the block underneath). */
  onSelectMarker?: ((id: string) => void) | undefined;
}) {
  const ref = useRef<MapRef>(null);
  const [loaded, setLoaded] = useState(false);
  const [hover, setHover] = useState<string | null>(null);
  // Initial view covers every marker and block. 60 px keeps markers and their time badges off the
  // edges; the top gets more so the filter chips don't sit on a marker.
  const [initialView] = useState(() => {
    const lngs = [...markers.map((m) => m.lng), ...BLOCKS.flatMap((b) => [b.bbox[0], b.bbox[2]])];
    const lats = [...markers.map((m) => m.lat), ...BLOCKS.flatMap((b) => [b.bbox[1], b.bbox[3]])];
    return {
      bounds: [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ] as [[number, number], [number, number]],
      fitBoundsOptions: { padding: { top: 80, bottom: 60, left: 60, right: 60 } },
    };
  });

  const data = useMemo<BlocksData>(
    () => ({
      type: "FeatureCollection" as const,
      features: BLOCKS.map((b) => {
        const [w, s, e, n] = b.bbox;
        const t = totalReports(b);
        return {
          type: "Feature" as const,
          properties: {
            id: b.id,
            fill: afterPlan && fundedIds.includes(b.id) ? FUNDED : DENSITY[t > 20 ? 3 : t > 12 ? 2 : t > 6 ? 1 : 0]!,
            selected: b.id === selectedBlock ? 1 : 0,
            hover: b.id === hover ? 1 : 0,
          },
          geometry: { type: "Polygon" as const, coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]] },
        };
      }),
    }),
    [afterPlan, fundedIds, selectedBlock, hover],
  );

  const dataRef = useRef(data);
  dataRef.current = data;

  // Keep the block layers present across style reloads (see ensureBlockLayers).
  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    const onStyle = () => ensureBlockLayers(map, dataRef.current);
    onStyle();
    map.on("styledata", onStyle);
    return () => {
      map.off("styledata", onStyle);
    };
  }, [loaded]);

  // Push new colors / hover / selection into the source.
  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    const src = map.getSource("blocks") as GeoJSONSource | undefined;
    if (src) src.setData(data);
    else ensureBlockLayers(map, data);
  }, [data, loaded]);

  useEffect(() => {
    const b = BLOCKS.find((x) => x.id === selectedBlock);
    const map = ref.current;
    if (!b || !map || !loaded) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [w, s, e, n] = b.bbox;
    map.fitBounds([[w, s], [e, n]], { padding: 140, maxZoom: 16.5, duration: reduce ? 0 : 1200 });
  }, [selectedBlock, loaded]);

  return (
    <Map
      ref={ref}
      onLoad={() => setLoaded(true)}
      initialViewState={initialView}
      mapStyle={BASEMAP_STYLE}
      attributionControl={false}
      style={{ width: "100%", height: "100%" }}
      interactiveLayerIds={["blocks-fill"]}
      cursor={hover ? "pointer" : "grab"}
      onMouseMove={(e) => setHover((e.features?.[0]?.properties?.["id"] as string | undefined) ?? null)}
      onMouseLeave={() => setHover(null)}
      onClick={(e) => onSelectBlock((e.features?.[0]?.properties?.["id"] as string | undefined) ?? null)}
    >
      <AttributionControl compact position="bottom-left" />
      {markers.map((m) => (
        <Marker
          key={m.id}
          longitude={m.lng}
          latitude={m.lat}
          anchor="center"
          style={{ pointerEvents: onSelectMarker ? "auto" : "none", zIndex: m.id === selectedMarker ? 10 : 1 }}
          onClick={(e) => {
            // Don't let the map's click handler also select the block underneath.
            e.originalEvent.stopPropagation();
          }}
        >
          <MapMarker
            category={m.category}
            status={m.status}
            age={m.age}
            hazard={m.hazard ?? false}
            label={`${m.title}, ${m.address}`}
            selected={m.id === selectedMarker}
            onClick={onSelectMarker ? () => onSelectMarker(m.id) : undefined}
          />
        </Marker>
      ))}
    </Map>
  );
}
