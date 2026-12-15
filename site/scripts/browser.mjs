// Runs tests/browser/*.html in headless Chrome (software WebGL) and reports window.__result.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PNG } from "pngjs";
import puppeteer from "puppeteer-core";
import { createServer } from "vite";

const root = join(import.meta.dirname, "..");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TIMEOUT_MS = 120_000;

// sampled lookup texels decoded in Node, so the page can compare what the GPU sees
function writeLookupSample() {
  const png = PNG.sync.read(readFileSync(join(root, "public/data/lookups/spilhaus.png")));
  const rng = (() => { let s = 12345; return () => (s = (s * 1103515245 + 12345) % 2 ** 31) / 2 ** 31; })();
  const points = Array.from({ length: 4000 }, () => {
    const x = Math.floor(rng() * png.width), y = Math.floor(rng() * png.height);
    const k = 4 * (y * png.width + x);
    return [x, y, ...png.data.slice(k, k + 4)];
  });
  const dir = join(root, "tests/browser/.generated");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "lookup-sample.json"), JSON.stringify({ width: png.width, height: png.height, points }));
}

writeLookupSample();
const only = process.argv[2];
const pages = readdirSync(join(root, "tests/browser")).filter((f) => f.endsWith(".html") && (!only || f.includes(only)));

const server = await createServer({ root, logLevel: "error", server: { port: 5199, strictPort: true } });
await server.listen();
const browser = await puppeteer.launch({
  executablePath: CHROME,
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});

let failed = 0;
for (const page of pages) {
  const tab = await browser.newPage();
  const errors = [];
  tab.on("pageerror", (e) => errors.push(e.message));
  await tab.goto(`http://localhost:5199/tests/browser/${page}`);
  let result;
  try {
    await tab.waitForFunction("window.__result !== undefined", { timeout: TIMEOUT_MS });
    result = await tab.evaluate(() => window.__result);
  } catch {
    result = { pass: false, detail: `no result; page errors: ${errors.join(" | ") || "none"}` };
  }
  if (!result.pass) failed++;
  console.log(`${result.pass ? "PASS" : "FAIL"} ${page}: ${result.detail}`);
  await tab.close();
}

await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
