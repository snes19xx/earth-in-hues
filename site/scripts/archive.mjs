// Copies the old write-up and what it loads into public/archive/, unchanged; tracked files only.
// usage: node scripts/archive.mjs
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "../..");
const out = resolve(import.meta.dirname, "../public/archive");
const PARTS = ["index.html", "style.css", "js/", "fonts/", "data/", "assets/"];

const files = execFileSync("git", ["ls-files", "--", ...PARTS], { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean);
if (!files.includes("index.html")) throw new Error("old index.html is not tracked; nothing to archive");

rmSync(out, { recursive: true, force: true });
for (const file of files) {
  mkdirSync(dirname(join(out, file)), { recursive: true });
  cpSync(join(root, file), join(out, file));
}
console.log(`archived ${files.length} files to ${out}`);
