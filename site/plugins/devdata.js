// Drops the renderer's raw inputs from the build; the site ships pre-rendered frames instead.
import { rmSync } from "node:fs";
import { join } from "node:path";

// only scripts/frames.mjs reads these, through the dev server
export const DEV_ONLY = [
  "data/clouds", "data/aod", "data/surface", "data/elevation.png", "data/aerosol_types.png", "data/tables.json",
  "data/lookups/airocean.png", "data/lookups/months.png", "data/lookups/spilhaus.png", "data/lookups/peirce.png",
  "data/categorymap/clouds.png", "data/categorymap/clouds.json", "data/hexgrid.json",
];

export function dropDevData() {
  let outDir;
  return {
    name: "drop-dev-data",
    apply: "build",
    configResolved(config) { outDir = join(config.root, config.build.outDir); },
    closeBundle() {
      for (const path of DEV_ONLY) rmSync(join(outDir, path), { recursive: true, force: true });
    },
  };
}
