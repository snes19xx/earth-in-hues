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

/** Mean of the red channel (0-1) per latitude band, south to north; image rows run north to south. */
export function bandMeans(pixels, width, height, bands) {
  const sums = new Float64Array(bands);
  const counts = new Float64Array(bands);
  for (let y = 0; y < height; y++) {
    const band = Math.min(bands - 1, Math.floor(((height - 1 - y) * bands) / height));
    for (let x = 0; x < width; x++) sums[band] += pixels[4 * (y * width + x)] / 255;
    counts[band] += width;
  }
  return Float32Array.from(sums, (s, b) => s / counts[b]);
}

/** Today's cloud fraction per (month, band), from the 12 cloud rasters. */
export function todayCloudZonal(bands) {
  return once(`today-cloud-zonal-${bands}`, async () => {
    const bitmaps = await loadMonths(cloudUrl);
    const out = new Float32Array(12 * bands);
    bitmaps.forEach((bitmap, m) => {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(bitmap, 0, 0);
      out.set(bandMeans(ctx.getImageData(0, 0, bitmap.width, bitmap.height).data, bitmap.width, bitmap.height, bands), m * bands);
    });
    return out;
  });
}

/** Per (band, month) texels of a world's simulated snow cover in .r (0 where there's none). */
export function snowTexels(tables, world) {
  const bands = tables.bands, cover = tables.climate_snow?.[world];
  const out = new Float32Array(bands * 12 * 4);
  if (cover) for (let m = 0; m < 12; m++) for (let b = 0; b < bands; b++) out[4 * (m * bands + b)] = cover[m][b];
  return { data: out, width: bands, height: 12 };
}

/**
 * Per (band, month) RGBA float texels for one world, south to north: its cloud fraction,
 * its AOD, today's cloud fraction (so the shader can rescale today's cloud pattern), and the
 * simulated cloud ratio for the climate level (1 where there's no simulation).
 */
export function zonalTexels(tables, world, todayZonal) {
  const bands = tables.bands;
  const ratio = tables.climate_ratio?.[world];
  const out = new Float32Array(bands * 12 * 4);
  for (let m = 0; m < 12; m++) {
    for (let b = 0; b < bands; b++) {
      const k = 4 * (m * bands + b);
      out[k] = tables.clouds[world][m][b];
      out[k + 1] = tables.aod[world][m][b];
      out[k + 2] = todayZonal[m * bands + b];
      out[k + 3] = ratio ? ratio[m][b] : 1;
    }
  }
  return { data: out, width: bands, height: 12 };
}
