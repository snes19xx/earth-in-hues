import "./styles.css";
import { WebGLUnavailable } from "./lib/renderer.js";
import { mountDisks } from "./plates/disks.js";
import { mountMonths } from "./plates/months.js";
import { mountNet } from "./plates/net.js";
import { mountOcean } from "./plates/ocean.js";
import { mountPalette } from "./plates/palette.js";
import { mountCharts } from "./plates/charts.js";
import { mountCategoryMap } from "./plates/categorymap.js";

const PLATES = [mountPalette, mountCharts, mountDisks, mountMonths, mountNet, mountOcean, mountCategoryMap];

function notice(parent, error) {
  const p = document.createElement("p");
  p.className = "plate notice";
  p.textContent = error instanceof WebGLUnavailable
    ? "These maps need WebGL2, which this browser doesn't offer."
    : `This plate failed to load: ${error.message}`;
  parent.append(p);
}

async function mountOne(mount, slot) {
  try {
    return await mount(slot);
  } catch (error) {
    notice(slot, error);
    return null;
  }
}

/** Mounts every plate, each when it nears the viewport (or at once with eager). */
export async function mountAll(container, { eager = false } = {}) {
  const slots = PLATES.map(() => {
    const slot = document.createElement("div");
    slot.className = "slot";
    container.append(slot);
    return slot;
  });
  if (eager) {
    const mounted = [];
    for (const [i, mount] of PLATES.entries()) mounted.push(await mountOne(mount, slots[i]));
    return mounted.filter(Boolean);
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      observer.unobserve(entry.target);
      const i = slots.indexOf(entry.target);
      entry.target.classList.add("mounted");
      mountOne(PLATES[i], entry.target);
    }
  }, { rootMargin: "400px 0px" });
  slots.forEach((slot) => observer.observe(slot));
  return [];
}

const main = document.getElementById("plates");
if (main && !main.dataset.test) mountAll(main);
