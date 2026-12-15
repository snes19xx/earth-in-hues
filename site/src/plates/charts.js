import { driftChart, driftHeight } from "../charts/drift.js";
import { stripesChart } from "../charts/stripes.js";
import { driftSeries } from "../lib/chartdata.js";
import { loadJson, loadWorlds } from "../lib/data.js";
import { element, section } from "./common.js";

/** Colour stripes and seasonal drift of the observed surfaces, side by side. */
export async function mountCharts(parent) {
  const el = section(parent, "plate charts-plate");
  const row = element(el, "div", "chart-row wide");
  const [worlds, palette, stripes] = await Promise.all([loadWorlds(), loadJson("palette.json"), loadJson("stripes.json")]);
  await document.fonts.ready;
  const series = driftSeries(worlds, palette);
  stripesChart(row, stripes, driftHeight(series));
  driftChart(row, series);
  return { name: "charts" };
}
