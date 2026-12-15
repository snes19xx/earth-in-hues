import { geoAirocean } from "d3-geo-polygon";
import { geoInterrupt, geoSinusoidalRaw } from "d3-geo-projection";
import { encodeLookup } from "./codec.js";

const OFF = [255, 255, 255, 255];
// how far a pixel centre may land from its own round trip before it counts as off the map
const ROUND_TRIP_PX = 0.7;

// twelve 30-degree gores; gore i spans longitudes -180 + 30i to -150 + 30i
export const GORE_LOBES = [
  Array.from({ length: 12 }, (_, i) => [[-180 + 30 * i, 0], [-165 + 30 * i, 90], [-150 + 30 * i, 0]]),
  Array.from({ length: 12 }, (_, i) => [[-180 + 30 * i, 0], [-165 + 30 * i, -90], [-150 + 30 * i, 0]]),
];

export function goreProjection(width, height) {
  return geoInterrupt(geoSinusoidalRaw, GORE_LOBES).fitSize([width, height], { type: "Sphere" });
}

export function airoceanProjection(width, height) {
  return geoAirocean().fitSize([width, height], { type: "Sphere" });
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
