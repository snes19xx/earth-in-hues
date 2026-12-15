import { frameUrl } from "../lib/frames.js";
import { controls } from "../ui/controls.js";
import { element, frameImage, MONTH_OPTIONS, section, showFrame, VIEW_OPTIONS } from "./common.js";

const SIZE = 1024;

export async function mountOcean(parent) {
  const el = section(parent, "plate ocean-plate");
  const bar = element(el, "div", "controls");
  const img = frameImage(el, "square", SIZE, SIZE, "The world ocean in the Spilhaus projection");
  img.dataset.plate = "ocean";
  element(el, "p", "caption", "One ocean.");

  const state = { view: "surface", month: 6 };
  const near = (dm) => frameUrl("ocean", { ...state, month: (state.month + dm + 12) % 12 });
  const draw = () => showFrame(img, frameUrl("ocean", state), [near(1), near(-1)]);
  controls(bar, [["view", VIEW_OPTIONS], ["month", MONTH_OPTIONS]], state, draw);
  await draw();
  return { name: "ocean", redraw: draw };
}
