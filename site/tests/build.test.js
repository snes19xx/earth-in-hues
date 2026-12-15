import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "vite";
import { beforeAll, expect, test } from "vitest";

const root = join(import.meta.dirname, "..");
const outDir = join(root, "node_modules", ".build-test");

beforeAll(async () => {
  await build({ root, logLevel: "silent", build: { outDir, emptyOutDir: true, copyPublicDir: false } });
}, 120_000);

test("both pages are built", () => {
  expect(existsSync(join(outDir, "index.html"))).toBe(true);
  expect(existsSync(join(outDir, "methods.html"))).toBe(true);
});

test("built css carries the house fonts and no generic fallback chain", () => {
  const assets = join(outDir, "assets");
  const css = readdirSync(assets).filter((f) => f.endsWith(".css")).map((f) => readFileSync(join(assets, f), "utf8")).join("\n");
  expect(css).toContain("newcm10-book");
  expect(css).toContain("lora-italic");
  expect(css).not.toMatch(/Georgia|Times New Roman|Helvetica|Arial/);
});
