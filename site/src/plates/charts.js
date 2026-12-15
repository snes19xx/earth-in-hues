import { driftChart } from "../charts/drift.js";
import { stripesChart } from "../charts/stripes.js";
import { driftSeries } from "../lib/chartdata.js";
import { loadJson, loadWorlds } from "../lib/data.js";
import { section } from "./common.js";

/** Seasonal drift of the observed surfaces, right after the palette. */
export async function mountDrift(parent) {
  const el = section(parent, "plate charts-plate");
  const [worlds, palette] = await Promise.all([loadWorlds(), loadJson("palette.json")]);
  await document.fonts.ready;
  driftChart(el, driftSeries(worlds, palette));
  return { name: "drift" };
}

/** Each surface's colour through the year, then the three totals. */
export async function mountStripes(parent) {
  const el = section(parent, "plate charts-plate");
  const stripes = await loadJson("stripes.json");
  await document.fonts.ready;
  stripesChart(el, stripes);
  return { name: "stripes" };
}
