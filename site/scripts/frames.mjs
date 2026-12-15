// Saves every map frame as WebP into public/frames/, drawn by the running dev server's renderer.
// usage: node scripts/frames.mjs [http://localhost:5173/] [plate]  (start the dev server first)
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import puppeteer from "puppeteer-core";

const url = new URL("frames.html", process.argv[2] ?? "http://localhost:5173/").href;
const out = resolve(import.meta.dirname, "../public/frames");
const WORLDS = ["today", "ocean", "forest", "desert", "ice", "grass", "farm", "city"];
const only = process.argv[3];
const jobs = [["months"], ["net"], ["ocean"], ["categorymap"], ...WORLDS.map((w) => ["disks", w])];

const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--enable-gpu", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("pageerror:", e.message));
await page.goto(url, { waitUntil: "networkidle0", timeout: 120_000 });
await page.waitForFunction(() => window.framesReady);
let bytes = 0;
for (const [name, world] of jobs.filter(([n]) => !only || n === only)) {
  const frames = await page.evaluate((n, w) => window.renderFrames(n, w), name, world);
  mkdirSync(join(out, name), { recursive: true });
  for (const { key, data } of frames) {
    const buffer = Buffer.from(data.split(",")[1], "base64");
    if (!data.startsWith("data:image/webp")) throw new Error(`${name}/${key} did not encode as WebP`);
    writeFileSync(join(out, name, `${key}.webp`), buffer);
    bytes += buffer.length;
  }
  console.log(`${name}${world ? ` ${world}` : ""}: ${frames.length} frames`);
}
console.log(`wrote ${(bytes / 1e6).toFixed(1)} MB to ${out}`);
await browser.close();
