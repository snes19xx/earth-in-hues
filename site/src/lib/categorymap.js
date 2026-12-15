// The original Earth in Hues category map: data loading, and painting one state onto a 2D canvas.
// Data is the old write-up's, unchanged (data/raster/ and data/earth_hues_space.json at the repo root).
const BASE = `${import.meta.env.BASE_URL}data/categorymap/`;

async function pixels(url) {
  const bitmap = await createImageBitmap(await (await fetch(url)).blob(), { colorSpaceConversion: "none" });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(bitmap, 0, 0);
  return { data: ctx.getImageData(0, 0, bitmap.width, bitmap.height).data, width: bitmap.width, height: bitmap.height };
}

const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; };
const toLinear = (c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const toByte = (v) => Math.max(0, Math.min(255, Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255)));

export const loadClassNames = () => fetch(`${BASE}categories.json`).then((r) => r.json()).then((m) => m.categories);
export const loadClassColours = () => fetch(`${BASE}earth_hues_space.json`).then((r) => r.json());

/** The class index per pixel, (width, height, category). */
export async function loadClassRaster() {
  const raster = await pixels(`${BASE}categories_half.png`);
  const category = new Uint8Array(raster.width * raster.height);
  for (let i = 0; i < category.length; i++) category[i] = raster.data[4 * i];
  return { width: raster.width, height: raster.height, category };
}

/** Everything needed to paint the map: class raster, colours, and cloud levels per season. */
export async function loadCategoryMap() {
  const [raster, names, views, cloudImage, cloudMeta] = await Promise.all([
    loadClassRaster(), loadClassNames(), loadClassColours(),
    pixels(`${BASE}clouds.png`), fetch(`${BASE}clouds.json`).then((r) => r.json()),
  ]);
  const { width, height } = raster;
  // cloud levels per season, nearest-neighbour onto the category grid
  const cloudLevels = cloudMeta.seasons.map((_, season) => {
    const field = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const sy = season * cloudMeta.height + Math.min(cloudMeta.height - 1, Math.floor((y / height) * cloudMeta.height));
      for (let x = 0; x < width; x++) {
        const sx = Math.min(cloudMeta.width - 1, Math.floor((x / width) * cloudMeta.width));
        field[y * width + x] = Math.min(cloudMeta.levels - 1, Math.round(cloudImage.data[4 * (sy * cloudImage.width + sx)] / cloudMeta.step));
      }
    }
    return field;
  });
  return { ...raster, names, views, cloudMeta, cloudLevels };
}

/** Paint one (view, month) into a 2D context sized to the raster. */
export function paintCategoryMap(map, { view, month }, ctx) {
  const { width, height, category, names, views, cloudMeta, cloudLevels } = map;
  // the cloud layer is painted from the air colours, mixed toward cloud in linear light
  const painted = views.records[month].views[view === "space" ? "atmosphere" : view];
  const levels = view === "space" ? cloudMeta.levels : 1;
  const table = new Uint8Array(256 * levels * 3).fill(240);
  names.forEach((name, k) => {
    if (!painted[name]) return;
    const base = rgb(painted[name].hex);
    for (let l = 0; l < levels; l++) {
      const f = levels > 1 ? l / (levels - 1) : 0;
      for (let c = 0; c < 3; c++) table[3 * (k * levels + l) + c] = f ? toByte(f * cloudMeta.albedo + (1 - f) * toLinear(base[c])) : base[c];
    }
  });
  const field = levels > 1 ? cloudLevels[cloudMeta.month_to_season[month]] : null;
  const image = ctx.createImageData(width, height);
  const out = image.data;
  for (let i = 0, p = 0; i < category.length; i++, p += 4) {
    const at = 3 * (category[i] * levels + (field ? field[i] : 0));
    out[p] = table[at]; out[p + 1] = table[at + 1]; out[p + 2] = table[at + 2]; out[p + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
}
