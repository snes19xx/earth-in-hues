// Writes lookup textures for the d3 projections next to the PROJ ones from lookups.py.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { geoPath } from "d3";
import { PNG } from "pngjs";
import { airoceanProjection, buildGridLookup, buildLookup, equalEarthPanel } from "../src/lib/projections.js";

const folder = join(import.meta.dirname, "..", "public", "data", "lookups");
const WIDTH = { airocean: 2000 };
const MAKERS = { airocean: airoceanProjection };

// height from the projection's own aspect, so fitSize leaves no empty margin
function naturalHeight(make, width) {
  const [[x0, y0], [x1, y1]] = geoPath(make(1000, 1000)).bounds({ type: "Sphere" });
  return Math.round((width * (y1 - y0)) / (x1 - x0));
}

const metaPath = join(folder, "lookups.json");
const meta = JSON.parse(readFileSync(metaPath, "utf8"));

for (const [name, make] of Object.entries(MAKERS)) {
  const width = WIDTH[name];
  const height = naturalHeight(make, width);
  const started = Date.now();
  const lookup = buildLookup(make(width, height), width, height);
  const png = new PNG({ width, height });
  png.data = Buffer.from(lookup.data);
  writeFileSync(join(folder, `${name}.png`), PNG.sync.write(png));
  meta[name] = { size: [width, height], kind: "d3" };
  console.log(`${name}: ${width}x${height} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
}

// twelve Equal Earth panels, four across, one per month
const panelW = 580;
const grid = { cols: 4, rows: 3, panelW, panelH: naturalHeight(equalEarthPanel, panelW), gapX: 24, gapY: 44 };
const months = buildGridLookup(equalEarthPanel, grid);
const png = new PNG({ width: months.width, height: months.height });
png.data = Buffer.from(months.data);
writeFileSync(join(folder, "months.png"), PNG.sync.write(png));
meta.months = { size: [months.width, months.height], kind: "d3", grid };
console.log(`months: ${months.width}x${months.height}`);

writeFileSync(metaPath, JSON.stringify(meta, null, 1));
