// Dev-only: draws any map frame with the WebGL renderer, for scripts/frames.mjs to save.
import { solarDeclination } from "../lib/atmosphere.js";
import { DISK_SIZE, frameKey, frameStates } from "../lib/frames.js";
import { loadBitmap, loadJson, loadWorlds, lookupUrl } from "../lib/data.js";
import { createPlate } from "../lib/renderer.js";
import { loadCategoryMap, paintCategoryMap } from "../lib/categorymap.js";
import { prepareStatic, prepareWorld } from "../plates/common.js";

const QUALITY = 0.8;
const LOOKUPS = { months: "months", net: "airocean", ocean: "spilhaus" };

async function lookupPlate(name) {
  const plate = createPlate(document.createElement("canvas"));
  plate.setLookup(await loadBitmap(lookupUrl(LOOKUPS[name])));
  await prepareStatic(plate);
  await prepareWorld(plate, "today");
  return plate;
}

/** Frames of one plate (and one world, for the disks) as [{key, data}] with WebP data URLs. */
window.renderFrames = async (name, world) => {
  const out = [];
  if (name === "categorymap") {
    const map = await loadCategoryMap();
    const canvas = Object.assign(document.createElement("canvas"), { width: map.width, height: map.height });
    const ctx = canvas.getContext("2d");
    for (const s of frameStates(name)) {
      paintCategoryMap(map, s, ctx);
      out.push({ key: frameKey[name](s), data: canvas.toDataURL("image/webp", QUALITY) });
    }
    return out;
  }
  if (name === "disks") {
    const worlds = await loadWorlds();
    // the simulated climate wherever it exists, else the borrowed-cloud coupled level
    const level = worlds.available[world]?.climate ? "climate" : "coupled";
    const plate = createPlate(document.createElement("canvas"));
    plate.resize(DISK_SIZE, DISK_SIZE);
    await prepareStatic(plate);
    const type = await prepareWorld(plate, world);
    for (const s of frameStates("disks", [world])) {
      plate.draw({ mode: "disk", world, level, view: "space", month: s.month, type, centre: [s.side, solarDeclination(s.month)] });
      out.push({ key: frameKey.disks(s), data: plate.gl.canvas.toDataURL("image/webp", QUALITY) });
    }
    return out;
  }
  const plate = await lookupPlate(name);
  const { cols, rows } = (await loadJson("lookups/lookups.json")).months.grid;
  for (const s of frameStates(name)) {
    plate.draw({ mode: "lookup", world: "today", level: "coupled", view: s.view, month: s.month ?? 0, ...(name === "months" && { panels: [cols, rows] }) });
    out.push({ key: frameKey[name](s), data: plate.gl.canvas.toDataURL("image/webp", QUALITY) });
  }
  return out;
};
window.framesReady = true;
