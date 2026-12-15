// The original Earth in Hues map: every pixel in its surface class's mean colour, equirectangular.
// Data is the old write-up's, unchanged (data/raster/ and data/earth_hues_space.json at the repo root).
import { controls } from "../ui/controls.js";
import { element, MONTH_NAMES, MONTH_OPTIONS, section, VIEW_OPTIONS } from "./common.js";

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

export async function mountCategoryMap(parent) {
  const el = section(parent, "plate categorymap-plate");
  const bar = element(el, "div", "controls");
  const canvas = element(el, "canvas", "categorymap");
  const readout = element(el, "p", "map-readout");
  const legend = element(el, "div", "map-legend");
  element(el, "p", "caption", "Each surface in its mean colour.");

  const [raster, meta, views, cloudImage, cloudMeta] = await Promise.all([
    pixels(`${BASE}categories_half.png`),
    fetch(`${BASE}categories.json`).then((r) => r.json()),
    fetch(`${BASE}earth_hues_space.json`).then((r) => r.json()),
    pixels(`${BASE}clouds.png`),
    fetch(`${BASE}clouds.json`).then((r) => r.json()),
  ]);
  const { width, height } = raster;
  const names = meta.categories;
  const category = new Uint8Array(width * height);
  for (let i = 0; i < category.length; i++) category[i] = raster.data[4 * i];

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

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(width, height);
  const state = { view: "atmosphere", month: 6 };
  // legend and readout show each layer's class mean; the cloud layer is painted from the air colours
  const colours = () => views.records[state.month].views[state.view];

  const draw = () => {
    const entries = colours();
    const painted = views.records[state.month].views[state.view === "space" ? "atmosphere" : state.view];
    const levels = state.view === "space" ? cloudMeta.levels : 1;
    // one colour per (class, cloud level): the class's air colour mixed toward cloud in linear light
    const table = new Uint8Array(256 * levels * 3).fill(240);
    names.forEach((name, k) => {
      if (!painted[name]) return;
      const base = rgb(painted[name].hex);
      for (let l = 0; l < levels; l++) {
        const f = levels > 1 ? l / (levels - 1) : 0;
        for (let c = 0; c < 3; c++) table[3 * (k * levels + l) + c] = f ? toByte(f * cloudMeta.albedo + (1 - f) * toLinear(base[c])) : base[c];
      }
    });
    const field = levels > 1 ? cloudLevels[cloudMeta.month_to_season[state.month]] : null;
    const out = image.data;
    for (let i = 0, p = 0; i < category.length; i++, p += 4) {
      const at = 3 * (category[i] * levels + (field ? field[i] : 0));
      out[p] = table[at]; out[p + 1] = table[at + 1]; out[p + 2] = table[at + 2]; out[p + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    legend.replaceChildren(...names.map((name) => {
      const item = document.createElement("span");
      const swatch = element(item, "i", "map-swatch");
      swatch.style.background = entries[name]?.hex ?? "#fff";
      item.append(name);
      return item;
    }));
    readout.textContent = "";
  };

  canvas.addEventListener("mousemove", (event) => {
    const box = canvas.getBoundingClientRect();
    const x = Math.floor(((event.clientX - box.left) / box.width) * width);
    const y = Math.floor(((event.clientY - box.top) / box.height) * height);
    const name = names[category[y * width + x]];
    if (!name) return;
    const entry = colours()[name];
    readout.replaceChildren(`${name}, ${MONTH_NAMES[state.month]} `, Object.assign(document.createElement("code"), { textContent: entry.hex }));
  });
  canvas.addEventListener("mouseleave", () => { readout.textContent = ""; });

  controls(bar, [["view", VIEW_OPTIONS], ["month", MONTH_OPTIONS]], state, draw);
  draw();
  return { name: "categorymap", redraw: draw };
}
