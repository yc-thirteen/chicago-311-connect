// Browser-only: imported lazily by ReportMap so maplibre never runs during SSR.
//
// ONE shared map for both platforms (SPEC §6). Same markers, icons, status rings, time badges
// and road lines; city mode adds the block density layer, petition flags, urgent flags, the
// After plan coloring and an anchored popover.
//
// Layers are added through the map API, never <Source>/<Layer> JSX: in dev, TanStack's devtools
// plugin stamps a data-tsd-source prop on every JSX element and maplibre rejects it. They are
// re-added on every `styledata` because react-map-gl re-applies the basemap style (style
// diffing) and maplibre then drops any layer the style doesn't define.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import Map, { AttributionControl, Marker, type MapRef } from "react-map-gl/maplibre";
import { setWorkerUrl, type GeoJSONSource, type Map as MaplibreMap } from "maplibre-gl";
// maplibre-gl v6 finds its worker by a relative URL, which Vite's dep pre-bundling breaks.
// Pointing it at the emitted asset works in dev, the Lovable preview, and production builds.
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import type { FeatureCollection, LineString, Polygon } from "geojson";
import { Flag } from "lucide-react";
import { BASEMAP_STYLE, DEMO_POINT } from "@/lib/config";
import type { Category, DemoMarker } from "@/lib/demo-content";
import { useLastInsertedId, useReports } from "@/lib/reports-store";
import { BLOCKS, totalReports } from "@/lib/blocks";
import { MapMarker } from "./MapMarker";
import { MapLegend } from "./MapLegend";

setWorkerUrl(workerUrl);

export type MapMode = "resident" | "city";
type Pad = { top?: number; bottom?: number; left?: number; right?: number };

export type ReportMapProps = {
  mode?: MapMode | undefined;
  /** Override the data (styleguide, landing preview). Default: every report from useReports(). */
  markers?: DemoMarker[] | undefined;
  /** Show only these categories. */
  categories?: Category[] | undefined;
  interactive?: boolean | undefined;
  /** Extra space for UI drawn over the map (chips, cards, sheets), in px. Added to the 60 px fit padding. */
  padding?: Pad | undefined;
  /**
   * The corner legend: "collapsed" (default, one "i" button), "open", or false to hide it
   * (the landing preview, or the resident home, which docks the legend in its location chip).
   * `true` is kept as an alias for "collapsed".
   */
  legend?: "collapsed" | "open" | boolean | undefined;
  /** Fires when the USER pans or zooms (not on programmatic flyTo / fitBounds). */
  onMoveStart?: (() => void) | undefined;
  /** Lift the map attribution above bottom UI docked over the map (sheets, buttons), in px. */
  chromeBottom?: number | undefined;
  // Resident mode
  /**
   * Height of the map covered at the bottom by the selected report's sheet, in px. The selected
   * marker is kept in view above it (the map pans when the sheet grows over the marker).
   */
  focusBottom?: number | undefined;
  selectedId?: string | null | undefined;
  onSelect?: ((id: string) => void) | undefined;
  // City mode (SPEC §6.3)
  selectedReportId?: string | null | undefined;
  onSelectReport?: ((id: string) => void) | undefined;
  selectedBlockId?: string | null | undefined;
  onSelectBlock?: ((id: string | null) => void) | undefined;
  showDensity?: boolean | undefined;
  afterPlan?: boolean | undefined;
  planBlockIds?: string[] | undefined;
  urgentIds?: string[] | undefined;
  petitionBlockIds?: string[] | undefined;
  /** Report or block id: flyTo the report / fitBounds the block whenever this changes. */
  flyToId?: string | null | undefined;
  /** Anchored on the map; follows pans and zooms. */
  popover?: { lng: number; lat: number; content: ReactNode } | null | undefined;
};

// Report density is what neighbors are saying, so it uses the marigold ramp (light → deep).
// Blocks in the plan, in the "After plan" view, switch to flag blue: the City is acting. Selected
// projects always carry a lake-blue outline.
const DENSITY = ["#FCE7C4", "#F7C77E", "#F2A541", "#D9822B"];
const PLAN = "#41B6E6";
/** Outline of a block whose project is selected in the AI Priority Queue (every view). */
const PLAN_OUTLINE = "#0E6E9E";
const FIT_PAD = 60;

