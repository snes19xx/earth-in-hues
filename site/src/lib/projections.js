import { geoEqualEarth } from "d3";
import { geoAirocean } from "d3-geo-polygon";
import { encodeLookup } from "./codec.js";

const OFF = [255, 255, 255, 255];
// how far a pixel centre may land from its own round trip before it counts as off the map
const ROUND_TRIP_PX = 0.7;

export function airoceanProjection(width, height) {
  return geoAirocean().fitSize([width, height], { type: "Sphere" });
}

export function equalEarthPanel(width, height) {
  return geoEqualEarth().fitSize([width, height], { type: "Sphere" });
}

/** A cols x rows grid of identical maps with gaps; each cell is a panel followed by its gap. */
export function buildGridLookup(make, { cols, rows, panelW, panelH, gapX, gapY }) {
  const cellW = panelW + gapX, cellH = panelH + gapY;
  const width = cols * cellW, height = rows * cellH;
  const panel = buildLookup(make(panelW, panelH), panelW, panelH);
  const data = new Uint8Array(width * height * 4).fill(255);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      for (let y = 0; y < panelH; y++) {
        const src = 4 * y * panelW;
        data.set(panel.data.subarray(src, src + 4 * panelW), 4 * ((r * cellH + y) * width + c * cellW));
      }
    }
  }
  return { width, height, data };
}

export function buildLookup(projection, width, height) {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const k = 4 * (y * width + x);
      let code = OFF;
      let p;
      try {
        p = projection.invert([x + 0.5, y + 0.5]);
      } catch {
        p = null;
      }
      if (p && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
        const back = projection(p);
        if (back && Math.abs(back[0] - x - 0.5) < ROUND_TRIP_PX && Math.abs(back[1] - y - 0.5) < ROUND_TRIP_PX) {
          code = encodeLookup(p[0], p[1]);
        }
      }
      data.set(code, k);
    }
  }
  return { width, height, data };
}
