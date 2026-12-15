// Pre-rendered map frames: names shared by the frame renderer (src/frames/) and the plates.

const BASE = `${import.meta.env.BASE_URL}frames/`;
const pad = (m) => String(m + 1).padStart(2, "0");

export const VIEWS = ["surface", "atmosphere", "space"];
// disk centre longitudes, by the label shown on the switch
export const SIDES = { 10: "Africa", 100: "Asia", "-75": "Americas", "-160": "Pacific" };
export const DISK_SIZE = 440;

export const frameKey = {
  months: ({ view }) => view,
  net: ({ view, month }) => `${view}_${pad(month)}`,
  ocean: ({ view, month }) => `${view}_${pad(month)}`,
  categorymap: ({ view, month }) => `${view}_${pad(month)}`,
  disks: ({ world, month, side }) => `${world}_${pad(month)}_${side}`,
};

export const frameUrl = (plate, state) => `${BASE}${plate}/${frameKey[plate](state)}.webp`;

/** Every state a plate can show, for rendering them all ahead of time. */
export function frameStates(plate, worlds = []) {
  const months = Array.from({ length: 12 }, (_, m) => m);
  if (plate === "months") return VIEWS.map((view) => ({ view }));
  if (plate === "disks") return worlds.flatMap((world) => months.flatMap((month) => Object.keys(SIDES).map((side) => ({ world, month, side: Number(side) }))));
  return VIEWS.flatMap((view) => months.map((month) => ({ view, month })));
}