/**
 * Resident camera padding around a selected marker: clear of the chip / Filter row at the top and
 * of the sheet at the bottom (`covered` px; unknown = ~42% of the map, the compact sheet's cap).
 * On short maps the top padding gives way first so the marker always has a visible strip.
 */
function residentPad(mapH: number, covered: number) {
  const bottom = covered > 0 ? covered + 16 : Math.min(380, Math.round(mapH * 0.42));
  const top = Math.max(0, Math.min(110, mapH - bottom - 90));
  return { top, bottom: Math.max(0, Math.min(bottom, mapH - top - 40)), left: 40, right: 40 };
}

type LineKind = "damaged" | "work" | "ice";
function lineKind(m: DemoMarker): LineKind | null {
  if (!m.segment) return null;
  if (m.kind === "road_work" || m.status === "crew_assigned") return "work";
  if (m.hazard || m.category === "ice" || m.category === "snow") return "ice";
  if (m.status === "verified_fixed" || m.status === "city_complete") return null;
  return "damaged";
}

function ensureLayers(
  map: MaplibreMap,
  segments: FeatureCollection<LineString>,
  blocks: FeatureCollection<Polygon> | null,
) {
  if (!map.isStyleLoaded()) return;
  // Blocks first so road lines draw on top of them.
  if (blocks) {
    if (!map.getSource("blocks")) map.addSource("blocks", { type: "geojson", data: blocks });
    if (!map.getLayer("blocks-fill")) {
      map.addLayer({
        id: "blocks-fill",
        type: "fill",
        source: "blocks",
        paint: { "fill-color": ["get", "fill"], "fill-opacity": ["get", "opacity"] },
      });
    }
    if (!map.getLayer("blocks-line")) {
      map.addLayer({
        id: "blocks-line",
        type: "line",
        source: "blocks",
        paint: {
          // Open block = ink; projects in the repair schedule = lake blue outline; hover = ink.
          "line-color": [
            "case",
            ["==", ["get", "selected"], 1],
            "#14213D",
            ["==", ["get", "planned"], 1],
            PLAN_OUTLINE,
            ["==", ["get", "hover"], 1],
            "#14213D",
            "#ffffff",
          ],
          "line-width": [
            "case",
            ["==", ["get", "selected"], 1],
            3.5,
            ["==", ["get", "planned"], 1],
            3,
            ["==", ["get", "hover"], 1],
            2,
            ["get", "outline"],
          ],
          "line-opacity": [
            "case",
            ["==", ["get", "selected"], 1],
            1,
            ["==", ["get", "planned"], 1],
            1,
            ["==", ["get", "hover"], 1],
            0.6,
            0.9,
          ],
        },
      });
    }
  }
  if (!map.getSource("segments")) map.addSource("segments", { type: "geojson", data: segments });
  if (!map.getLayer("seg-casing")) {
    map.addLayer({
      id: "seg-casing",
      type: "line",
      source: "segments",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#ffffff", "line-width": 10, "line-opacity": 0.9 },
    });
  }
  const solid = (id: string, kind: LineKind, color: string) => {
    if (map.getLayer(id)) return;
    map.addLayer({
      id,
      type: "line",
      source: "segments",
      filter: ["==", ["get", "kind"], kind],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": color,
        "line-width": 6,
        ...(kind === "ice" ? { "line-dasharray": [1.2, 1] } : {}),
      },
    });
  };
  solid("seg-damaged", "damaged", "#E4002B");
  solid("seg-work", "work", "#14213D");
  solid("seg-ice", "ice", "#41B6E6");
}

function setData(map: MaplibreMap, id: string, data: FeatureCollection) {
  const src = map.getSource(id) as GeoJSONSource | undefined;
  if (src) src.setData(data);
}

const POP_GAP = 28; // clears the 44 px marker / block anchor
const EDGE = 8;

