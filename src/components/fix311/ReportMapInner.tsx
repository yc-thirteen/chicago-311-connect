// Browser-only: imported lazily by ReportMap so maplibre never runs during SSR.
import { useCallback, useRef } from "react";
import Map, { AttributionControl, Marker, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl } from "maplibre-gl";
// maplibre-gl v6 finds its worker by a relative URL, which Vite's dep pre-bundling breaks.
// Pointing it at the emitted asset works in dev, the Lovable preview, and production builds.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { BASEMAP_STYLE, DEMO_POINT } from "@/lib/config";
import type { DemoMarker } from "@/lib/demo-content";
import { MapMarker } from "./MapMarker";

setWorkerUrl(workerUrl);

export default function ReportMapInner({
  markers,
  selectedId,
  onSelect,
}: {
  markers: DemoMarker[];
  selectedId?: string | null | undefined;
  onSelect?: ((id: string) => void) | undefined;
}) {
  const ref = useRef<MapRef>(null);
  const select = useCallback(
    (m: DemoMarker) => {
      onSelect?.(m.id);
      const map = ref.current;
      if (!map) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const target = { center: [m.lng, m.lat] as [number, number], zoom: 16 };
      if (reduce) map.jumpTo(target);
      else map.flyTo({ ...target, duration: 1200, curve: 1.4, essential: false });
    },
    [onSelect],
  );

  return (
    <Map
      ref={ref}
      initialViewState={
        markers.length > 1
          ? {
              bounds: [
                [Math.min(...markers.map((m) => m.lng)), Math.min(...markers.map((m) => m.lat))],
                [Math.max(...markers.map((m) => m.lng)), Math.max(...markers.map((m) => m.lat))],
              ],
              fitBoundsOptions: { padding: 64 },
            }
          : { latitude: markers[0]?.lat ?? DEMO_POINT.lat, longitude: markers[0]?.lng ?? DEMO_POINT.lng, zoom: 15.5 }
      }
      mapStyle={BASEMAP_STYLE}
      attributionControl={false}
      style={{ width: "100%", height: "100%" }}
      cooperativeGestures={false}
    >
      <AttributionControl compact position="bottom-left" />
      {markers.map((m) => (
        <Marker key={m.id} longitude={m.lng} latitude={m.lat} anchor="center" style={{ zIndex: m.id === selectedId ? 10 : 1 }}>
          <MapMarker
            category={m.category}
            status={m.status}
            age={m.age}
            hazard={m.hazard ?? false}
            label={`${m.title}, ${m.address}`}
            selected={m.id === selectedId}
            onClick={() => select(m)}
          />
        </Marker>
      ))}
    </Map>
  );
}
