import { loadJson } from "../lib/data.js";
import { frameUrl } from "../lib/frames.js";
import { icosahedronIcon, latticePath, netLattice, svg } from "../lib/lattice.js";
import { airoceanProjection } from "../lib/projections.js";
import { controls } from "../ui/controls.js";
import { element, frameImage, MONTH_NAMES, MONTH_OPTIONS, section, showFrame, VIEW_OPTIONS } from "./common.js";

export async function mountNet(parent) {
  const el = section(parent, "plate net-plate");
  const bar = element(el, "div", "controls");
  const frame = element(el, "div", "net-frame");
  const caption = element(el, "p", "caption");

  const [width, height] = (await loadJson("lookups/lookups.json")).airocean.size;
  const img = frameImage(frame, "wide", width, height, "Earth on Fuller's icosahedral net");
  img.dataset.plate = "net";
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

  const state = { view: "space", month: 6 };
  const near = (dm) => frameUrl("net", { ...state, month: (state.month + dm + 12) % 12 });
  const draw = () => {
    caption.textContent = `${MONTH_NAMES[state.month]}, observed.`;
    return showFrame(img, frameUrl("net", state), [near(1), near(-1)]);
  };
  controls(bar, [["view", VIEW_OPTIONS], ["month", MONTH_OPTIONS]], state, draw);
  await draw();
  return { name: "net", redraw: draw };
}
