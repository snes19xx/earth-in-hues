import { lookupUrl, loadBitmap } from "../lib/data.js";
import { createPlate } from "../lib/renderer.js";
import { controls } from "../ui/controls.js";
import {
  element, levelLabel, levelOptions, loadWorlds, MONTH_NAMES, MONTH_OPTIONS, prepareStatic, prepareWorld,
  section, VIEW_OPTIONS, WORLD_LABELS, WORLD_OPTIONS,
} from "./common.js";

export async function mountNet(parent) {
  const el = section(parent, "plate net-plate");
  const bar = element(el, "div", "controls");
  const canvas = element(el, "canvas", "wide");
  canvas.dataset.plate = "net";
  const caption = element(el, "p", "caption");

  const worlds = await loadWorlds();
  const plate = createPlate(canvas);
  plate.setLookup(await loadBitmap(lookupUrl("airocean")));
  await prepareStatic(plate);

  const state = { world: "today", level: "coupled", view: "space", month: 6 };
  let type = await prepareWorld(plate, state.world);
  const draw = () => {
    plate.draw({ mode: "lookup", ...state, type });
    caption.textContent = `${WORLD_LABELS[state.world]}, ${MONTH_NAMES[state.month]}. ${levelLabel(state.world, state.level)}.`;
  };
  const build = () =>
    controls(bar, [["world", WORLD_OPTIONS], ["level", levelOptions(worlds, state.world)], ["view", VIEW_OPTIONS], ["month", MONTH_OPTIONS]], state, async (key) => {
      if (key === "world") {
        type = await prepareWorld(plate, state.world);
        if (state.world !== "today" && !worlds.available[state.world][state.level]) state.level = "coupled";
        build();
      }
      draw();
    });
  build();
  draw();
  return { name: "net", redraw: draw };
}
