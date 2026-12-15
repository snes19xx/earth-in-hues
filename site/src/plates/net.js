import { lookupUrl, loadBitmap, loadJson } from "../lib/data.js";
import { icosahedronIcon, latticePath, netLattice, svg } from "../lib/lattice.js";
import { airoceanProjection } from "../lib/projections.js";
import { createPlate } from "../lib/renderer.js";
import { controls } from "../ui/controls.js";
import { element, MONTH_NAMES, MONTH_OPTIONS, prepareStatic, prepareWorld, section, VIEW_OPTIONS } from "./common.js";

export async function mountNet(parent) {
  const el = section(parent, "plate net-plate");
  const bar = element(el, "div", "controls");
  const frame = element(el, "div", "net-frame");
  const canvas = element(frame, "canvas", "wide");
  canvas.dataset.plate = "net";
  const caption = element(el, "p", "caption");

  const [width, height] = (await loadJson("lookups/lookups.json")).airocean.size;
  const lattice = netLattice(airoceanProjection(width, height));

  // faint lattice running out past the net, and the net's own face edges in ink
  const box = [-width, 0, 2 * width, height];
  const behind = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: "net-lines behind" });
  frame.prepend(behind);
  svg("path", { d: latticePath(lattice, box), class: "lattice" }, behind);
  const over = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: "net-lines over" }, frame);
  const clip = svg("clipPath", { id: "net-clip" }, svg("defs", {}, over));
  svg("path", { d: lattice.path }, clip);
  svg("path", { d: latticePath(lattice, box), class: "faces", "clip-path": "url(#net-clip)" }, over);
  svg("path", { d: lattice.path, class: "outline" }, over);
  frame.append(icosahedronIcon(110));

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
