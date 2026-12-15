import { lookupUrl, loadBitmap, loadJson } from "../lib/data.js";
import { createPlate } from "../lib/renderer.js";
import { controls } from "../ui/controls.js";
import { element, MONTH_NAMES, prepareStatic, prepareWorld, section, VIEW_OPTIONS } from "./common.js";

export async function mountMonths(parent) {
  const el = section(parent, "plate months-plate");
  const bar = element(el, "div", "controls");
  const frame = element(element(el, "div", "months-frame"), "div", "months-inner");
  const canvas = element(frame, "canvas", "wide");
  canvas.dataset.plate = "months";
  element(el, "p", "caption", "The same Earth, month by month.");

  const meta = await loadJson("lookups/lookups.json");
  const { cols, rows, panelW, panelH, gapX, gapY } = meta.months.grid;
  const [width, height] = meta.months.size;
  // month names sit just above each panel
  MONTH_NAMES.forEach((name, m) => {
    const label = element(frame, "span", "month-label", name);
    label.style.left = `${(((m % cols) * (panelW + gapX) + panelW / 2) / width) * 100}%`;
    label.style.top = `${((Math.floor(m / cols) * (panelH + gapY) - 3) / height) * 100}%`;
  });

  const plate = createPlate(canvas);
  plate.setLookup(await loadBitmap(lookupUrl("months")));
  await prepareStatic(plate);
  await prepareWorld(plate, "today");

  const state = { view: "surface" };
  const draw = () => plate.draw({ mode: "lookup", world: "today", level: "coupled", view: state.view, panels: [cols, rows] });
  controls(bar, [["view", VIEW_OPTIONS]], state, draw);
  draw();
  return { name: "months", redraw: draw };
}
