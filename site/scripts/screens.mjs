// Full-page screenshots of the running site, with page errors printed.
// usage: node scripts/screens.mjs <url> <out.png> [width]
import puppeteer from "puppeteer-core";

const [url = "http://localhost:5173/", out = "/tmp/site.png", width = "1440", click] = process.argv.slice(2);
const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage();
page.on("pageerror", (e) => console.log("pageerror:", e.message));
page.on("console", (m) => m.type() === "error" && console.log("console:", m.text()));
await page.setViewport({ width: Number(width), height: 1000 });
await page.goto(url, { waitUntil: "networkidle0", timeout: 120_000 });

// scroll through so every lazy plate mounts, then wait for the network to settle
const height = await page.evaluate(() => document.body.scrollHeight);
for (let y = 0; y < height + 2000; y += 600) {
  await page.evaluate((top) => window.scrollTo(0, top), y);
  await new Promise((r) => setTimeout(r, 250));
}
await page.waitForNetworkIdle({ idleTime: 1500, timeout: 120_000 });
await page.evaluate(() => document.fonts.ready);
if (click) {
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.click(click);
  await new Promise((r) => setTimeout(r, 700));
}
await page.screenshot({ path: out, fullPage: !click });
console.log(`wrote ${out}`);
await browser.close();
