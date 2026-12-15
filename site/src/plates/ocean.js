import { lookupUrl, loadBitmap } from "../lib/data.js";
import { createPlate } from "../lib/renderer.js";
import { controls } from "../ui/controls.js";
import { element, MONTH_OPTIONS, prepareStatic, prepareWorld, section, VIEW_OPTIONS } from "./common.js";

export async function mountOcean(parent) {
  const el = section(parent, "plate ocean-plate");
  const bar = element(el, "div", "controls");
  const canvas = element(el, "canvas", "square");
  canvas.dataset.plate = "ocean";
  element(el, "p", "caption", "One ocean.");

  const plate = createPlate(canvas);
  plate.setLookup(await loadBitmap(lookupUrl("spilhaus")));
  await prepareStatic(plate);
  await prepareWorld(plate, "today");

  const state = { view: "surface", month: 6 };
  const draw = () => plate.draw({ mode: "lookup", world: "today", level: "coupled", view: state.view, month: state.month });
  controls(bar, [["view", VIEW_OPTIONS], ["month", MONTH_OPTIONS]], state, draw);
  draw();
  return { name: "ocean", redraw: draw };
}
