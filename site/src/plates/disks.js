import { DISK_SIZE, frameUrl, SIDES } from "../lib/frames.js";
import { controls } from "../ui/controls.js";
import { element, frameImage, loadWorlds, MONTH_OPTIONS, section, showFrame, WORLD_LABELS } from "./common.js";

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
  const disks = worlds.worlds.map((world) => {
    const figure = element(grid, "figure");
    const img = frameImage(figure, "disk", DISK_SIZE, DISK_SIZE, `Earth as ${WORLD_LABELS[world]}`);
    img.dataset.plate = `disk-${world}`;
    const caption = element(figure, "figcaption", "disk-label", WORLD_LABELS[world]);
    return { world, img, hex: element(caption, "span", "hex") };
  });

  const draw = () => Promise.all(disks.map((d) => {
    d.hex.textContent = worlds.summary[d.world][levelOf(d.world)][state.month]?.hex ?? "";
    const next = frameUrl("disks", { world: d.world, month: (state.month + 1) % 12, side: state.side });
    return showFrame(d.img, frameUrl("disks", { world: d.world, ...state }), [next]);
  }));
  controls(bar, [["month", MONTH_OPTIONS], ["side", SIDES]], state, draw);
  await draw();
  return { name: "disks", redraw: draw };
}