/**
 * Place the popover by its MEASURED size: above the anchor if it fits, else below; if neither
 * fits (tall popover, anchor mid-map after a fly), BESIDE the anchor on whichever side has room,
 * so it never covers the anchor or the marker on it. Always clamped inside the map.
 */
function placePopover(
  at: { x: number; y: number },
  size: { w: number; h: number },
  wrap: HTMLElement | null,
): React.CSSProperties {
  const W = wrap?.clientWidth ?? 9999;
  const H = wrap?.clientHeight ?? 9999;
  const clampTop = (t: number) => Math.min(Math.max(t, EDGE), Math.max(EDGE, H - size.h - EDGE));
  const roomAbove = at.y - POP_GAP - EDGE;
  const roomBelow = H - at.y - POP_GAP - EDGE;
  if (size.h <= roomAbove || size.h <= roomBelow) {
    const half = size.w / 2;
    const left = Math.min(Math.max(at.x, half + EDGE), W - half - EDGE);
    const top = size.h <= roomAbove ? at.y - POP_GAP - size.h : at.y + POP_GAP;
    return { left, top: clampTop(top), transform: "translateX(-50%)" };
  }
  const roomRight = W - at.x - POP_GAP - EDGE;
  const roomLeft = at.x - POP_GAP - EDGE;
  const top = clampTop(at.y - size.h / 2);
  if (size.w <= roomRight || roomRight >= roomLeft) {
    return { left: Math.min(at.x + POP_GAP, Math.max(EDGE, W - size.w - EDGE)), top };
  }
  return { left: Math.max(EDGE, at.x - POP_GAP - size.w), top };
}

/** Minimum screen distance between marker centers: 44 px disc + badge clearance. */
const MARKER_MIN_GAP = 50;

