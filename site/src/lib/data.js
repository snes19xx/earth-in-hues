// Loads the site's data files. Images are decoded without colour management or
// premultiplied alpha, because several of them pack numbers into their channels.

const BASE = `${import.meta.env.BASE_URL}data/`;
const cache = new Map();

const pad = (m) => String(m + 1).padStart(2, "0");

export const surfaceUrl = (world, month) => `${BASE}surface/${world}_${pad(month)}.webp`;
export const cloudUrl = (month) => `${BASE}clouds/today_${pad(month)}.png`;
export const aodUrl = (month) => `${BASE}aod/today_${pad(month)}.png`;
export const lookupUrl = (name) => `${BASE}lookups/${name}.png`;

function once(key, load) {
  if (!cache.has(key)) cache.set(key, load());
  return cache.get(key);
}

export function loadJson(name) {
  return once(name, () => fetch(`${BASE}${name}`).then((r) => r.json()));
}

export const loadWorlds = () => loadJson("worlds.json");
export const loadTables = () => loadJson("tables.json");

export function loadBitmap(url) {
  return once(url, async () => {
    const blob = await (await fetch(url)).blob();
    return createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  });
}

export const loadMonths = (urlFor) => Promise.all(Array.from({ length: 12 }, (_, m) => loadBitmap(urlFor(m))));

/** Cloud fraction and AOD per (band, month) for one world, RG float texels, south to north. */
export function zonalTexels(tables, world) {
  const bands = tables.bands;
  const out = new Float32Array(bands * 12 * 2);
  for (let m = 0; m < 12; m++) {
    for (let b = 0; b < bands; b++) {
      out[2 * (m * bands + b)] = tables.clouds[world][m][b];
      out[2 * (m * bands + b) + 1] = tables.aod[world][m][b];
    }
  }
  return { data: out, width: bands, height: 12 };
}
