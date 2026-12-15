import { expect, test } from "vitest";
import { decodeLookup, decodeUnit, encodeLookup, linearToSrgb, srgbToLinear, unpackElevation } from "../src/lib/codec.js";

test("lookup round trips within 0.006 degrees", () => {
  for (const [lon, lat] of [[-180, -90], [179.99, 89.99], [12.3456, -45.678], [0, 0]]) {
    const [dlon, dlat] = decodeLookup(...encodeLookup(lon, lat));
    expect(Math.abs(dlon - lon)).toBeLessThan(0.006);
    expect(Math.abs(dlat - lat)).toBeLessThan(0.006);
  }
});

test("off-map decodes to null", () => {
  expect(decodeLookup(255, 255, 255, 255)).toBeNull();
});

test("elevation unpacks exactly", () => {
  // python pack_elevation: metres + 11000 as 24-bit, R high
  const pack = (m) => { const v = m + 11000; return [v >> 16, (v >> 8) & 255, v & 255]; };
  for (const m of [-10994, 0, 8848]) expect(unpackElevation(...pack(m))).toBe(m);
});

test("srgb transfer round trips", () => {
  for (const v of [0, 0.002, 0.04, 0.5, 1]) expect(srgbToLinear(linearToSrgb(v))).toBeCloseTo(v, 9);
});

test("unit decoding maps bytes into the range", () => {
  expect(decodeUnit(0, 0.8, 1)).toBe(0.8);
  expect(decodeUnit(255, 0.8, 1)).toBe(1);
});
