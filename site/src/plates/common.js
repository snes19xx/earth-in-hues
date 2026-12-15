import { aodUrl, cloudUrl, loadBitmap, loadMonths, loadTables, loadWorlds, surfaceUrl, snowTexels, todayCloudZonal, zonalTexels } from "../lib/data.js";

export const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const WORLD_LABELS = {
  today: "Today", ocean: "Ocean", forest: "Forest", desert: "Desert",
  ice: "Ice", grass: "Grass", farm: "Farm", city: "City",
};
export const WORLD_OPTIONS = { ...WORLD_LABELS };
export const VIEW_OPTIONS = { surface: "surface", atmosphere: "+ atmosphere", space: "+ clouds" };
export const MONTH_OPTIONS = Object.fromEntries(MONTHS.map((m, i) => [i, m]));

export function levelOptions(worlds, world) {
  const options = {};
  for (const level of ["paint", "coupled", "climate"]) {
    const available = world === "today" ? level !== "climate" : worlds.available[world][level];
    options[level] = available ? level : { label: level, disabled: true, title: "no published source yet" };
  }
  return options;
}

export function levelLabel(world, level) {
  return world === "today" ? "observed" : `${level} model`;
}

/** Everything a plate's GL context needs that doesn't change with the world. */
export async function prepareStatic(plate) {
  const [clouds, aod, elevation, types] = await Promise.all([
    loadMonths(cloudUrl),
    loadMonths(aodUrl),
    loadBitmap(`${import.meta.env.BASE_URL}data/elevation.png`),
    loadBitmap(`${import.meta.env.BASE_URL}data/aerosol_types.png`),
  ]);
  plate.setClouds(clouds);
  plate.setAod(aod);
  plate.setElevation(elevation);
  plate.setTypes(types);
}

/** Uploads one world's surface months and zonal tables; returns its aerosol type or null. */
export async function prepareWorld(plate, world) {
  const [surface, tables] = await Promise.all([loadMonths((m) => surfaceUrl(world, m)), loadTables()]);
  plate.setSurface(surface);
  if (world === "today") return null;
  plate.setZonal(zonalTexels(tables, world, await todayCloudZonal(tables.bands)));
  plate.setSnow(snowTexels(tables, world), tables.snow_rgb ?? [1, 1, 1]);
  const kind = tables.world_aerosol[world];
  return kind ? tables.aerosol_types[kind] : null;
}

export { loadWorlds };

export function section(parent, className = "plate") {
  const el = document.createElement("section");
  el.className = className;
  parent.append(el);
  return el;
}

export function element(parent, tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  parent.append(el);
  return el;
}

const loaded = new Map();
/** Fetch and decode an image once; later calls share the same promise. */
export function preload(url) {
  if (!loaded.has(url)) {
    const img = new Image();
    img.src = url;
    loaded.set(url, img.decode().catch(() => {}));
  }
  return loaded.get(url);
}

/** A pre-rendered frame, sized ahead so the page doesn't jump while it loads. */
export function frameImage(parent, className, width, height, alt) {
  const img = element(parent, "img", className);
  Object.assign(img, { width, height, alt, decoding: "async" });
  return img;
}

/**
 * Swap an image to a new frame once it has decoded, so the old frame stays until then.
 * Neighbouring frames are fetched ahead only after the first change, once someone is using the plate.
 */
export async function showFrame(img, url, neighbours = []) {
  const first = !img.dataset.want;
  img.dataset.want = url;
  await preload(url);
  if (img.dataset.want === url) img.src = url;
  if (!first) neighbours.forEach(preload);
}