export default function ReportMapInner(props: ReportMapProps) {
  const {
    mode = "resident",
    categories,
    interactive = true,
    padding,
    legend = "collapsed",
    onMoveStart,
    chromeBottom = 0,
    focusBottom = 0,
    selectedId,
    onSelect,
    selectedReportId,
    onSelectReport,
    selectedBlockId,
    onSelectBlock,
    showDensity = true,
    afterPlan = false,
    planBlockIds,
    urgentIds,
    petitionBlockIds,
    flyToId,
    popover,
  } = props;
  const city = mode === "city";
  const all = useReports();
  const source: DemoMarker[] = props.markers ?? all;
  const markers = useMemo(
    () => (categories ? source.filter((m) => categories.includes(m.category)) : source),
    [source, categories],
  );
  const selected = city ? (selectedReportId ?? null) : (selectedId ?? null);

  const ref = useRef<MapRef>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  // Hold a quiet tint over the map until the first `idle` (tiles drawn), so markers never float
  // on an empty basemap. A timeout clears it if tiles are slow or fail.
  const [painted, setPainted] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setPainted(true), 6000);
    return () => clearTimeout(t);
  }, []);
  const [hover, setHover] = useState<string | null>(null);

  // Attribution starts collapsed to its "i" button in both modes (maplibre opens a compact
  // attribution expanded until the first drag, a big white box over the console map). Collapse it
  // whenever maplibre expands it on its own, until the user taps the button themselves.
  useEffect(() => {
    const root = wrap.current;
    if (!root) return;
    let userToggled = false;
    const collapse = () => {
      if (userToggled) return;
      root.querySelectorAll(".maplibregl-ctrl-attrib.maplibregl-compact-show").forEach((el) => el.classList.remove("maplibregl-compact-show"));
    };
    const onUser = (e: Event) => {
      if ((e.target as Element | null)?.closest?.(".maplibregl-ctrl-attrib-button")) {
        userToggled = true;
        mo.disconnect();
      }
    };
    const mo = new MutationObserver(collapse);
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

  // One-shot drop-in for a report that just arrived from the other platform.
  const last = useLastInsertedId();
  const [arriving, setArriving] = useState<string | null>(null);
  useEffect(() => {
    if (!last) return;
    setArriving(last);
    const t = setTimeout(() => setArriving(null), 1400);
    return () => clearTimeout(t);
  }, [last]);

  const segments = useMemo<FeatureCollection<LineString>>(
    () => ({
      type: "FeatureCollection",
      features: markers.flatMap((m) => {
        const kind = lineKind(m);
        return kind && m.segment
          ? [
              {
                type: "Feature" as const,
                properties: { id: m.id, kind },
                geometry: { type: "LineString" as const, coordinates: m.segment },
              },
            ]
          : [];
      }),
    }),
    [markers],
  );

  const blocks = useMemo<FeatureCollection<Polygon> | null>(() => {
    if (!city) return null;
    return {
      type: "FeatureCollection",
      features: BLOCKS.map((b) => {
        const [w, s, e, n] = b.bbox;
        const t = totalReports(b);
        const planned = !!planBlockIds?.includes(b.id);
        const inPlan = afterPlan && planned;
        return {
          type: "Feature" as const,
          properties: {
            id: b.id,
            planned: planned ? 1 : 0,
            fill: inPlan ? PLAN : DENSITY[t > 20 ? 3 : t > 12 ? 2 : t > 6 ? 1 : 0]!,
            // Invisible but still clickable when the density layer is off.
            opacity: inPlan ? 0.6 : showDensity ? (b.id === hover ? 0.85 : 0.7) : 0.001,
            outline: showDensity || inPlan ? 2 : 0,
            selected: b.id === selectedBlockId ? 1 : 0,
            hover: b.id === hover ? 1 : 0,
          },
          geometry: {
            type: "Polygon" as const,
            coordinates: [
              [
                [w, s],
                [e, s],
                [e, n],
                [w, n],
                [w, s],
              ],
            ],
          },
        };
      }),
    };
  }, [city, afterPlan, planBlockIds, showDensity, selectedBlockId, hover]);

  const live = useRef({ segments, blocks });
  live.current = { segments, blocks };

  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    const onStyle = () => ensureLayers(map, live.current.segments, live.current.blocks);
    onStyle();
    map.on("styledata", onStyle);
    return () => {
      map.off("styledata", onStyle);
    };
  }, [loaded]);

  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    ensureLayers(map, segments, blocks);
    setData(map, "segments", segments);
    if (blocks) setData(map, "blocks", blocks);
  }, [segments, blocks, loaded]);

  // Initial view: every marker (and block, in city mode) with ~60 px padding plus overlay space.
  const initialView = useMemo(() => {
    const pts: [number, number][] = source.map((m) => [m.lng, m.lat]);
    if (city) for (const b of BLOCKS) pts.push([b.bbox[0], b.bbox[1]], [b.bbox[2], b.bbox[3]]);
    if (pts.length < 2)
      return {
        latitude: pts[0]?.[1] ?? DEMO_POINT.lat,
        longitude: pts[0]?.[0] ?? DEMO_POINT.lng,
        zoom: 15.5,
      };
    const lngs = pts.map((p) => p[0]);
    const lats = pts.map((p) => p[1]);
    return {
      bounds: [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ] as [[number, number], [number, number]],
      fitBoundsOptions: {
        padding: {
          top: FIT_PAD + (padding?.top ?? 0),
          bottom: FIT_PAD + (padding?.bottom ?? 0),
          left: FIT_PAD + (padding?.left ?? 0),
          right: FIT_PAD + (padding?.right ?? 0),
        },
      },
    };
    // Only the first render's view matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const focus = (target: string | null | undefined) => {
    const map = ref.current;
    if (!map || !loaded || !target) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const block = city ? BLOCKS.find((b) => b.id === target) : undefined;
    // Resident: leave room for the marker sheet (its measured height, else ≤ ~40% of the map) and
    // the top controls, scaled to the map's height so short screens keep a visible strip.
    const mapH = map.getContainer().clientHeight || 700;
    const pad = city ? { top: 90, bottom: 90, left: 90, right: 90 } : residentPad(mapH, focusBottom);
    if (block) {
      const [w, s, e, n] = block.bbox;
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        { padding: pad, maxZoom: 16.5, duration: reduce ? 0 : 1200 },
      );
      return;
    }
    const m = markers.find((x) => x.id === target) ?? source.find((x) => x.id === target);
    if (!m) return;
    const opts = {
      center: [m.lng, m.lat] as [number, number],
      // Resident: a gentler zoom keeps neighboring markers clear of the floating controls.
      zoom: Math.max(map.getZoom(), city ? 16 : 15.25),
      padding: pad,
    };
    if (reduce) map.jumpTo(opts);
    else map.flyTo({ ...opts, duration: 1200, curve: 1.4, essential: false });
  };

  // Resident: fly whenever the selection changes (tap or URL). City: only on flyToId.
  useEffect(() => {
    if (!city) focus(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId, loaded]);
  useEffect(() => {
    if (city) focus(flyToId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flyToId, loaded]);

  // Resident: the sheet grew ("More" / drag up) or shrank. If the selected marker is now under it
  // (or under the top controls), pan it back into the visible strip. While the camera is moving
  // (the selection's fly, or a previous pan) check again when it settles.
  const keep = useRef({ selectedId, focusBottom, source });
  keep.current = { selectedId, focusBottom, source };
  useEffect(() => {
    if (city || !loaded || !selectedId) return;
    const map = ref.current?.getMap();
    if (!map) return;
    let cancelled = false;
    const check = () => {
      if (cancelled) return;
      const { selectedId: id, focusBottom: covered, source: list } = keep.current;
      const m = id ? list.find((x) => x.id === id) : undefined;
      if (!m) return;
      if (map.isMoving()) {
        map.once("moveend", check);
        return;
      }
      const mapH = map.getContainer().clientHeight;
      const y = map.project([m.lng, m.lat]).y;
      const MARKER_HALF = 28;
      if (y - MARKER_HALF >= 56 && y + MARKER_HALF <= mapH - covered - 8) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      map.easeTo({ center: [m.lng, m.lat], padding: residentPad(mapH, covered), duration: reduce ? 0 : 450, essential: false });
    };
    check();
    return () => {
      cancelled = true;
      map.off("moveend", check);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusBottom, loaded, selectedId]);

  // Popover: project its anchor on every camera change.
  const [popPos, setPopPos] = useState<{ x: number; y: number } | null>(null);
  const popRef = useRef<HTMLDivElement>(null);
  const [popSize, setPopSize] = useState<{ w: number; h: number }>({ w: 300, h: 0 });
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!el) return;
    const measure = () => setPopSize({ w: el.offsetWidth, h: el.offsetHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [popover, popPos !== null]);
  // If the popover fits neither above nor beside its anchor (narrow / short map), pan the map
  // down ONCE so it fits above, instead of dropping it onto the block and its marker.
  const pannedFor = useRef<string | null>(null);
  useEffect(() => {
    const map = ref.current?.getMap();
    const el = wrap.current;
    if (!map || !popover || !popPos || !el || !popSize.h) return;
    const key = `${popover.lng},${popover.lat}`;
    if (pannedFor.current === key) return;
    const W = el.clientWidth;
    const fitsAbove = popSize.h <= popPos.y - POP_GAP - EDGE;
    const fitsBeside =
      popSize.w <= W - popPos.x - POP_GAP - EDGE || popSize.w <= popPos.x - POP_GAP - EDGE;
    pannedFor.current = key;
    if (fitsAbove || fitsBeside) return;
    const need = popSize.h + POP_GAP + EDGE - popPos.y;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.panBy([0, -need], { duration: reduce ? 0 : 400 });
  }, [popover, popPos, popSize]);
  useEffect(() => {
    if (!popover) pannedFor.current = null;
  }, [popover]);

  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded || !popover) {
      setPopPos(null);
      return;
    }
    const place = () => {
      const p = map.project([popover.lng, popover.lat]);
      setPopPos({ x: p.x, y: p.y });
    };
    place();
    map.on("move", place);
    map.on("resize", place);
    return () => {
      map.off("move", place);
      map.off("resize", place);
    };
  }, [popover, loaded]);

  // Marker collisions: when markers overlap on screen (low zoom), nudge the lower-priority ones
  // onto free spots around their true point so rings and badges never stack. The selected,
  // urgent and hero (m1) markers stay exactly on their addresses. Recomputed when the camera
  // stops; offsets apply instantly (no animation), so reduced motion needs nothing extra.
  const [offsets, setOffsets] = useState<Record<string, [number, number]>>({});
  useEffect(() => {
    const map = ref.current?.getMap();
    if (!map || !loaded) return;
    const isUrgent = new Set(urgentIds ?? []);
    const rank = (m: DemoMarker) =>
      m.id === selected ? 0 : isUrgent.has(m.id) ? 1 : m.id === "m1" ? 2 : 3;
    const layout = () => {
      const placed: { x: number; y: number }[] = [];
      const next: Record<string, [number, number]> = {};
      const hits = (x: number, y: number) =>
        placed.some((q) => Math.hypot(q.x - x, q.y - y) < MARKER_MIN_GAP);
      for (const m of [...markers].sort((a, b) => rank(a) - rank(b))) {
        const p = map.project([m.lng, m.lat]);
        let x = p.x;
        let y = p.y;
        if (hits(x, y)) {
          search: for (let ring = 1; ring <= 3; ring++) {
            for (let k = 0; k < 8; k++) {
              const a = (Math.PI / 4) * k - Math.PI / 2 + (ring % 2 === 0 ? Math.PI / 8 : 0);
              const cx = p.x + Math.cos(a) * MARKER_MIN_GAP * ring;
              const cy = p.y + Math.sin(a) * MARKER_MIN_GAP * ring;
              if (!hits(cx, cy)) {
                x = cx;
                y = cy;
                break search;
              }
            }
          }
        }
        placed.push({ x, y });
        const dx = Math.round(x - p.x);
        const dy = Math.round(y - p.y);
        if (dx || dy) next[m.id] = [dx, dy];
      }
      setOffsets((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    layout();
    map.on("moveend", layout);
    map.on("resize", layout);
    return () => {
      map.off("moveend", layout);
      map.off("resize", layout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [markers, loaded, selected, (urgentIds ?? []).join(",")]);

  const urgent = new Set(urgentIds ?? []);
  const flags = city ? BLOCKS.filter((b) => petitionBlockIds?.includes(b.id)) : [];
  const pickReport = (id: string) => (city ? onSelectReport?.(id) : onSelect?.(id));
  const clickable = interactive && (city ? !!onSelectReport : !!onSelect);
  const blockId = (e: {
    features?: { properties?: Record<string, unknown> | null }[] | undefined;
  }) => (e.features?.[0]?.properties?.["id"] as string | undefined) ?? null;

  return (
    <div
      ref={wrap}
      className={cn(
        "relative size-full [&_.maplibregl-ctrl-bottom-left]:bottom-(--fix311-chrome-bottom) [&_.maplibregl-ctrl-bottom-left]:transition-[bottom] [&_.maplibregl-ctrl-bottom-left]:duration-300",
        // Collapsed attribution: one clean white "i" (28 px, 48 px hit area from styles.css),
        // not maplibre's white pill around it.
        "[&_.maplibregl-compact:not(.maplibregl-compact-show)]:min-h-0! [&_.maplibregl-compact:not(.maplibregl-compact-show)]:bg-transparent! [&_.maplibregl-compact:not(.maplibregl-compact-show)]:p-0!",
        "[&_.maplibregl-ctrl-attrib-button]:size-7! [&_.maplibregl-ctrl-attrib-button]:rounded-full! [&_.maplibregl-ctrl-attrib-button]:bg-white! [&_.maplibregl-ctrl-attrib-button]:bg-center! [&_.maplibregl-ctrl-attrib-button]:bg-no-repeat! [&_.maplibregl-ctrl-attrib-button]:shadow-float",
        // Open: the "i" on the left of one 44 px line of credits.
        "[&_.maplibregl-compact-show]:whitespace-nowrap! [&_.maplibregl-compact-show]:py-0! [&_.maplibregl-compact-show]:pr-3! [&_.maplibregl-compact-show]:pl-11! [&_.maplibregl-compact-show]:rounded-full!",
        "[&_.maplibregl-compact-show_.maplibregl-ctrl-attrib-button]:absolute! [&_.maplibregl-compact-show_.maplibregl-ctrl-attrib-button]:top-2! [&_.maplibregl-compact-show_.maplibregl-ctrl-attrib-button]:left-2! [&_.maplibregl-compact-show_.maplibregl-ctrl-attrib-button]:shadow-none!",
        // Resident: the attribution sits top-right under the Filter button (or the corner legend),
        // clear of the Report button and the sheets docked at the bottom.
        !city && "[&_.maplibregl-ctrl-top-right]:top-[56px]! [&_.maplibregl-ctrl-top-right]:right-3!",
      )}
      style={{ ["--fix311-chrome-bottom" as string]: `${chromeBottom}px` }}
    >
      <Map
        ref={ref}
        onLoad={() => setLoaded(true)}
        onIdle={() => setPainted(true)}
        initialViewState={initialView}
        mapStyle={BASEMAP_STYLE}
        attributionControl={false}
        interactive={interactive}
        style={{ width: "100%", height: "100%" }}
        onMoveStart={(e) => {
          // Only user gestures carry an originalEvent; flyTo / fitBounds don't.
          if (e.originalEvent) onMoveStart?.();
        }}
        {...(city && interactive
          ? {
              interactiveLayerIds: ["blocks-fill"],
              cursor: hover ? "pointer" : "grab",
              onMouseMove: (
                e: Parameters<NonNullable<React.ComponentProps<typeof Map>["onMouseMove"]>>[0],
              ) => {
                const id = blockId(e);
                if (id !== hover) setHover(id);
              },
              onMouseLeave: () => setHover(null),
              onClick: (
                e: Parameters<NonNullable<React.ComponentProps<typeof Map>["onClick"]>>[0],
              ) => onSelectBlock?.(blockId(e)),
            }
          : {})}
      >
        {/* City: bottom-right, so it isn't mistaken for the legend's "i" at bottom-left. Resident:
            top-right under Filter, away from the bottom dock. Both start collapsed (see above). */}
        <AttributionControl compact position={city ? "bottom-right" : "top-right"} />
        {flags.map((b) => (
          <Marker
            key={`flag-${b.id}`}
            longitude={(b.bbox[0] + b.bbox[2]) / 2}
            latitude={b.bbox[3]}
            anchor="bottom"
            style={{ pointerEvents: "none", zIndex: 2 }}
          >
            <span className="flex flex-col items-center" role="img" aria-label="Petition on this block">
              <span className="inline-flex size-6 items-center justify-center rounded-full bg-flag-red text-white shadow-float ring-2 ring-white">
                <Flag className="size-3.5" strokeWidth={2.75} aria-hidden="true" />
              </span>
              <span className="h-2 w-0.5 bg-flag-red" aria-hidden="true" />
            </span>
          </Marker>
        ))}
        {markers.map((m) => (
          <Marker
            key={m.id}
            longitude={m.lng}
            latitude={m.lat}
            anchor="center"
            offset={offsets[m.id] ?? [0, 0]}
            style={{
              pointerEvents: clickable ? "auto" : "none",
              zIndex: m.id === selected ? 10 : urgent.has(m.id) ? 5 : 3,
            }}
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
              updatesFor={city ? undefined : m.id}
              selected={m.id === selected}
              urgent={city && urgent.has(m.id)}
              arriving={arriving === m.id}
              onClick={clickable ? () => pickReport(m.id) : undefined}
            />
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
        {painted ? null : (
          <span className="rounded-chip bg-white/90 px-3 py-1.5 text-caption font-semibold text-steel">
            Loading map…
          </span>
        )}
      </div>

      {popover && popPos ? (
        <div
          ref={popRef}
          className="pointer-events-auto absolute z-30 w-[300px]"
          style={placePopover(popPos, popSize, wrap.current)}
        >
          <div className="rounded-card bg-card shadow-float ring-1 ring-hairline">
            {popover.content}
          </div>
        </div>
      ) : null}

      {legend ? (
        <MapLegend
          defaultOpen={legend === "open"}
          opens={city ? "up" : "down"}
          align={city ? "start" : "end"}
          className={city ? "absolute bottom-9 left-3 z-20" : "absolute top-3 right-3 z-20"}
        />
      ) : null}
    </div>
  );
}
