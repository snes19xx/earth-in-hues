// The original Earth in Hues map, every pixel in its surface class's mean colour, as pre-rendered frames.
import { loadClassColours, loadClassNames, loadClassRaster } from "../lib/categorymap.js";
import { frameUrl } from "../lib/frames.js";
import { controls } from "../ui/controls.js";
import { element, frameImage, MONTH_NAMES, MONTH_OPTIONS, section, showFrame, VIEW_OPTIONS } from "./common.js";

export const CATEGORYMAP_SIZE = [1800, 900];

export async function mountCategoryMap(parent) {
  const el = section(parent, "plate categorymap-plate");
  const bar = element(el, "div", "controls");
  const img = frameImage(el, "categorymap", ...CATEGORYMAP_SIZE, "Earth with every surface painted in its mean colour");
  img.dataset.plate = "categorymap";
  const readout = element(el, "p", "map-readout");
  const legend = element(el, "div", "map-legend");
  element(el, "p", "caption", "Each surface in its mean colour.");

  const [names, views] = await Promise.all([loadClassNames(), loadClassColours()]);
  const state = { view: "atmosphere", month: 6 };
  // legend and readout show each layer's class mean
  const colours = () => views.records[state.month].views[state.view];
  const near = (dm) => frameUrl("categorymap", { ...state, month: (state.month + dm + 12) % 12 });

  const draw = () => {
    legend.replaceChildren(...names.map((name) => {
      const item = document.createElement("span");
      element(item, "i", "map-swatch").style.background = colours()[name]?.hex ?? "#fff";
      item.append(name);
      return item;
    }));
    readout.textContent = "";
    return showFrame(img, frameUrl("categorymap", state), [near(1), near(-1)]);
  };

  // the class raster is only needed for the hover readout, so it loads on the first hover
  let raster = null;
  img.addEventListener("mousemove", async (event) => {
    raster ??= loadClassRaster();
    const { width, height, category } = await raster;
    const box = img.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / box.width) * width);
    const y = Math.floor(((event.clientY - box.top) / box.height) * height);
    const name = names[category[y * width + x]];
    if (!name) return;
    readout.replaceChildren(`${name}, ${MONTH_NAMES[state.month]} `, Object.assign(document.createElement("code"), { textContent: colours()[name].hex }));
  });
  img.addEventListener("mouseleave", () => { readout.textContent = ""; });

  controls(bar, [["view", VIEW_OPTIONS], ["month", MONTH_OPTIONS]], state, draw);
  await draw();
  return { name: "categorymap", redraw: draw };
}
