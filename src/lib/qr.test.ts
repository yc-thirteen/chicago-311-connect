/**
 * The "Open on your phone" QR (public/qr-resident.svg, shown on the desktop resident page) must
 * open RESIDENT_APP_URL: never localhost, never the Lovable editor preview.
 *
 * Regenerate after changing PUBLIC_APP_URL in src/lib/config.ts (pip install segno; error level M,
 * ink #14213D on white, quiet zone 2, viewBox only so it scales to 112 px, crispEdges):
 *   python3 -c "import segno;p='public/qr-resident.svg';segno.make('https://chi-ward-connect.lovable.app/resident',error='m').save(p,kind='svg',scale=1,border=2,dark='#14213D',light='#FFFFFF',xmldecl=False,svgns=True,nl=False,omitsize=True);s=open(p).read().replace(' class=\"segno\"',' shape-rendering=\"crispEdges\" class=\"segno\"');open(p,'w').write(s)"
 *
 * The test rasterizes the SVG itself (segno's stroked-path output, plus plain <rect>s) into a
 * pixel matrix in pure JS (no canvas) and decodes it with jsqr.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import { RESIDENT_APP_URL } from "./config";

type Grid = { size: number; dark: boolean[][] };

/** Parse a segno-style SVG into a module grid (true = dark). */
function svgToGrid(svg: string): Grid {
  const vb = /viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/.exec(svg);
  if (!vb) throw new Error("no viewBox");
  const size = Math.round(Number(vb[1]));
  const dark = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const set = (x: number, y: number) => {
    const r = dark[Math.floor(y)];
    if (r && x >= 0 && x < size) r[Math.floor(x)] = true;
  };

  // Stroked paths (segno): "M2 2.5h7m2 0h1…", each h-run is a row of modules centred on y + 0.5.
  for (const m of svg.matchAll(/<path\b([^>]*)>/g)) {
    const attrs = m[1]!;
    if (!/\bstroke="/.test(attrs)) continue; // the background fill path
    const d = /\bd="([^"]+)"/.exec(attrs)?.[1] ?? "";
    let x = 0;
    let y = 0;
    for (const [, cmd, args] of d.matchAll(/([MmHhVvLlZz])([^MmHhVvLlZz]*)/g)) {
      const n = (args ?? "").trim().split(/[\s,]+/).filter(Boolean).map(Number);
      switch (cmd) {
        case "M": [x, y] = [n[0]!, n[1]!]; break;
        case "m": [x, y] = [x + n[0]!, y + n[1]!]; break;
        case "h":
        case "H": {
          const to = cmd === "h" ? x + n[0]! : n[0]!;
          for (let c = Math.min(x, to); c < Math.max(x, to); c++) set(c, y);
          x = to;
          break;
        }
        case "v": y += n[0]!; break;
        case "V": y = n[0]!; break;
        default: break;
      }
    }
  }
  // Filled rects (other generators), skipping the full-size background.
  for (const m of svg.matchAll(/<rect\b([^>]*)>/g)) {
    const a = m[1]!;
    const num = (k: string) => Number(new RegExp(`\\b${k}="([\\d.]+)"`).exec(a)?.[1] ?? 0);
    const fill = /\bfill="([^"]+)"/.exec(a)?.[1]?.toLowerCase() ?? "#000";
    if (["#fff", "#ffffff", "white", "none"].includes(fill)) continue;
    const [rx, ry, w, h] = [num("x"), num("y"), num("width"), num("height")];
    if (w >= size && h >= size) continue;
    for (let yy = ry; yy < ry + h; yy++) for (let xx = rx; xx < rx + w; xx++) set(xx, yy);
  }
  return { size, dark };
}

/** Grid → RGBA pixels, `scale` px per module, plus an extra white margin for the decoder. */
function rasterize(g: Grid, scale = 8, margin = 4) {
  const side = (g.size + margin * 2) * scale;
  const px = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let r = 0; r < g.size; r++)
    for (let c = 0; c < g.size; c++) {
      if (!g.dark[r]![c]) continue;
      for (let yy = 0; yy < scale; yy++)
        for (let xx = 0; xx < scale; xx++) {
          const i = (((r + margin) * scale + yy) * side + (c + margin) * scale + xx) * 4;
          px[i] = 0x14; px[i + 1] = 0x21; px[i + 2] = 0x3d;
        }
    }
  return { px, side };
}

const svg = readFileSync(path.resolve(__dirname, "../../public/qr-resident.svg"), "utf8");

describe("public/qr-resident.svg", () => {
  it("decodes to RESIDENT_APP_URL", () => {
    const { px, side } = rasterize(svgToGrid(svg));
    const code = jsQR(px, side, side);
    expect(code?.data).toBe(RESIDENT_APP_URL);
    expect(code?.data).toBe("https://chi-ward-connect.lovable.app/resident");
  });

  it("points at the published site, never localhost or the editor preview", () => {
    expect(RESIDENT_APP_URL).toMatch(/^https:\/\/[^/]+\/resident$/);
    expect(RESIDENT_APP_URL).not.toMatch(/localhost|127\.0\.0\.1|lovableproject\.com|preview|id-preview/);
  });

  it("is ink on white with a quiet zone of at least 2 modules", () => {
    expect(svg.toLowerCase()).toContain("#14213d");
    const g = svgToGrid(svg);
    for (let i = 0; i < 2; i++) {
      expect(g.dark[i]!.some(Boolean)).toBe(false);
      expect(g.dark[g.size - 1 - i]!.some(Boolean)).toBe(false);
      expect(g.dark.some((row) => row[i] || row[g.size - 1 - i])).toBe(false);
    }
  });
});
