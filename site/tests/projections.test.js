import { describe, expect, test } from "vitest";
import { decodeLookup } from "../src/lib/codec.js";
import { airoceanProjection, buildLookup, goreProjection } from "../src/lib/projections.js";

const at = (lookup, x, y) => {
  const k = 4 * (y * lookup.width + x);
  return decodeLookup(...lookup.data.slice(k, k + 4));
};

describe("gores", () => {
  const W = 240, H = 120;
  const projection = goreProjection(W, H);
  const lookup = buildLookup(projection, W, H);

  test("gore lookup round trips within a pixel", () => {
    let checked = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const p = at(lookup, x, y);
      if (!p) continue;
      const [px, py] = projection(p);
      expect(Math.abs(px - x - 0.5)).toBeLessThan(1);
      expect(Math.abs(py - y - 0.5)).toBeLessThan(1);
      checked++;
    }
    expect(checked).toBeGreaterThan(W * H * 0.6);
  });

  test("gore i at the equator holds longitudes of month i", () => {
    const y = H / 2;
    for (let x = 0; x < W; x++) {
      const p = at(lookup, x, y);
      if (!p) continue;
      expect(Math.floor((p[0] + 180) / 30)).toBe(Math.floor(x / (W / 12)));
    }
  });
});

describe("airocean", () => {
  const W = 200, H = 94;
  const projection = airoceanProjection(W, H);
  const lookup = buildLookup(projection, W, H);

  test("pixels outside the net are off-map", () => {
    expect(at(lookup, 0, 0)).toBeNull();
    expect(at(lookup, W - 1, H - 1)).toBeNull();
  });

  test("every 5-degree point lands on a mapped pixel", () => {
    for (let lat = -85; lat <= 85; lat += 5) for (let lon = -180; lon < 180; lon += 5) {
      const [x, y] = projection([lon, lat]);
      const px = Math.min(W - 1, Math.max(0, Math.floor(x)));
      const py = Math.min(H - 1, Math.max(0, Math.floor(y)));
      const hit = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
        const qx = px + dx, qy = py + dy;
        return qx >= 0 && qy >= 0 && qx < W && qy < H && at(lookup, qx, qy);
      });
      expect(hit, `${lon},${lat}`).toBe(true);
    }
  });
});
