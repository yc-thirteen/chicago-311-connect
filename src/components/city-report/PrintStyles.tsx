/**
 * "Export as PDF" = window.print() with these rules (styles.css is shared, so they live here and
 * only exist while the City Report is mounted). Hides the console's ink header, the desktop
 * notice, buttons and toasts; drops the 1024 px console min-width; keeps chart colors; fits A4 and
 * Letter (12 mm margins ≈ 700 px of content).
 */
const CSS = `
@page { size: auto; margin: 12mm; }
@media print {
  html, body { background: #fff !important; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .theme-city { background: #fff !important; min-height: 0 !important; }
  .theme-city > header,
  .theme-city > [role="note"],
  [data-sonner-toaster],
  [data-print-hide],
  .recharts-tooltip-wrapper,
  .recharts-tooltip-cursor { display: none !important; }
  /* The chart SVG has a viewBox: scale it to the page even when no resize ran before printing. */
  .recharts-wrapper { width: 100% !important; height: auto !important; }
  .recharts-surface { width: 100% !important; height: auto !important; }
  .theme-city .overflow-x-auto { overflow: visible !important; }
  .theme-city .min-w-\\[1024px\\] { min-width: 0 !important; }
  .maplibregl-ctrl-attrib { font-size: 9px; }
}
`;

export function PrintStyles() {
  return <style media="print">{CSS}</style>;
}
