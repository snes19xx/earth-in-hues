import { lookupUrl, loadBitmap } from "../lib/data.js";
import { createPlate } from "../lib/renderer.js";
import { controls } from "../ui/controls.js";
import { element, MONTH_OPTIONS, prepareStatic, prepareWorld, section } from "./common.js";

export async function mountOcean(parent) {
  const el = section(parent, "plate ocean-plate");
  const bar = element(el, "div", "controls");
  const canvas = element(el, "canvas", "square");
  canvas.dataset.plate = "ocean";
  element(el, "p", "caption", "One ocean.");

  const plate = createPlate(canvas);
  plate.setLookup(await loadBitmap(lookupUrl("spilhaus")));
  await prepareStatic(plate);

  const state = { world: "ocean", month: 6 };
  let type = await prepareWorld(plate, state.world);
  // today's coastlines as a ghost line, only where the land is gone
  const draw = () => plate.draw({
    mode: "lookup", world: state.world, level: "coupled", view: "space", month: state.month,
    type, ghost: state.world === "ocean",
  });
  controls(bar, [["world", { ocean: "Ocean", today: "Today" }], ["month", MONTH_OPTIONS]], state, async (key) => {
    if (key === "world") type = await prepareWorld(plate, state.world);
    draw();
  });
  draw();
  return { name: "ocean", redraw: draw };
}
