import { driftChart } from "../charts/drift.js";
import { stripesChart } from "../charts/stripes.js";
import { driftSeries } from "../lib/chartdata.js";
import { loadJson, loadWorlds } from "../lib/data.js";
import { element, section } from "./common.js";
import { NARROW } from "./palette.js";

// both charts share one width so their plot areas line up, drift above stripes
const ROW_H = 26, DRIFT_STEPS = 3;
// on a phone the charts keep a readable width and scroll sideways instead of shrinking their text
const WIDE = matchMedia(NARROW).matches ? 640 : 1100;

/** Seasonal drift and colour stripes of the observed surfaces, stacked. */
export async function mountCharts(parent) {
  const el = section(parent, "plate charts-plate");
  const stack = element(el, "div", "chart-stack");
  const [worlds, palette, stripes] = await Promise.all([loadWorlds(), loadJson("palette.json"), loadJson("stripes.json")]);
  await document.fonts.ready;
  const drift = driftChart(stack, driftSeries(worlds, palette), WIDE, DRIFT_STEPS);
  stripesChart(stack, stripes, stripes.length * ROW_H + 8, WIDE, drift.done);
  return { name: "charts" };
}
