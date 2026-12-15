import { solarDeclination } from "../lib/atmosphere.js";
import { createPlate } from "../lib/renderer.js";
import { controls } from "../ui/controls.js";
import { element, loadWorlds, MONTH_OPTIONS, prepareStatic, prepareWorld, section, WORLD_LABELS } from "./common.js";

const SIZE = 440;
const SIDES = { 10: "Africa", 100: "Asia", "-75": "Americas", "-160": "Pacific" };

export async function mountDisks(parent) {
  const el = section(parent, "plate disks-plate");
  element(el, "h2", "plate-title", "What if Earth were all…");
  const bar = element(el, "div", "controls");
  const grid = element(el, "div", "disks");
  element(el, "p", "caption", "Eight Earths, seen from the Sun’s side.");

  const worlds = await loadWorlds();
  const state = { month: 6, side: 10 };
  // the simulated climate wherever it exists, else the borrowed-cloud coupled level
  const levelOf = (world) => (worlds.available[world]?.climate ? "climate" : "coupled");
  const disks = await Promise.all(
    worlds.worlds.map(async (world) => {
      const figure = element(grid, "figure");
      const canvas = element(figure, "canvas");
      canvas.dataset.plate = `disk-${world}`;
      const caption = element(figure, "figcaption", "disk-label", WORLD_LABELS[world]);
      const hex = element(caption, "span", "hex");
      const plate = createPlate(canvas);
      plate.resize(SIZE, SIZE);
      await prepareStatic(plate);
      const type = await prepareWorld(plate, world);
      return { world, plate, type, hex };
    }),
  );

  const draw = () => {
    for (const d of disks) {
      d.plate.draw({
        mode: "disk", world: d.world, level: levelOf(d.world), view: "space", month: state.month,
        type: d.type, centre: [state.side, solarDeclination(state.month)],
      });
      d.hex.textContent = worlds.summary[d.world][levelOf(d.world)][state.month]?.hex ?? "";
    }
  };
  controls(bar, [["month", MONTH_OPTIONS], ["side", SIDES]], state, draw);
  draw();
  return { name: "disks", redraw: draw };
}
