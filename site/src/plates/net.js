import { lookupUrl, loadBitmap } from "../lib/data.js";
import { createPlate } from "../lib/renderer.js";
import { controls } from "../ui/controls.js";
import { element, MONTH_NAMES, MONTH_OPTIONS, prepareStatic, prepareWorld, section, VIEW_OPTIONS } from "./common.js";

export async function mountNet(parent) {
  const el = section(parent, "plate net-plate");
  const bar = element(el, "div", "controls");
  const canvas = element(el, "canvas", "wide");
  canvas.dataset.plate = "net";
  const caption = element(el, "p", "caption");

  const plate = createPlate(canvas);
  plate.setLookup(await loadBitmap(lookupUrl("airocean")));
  await prepareStatic(plate);
  await prepareWorld(plate, "today");

  const state = { view: "space", month: 6 };
  const draw = () => {
    plate.draw({ mode: "lookup", world: "today", level: "coupled", view: state.view, month: state.month });
    caption.textContent = `${MONTH_NAMES[state.month]}, observed.`;
  };
  controls(bar, [["view", VIEW_OPTIONS], ["month", MONTH_OPTIONS]], state, draw);
  draw();
  return { name: "net", redraw: draw };
}
