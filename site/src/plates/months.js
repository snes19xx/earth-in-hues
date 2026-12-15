import { loadJson } from "../lib/data.js";
import { frameUrl } from "../lib/frames.js";
import { controls } from "../ui/controls.js";
import { element, frameImage, MONTH_NAMES, section, showFrame, VIEW_OPTIONS } from "./common.js";

export async function mountMonths(parent) {
  const el = section(parent, "plate months-plate");
  const bar = element(el, "div", "controls");
  const frame = element(element(el, "div", "months-frame"), "div", "months-inner");
  element(el, "p", "caption", "The same Earth, month by month.");

  const meta = await loadJson("lookups/lookups.json");
  const { cols, panelW, panelH, gapX, gapY } = meta.months.grid;
  const [width, height] = meta.months.size;
  const img = frameImage(frame, "wide", width, height, "Twelve monthly maps of Earth, observed");
  img.dataset.plate = "months";
  // month names sit just above each panel
  MONTH_NAMES.forEach((name, m) => {
    const label = element(frame, "span", "month-label", name);
    label.style.left = `${(((m % cols) * (panelW + gapX) + panelW / 2) / width) * 100}%`;
    label.style.top = `${((Math.floor(m / cols) * (panelH + gapY) - 3) / height) * 100}%`;
  });

  const state = { view: "surface" };
  const draw = () => showFrame(img, frameUrl("months", state));
  controls(bar, [["view", VIEW_OPTIONS]], state, draw);
  await draw();
  return { name: "months", redraw: draw };
}
