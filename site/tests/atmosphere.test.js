import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { cloudAlbedo, pixel, topOfAtmosphere, withAerosol, opticalDepth, cosSolarZenith } from "../src/lib/atmosphere.js";

const fixture = JSON.parse(readFileSync(join(import.meta.dirname, "fixtures", "parity.json"), "utf8"));

test("cloud albedo matches python", () => {
  expect(cloudAlbedo()).toBeCloseTo(fixture.cloud_albedo, 12);
});

test("atmosphere matches python within 1e-6", () => {
  for (const s of fixture.samples) {
    const out = pixel(s);
    for (let i = 0; i < 3; i++) {
      expect(Math.abs(out.atmosphere[i] - s.expected.atmosphere[i])).toBeLessThan(1e-6);
      expect(Math.abs(out.space[i] - s.expected.space[i])).toBeLessThan(1e-6);
    }
  }
});

test("zero aerosol equals rayleigh only", () => {
  const surface = [0.3, 0.3, 0.3];
  const tau = opticalDepth(0);
  const mu = cosSolarZenith(10, 6);
  expect(withAerosol(surface, tau, mu, [0, 0, 0], 0.95, 0.7)).toEqual(topOfAtmosphere(surface, tau, mu));
});
