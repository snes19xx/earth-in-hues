import { lookupUrl, loadBitmap } from "../lib/data.js";
import { createPlate } from "../lib/renderer.js";
import { controls } from "../ui/controls.js";
import { element, MONTHS, prepareStatic, prepareWorld, section, VIEW_OPTIONS, WORLD_OPTIONS } from "./common.js";

export async function mountGores(parent) {
  const el = section(parent, "plate gores-plate");
  const bar = element(el, "div", "controls");
  const canvas = element(el, "canvas", "wide");
  canvas.dataset.plate = "gores";
  const months = element(el, "div", "gore-months");
  for (const m of MONTHS) element(months, "span", null, m);
  element(el, "p", "caption", "A year, one gore per month.");

  const plate = createPlate(canvas);
  plate.setLookup(await loadBitmap(lookupUrl("gores")));
  await prepareStatic(plate);

  const state = { world: "today", view: "space" };
  let type = await prepareWorld(plate, state.world);
  const draw = () => plate.draw({ mode: "lookup", world: state.world, level: "coupled", view: state.view, goreMonths: true, type });
  controls(bar, [["world", WORLD_OPTIONS], ["view", VIEW_OPTIONS]], state, async (key) => {
    if (key === "world") type = await prepareWorld(plate, state.world);
    draw();
  });
  draw();
  return { name: "gores", redraw: draw };
}
