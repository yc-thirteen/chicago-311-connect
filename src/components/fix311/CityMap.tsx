import type { DemoMarker } from "@/lib/demo-content";
import { ReportMap } from "./ReportMap";

/**
 * Thin compatibility wrapper: the console now uses the shared `<ReportMap mode="city">`.
 * Kept so older imports keep working; new code should use ReportMap directly.
 */
export function CityMap({
  className,
  markers,
  selectedBlock,
  onSelectBlock,
  fundedIds,
  afterPlan,
  selectedMarker,
  onSelectMarker,
}: {
  className?: string | undefined;
  markers?: DemoMarker[] | undefined;
  selectedBlock: string | null;
  onSelectBlock: (id: string | null) => void;
  fundedIds: string[];
  afterPlan: boolean;
  selectedMarker?: string | null | undefined;
  onSelectMarker?: ((id: string) => void) | undefined;
}) {
  return (
    <ReportMap
      mode="city"
      className={className}
      // The old API passed a filtered seed list; read live reports instead and keep its filter.
      categories={markers ? [...new Set(markers.map((m) => m.category))] : undefined}
      selectedBlockId={selectedBlock}
      onSelectBlock={onSelectBlock}
      planBlockIds={fundedIds}
      afterPlan={afterPlan}
      selectedReportId={selectedMarker}
      onSelectReport={onSelectMarker}
      flyToId={selectedBlock}
    />
  );
}
