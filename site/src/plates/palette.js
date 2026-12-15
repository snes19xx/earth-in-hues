import seasons from "../../content/seasons.json";
import { loadJson } from "../lib/data.js";
import { rgbOf, seasonCards } from "../lib/palette.js";
import { element, section } from "./common.js";

const SVG = "http://www.w3.org/2000/svg";
const R = 58; // hexagon radius, centre to corner
const W = Math.sqrt(3) * R; // pointy-top width
const ROW = 1.5 * R;
const LATTICE = { cols: 15, rows: 4, width: 1400 };
// the filled band: two rows of six on the lattice, rows 1 and 2, starting at column 4
const BAND = { row: 1, col: 4, perRow: 6 };
export const NARROW = "(max-width: 700px)";
const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

function svg(tag, attrs, parent) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent?.append(el);
  return el;
}

function hexPoints(cx, cy, r) {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 180) * (60 * i - 90);
    return `${(cx + r * Math.cos(a)).toFixed(2)},${(cy + r * Math.sin(a)).toFixed(2)}`;
  }).join(" ");
}

function centre(col, row) {
  return [W / 2 + col * W + (row % 2) * (W / 2), R + row * ROW];
}

/**
 * The honeycomb alone, unlabelled and inert, for a page background: a lattice `rows` deep
 * with the palette band starting at `bandRow`.
 */
export function honeycomb(palette, className, { rows = LATTICE.rows, bandRow = BAND.row } = {}) {
  const height = R * 2 + (rows - 1) * ROW;
  const board = svg("svg", { viewBox: `0 0 ${LATTICE.width} ${height}`, class: className, "aria-hidden": "true", preserveAspectRatio: "xMidYMid slice" });
  const lattice = svg("g", { class: "lattice" }, board);
  for (let row = 0; row < rows; row++) {
    for (let col = -1; col < LATTICE.cols; col++) svg("polygon", { points: hexPoints(...centre(col, row), R) }, lattice);
  }
  palette.forEach((entry, i) => {
    const [x, y] = centre(BAND.col + (i % BAND.perRow), bandRow + Math.floor(i / BAND.perRow));
    svg("polygon", { points: hexPoints(x, y, R), fill: entry.hex }, board);
  });
  return board;
}

function inkFor(hex) {
  const [r, g, b] = rgbOf(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? "#151516" : "#f2eee6";
}

function label(parent, x, y, entry, scale = 1) {
  const ink = inkFor(entry.hex);
  const words = entry.name.toUpperCase().split(" ");
  const lines = words.length > 2 ? [words.slice(0, 2).join(" "), words.slice(2).join(" ")] : words.length === 2 && entry.name.length > 10 ? words : [entry.name.toUpperCase()];
  const top = y - (lines.length * 12 * scale) / 2;
  lines.forEach((line, i) => {
    const t = svg("text", { x, y: top + i * 12 * scale + 4 * scale, "text-anchor": "middle", class: "hname", fill: ink, "font-size": 9.5 * scale }, parent);
    t.textContent = line;
  });
  const h = svg("text", { x, y: top + lines.length * 12 * scale + 9 * scale, "text-anchor": "middle", class: "hhex", fill: ink, "font-size": 8.5 * scale }, parent);
  h.textContent = entry.hex;
}

function seasonRow(entry) {
  const row = document.createElement("div");
  row.className = "seasons";
  for (const s of seasonCards(entry, seasons)) {
    const el = element(row, "div", "season");
    el.style.background = s.hex;
    el.style.color = inkFor(s.hex);
    element(el, "div", "srgb", `RGB\n${s.rgb.join("  ")}`);
    element(el, "div", "svhex", s.hex);
    element(el, "div", "stitle", s.title);
    if (s.subtitle) element(el, "div", "ssub", s.subtitle);
  }
  return row;
}

function detail(entry) {
  const panel = document.createElement("div");
  panel.className = "ppanel";
  const big = svg("svg", { viewBox: "0 0 440 420", width: 440, height: 420, class: "hbig" }, panel);
  svg("polygon", { points: hexPoints(220, 210, 205), fill: entry.hex, stroke: "#151516", "stroke-width": 2 }, big);
  label(big, 220, 210, entry, 2.8);

  const strip = svg("svg", { viewBox: "0 0 816 100", width: 816, height: 100, class: "hmonths" }, panel);
  entry.months.forEach((hex, m) => {
    const x = 34 + m * 68;
    svg("polygon", { points: hexPoints(x, 38, 34), fill: hex, stroke: "#151516", "stroke-width": 1.2 }, strip);
    const t = svg("text", { x, y: 96, "text-anchor": "middle", class: "hmonth" }, strip);
    t.textContent = MONTHS[m];
  });
  panel.append(seasonRow(entry));
  return panel;
}

export async function mountPalette(parent) {
  const el = section(parent, "plate palette-plate");
  element(el, "h1", "title", "Earth in Hues");
  const head = element(el, "header", "masthead");
  element(head, "h2", null, "What colour is the Earth?");
  element(head, "p", "deck", "the observed mean colour of each surface, over a year");
  element(head, "p", "note", "Each colour averages every pixel of that surface in NASA’s Blue Marble monthly composites, weighted by area. Pixels are converted to linear light before averaging, because averaging raw pixel values makes every colour too dark.");
  element(head, "p", "note", "Click a colour for its twelve months.");
  element(head, "p", "byline", "Sandesh Bhandari, 2026");
  const compact = () => head.classList.toggle("compact", el.getBoundingClientRect().bottom < 200);
  window.addEventListener("scroll", compact, { passive: true });

  const palette = await loadJson("palette.json");
  const height = R * 2 + (LATTICE.rows - 1) * ROW;
  // on a phone the full lattice shrinks the colours to specks, so frame just the band
  // the band's two rows are offset by half a cell, so take its edges from both
  const xs = [BAND.row, BAND.row + 1].flatMap((row) => [centre(BAND.col, row)[0], centre(BAND.col + BAND.perRow - 1, row)[0]]);
  const bx0 = Math.min(...xs) - W * 0.6, bx1 = Math.max(...xs) + W * 0.6;
  const band = `${bx0} ${R * 0.6} ${bx1 - bx0} ${height - R * 1.2}`;
  const board = svg("svg", { viewBox: matchMedia(NARROW).matches ? band : `0 0 ${LATTICE.width} ${height}`, class: "palette" }, el);

  // faint empty lattice behind the colours
  const lattice = svg("g", { class: "lattice" }, board);
  for (let row = 0; row < LATTICE.rows; row++) {
    for (let col = -1; col < LATTICE.cols; col++) {
      const [x, y] = centre(col, row);
      svg("polygon", { points: hexPoints(x, y, R) }, lattice);
    }
  }

  const overlay = element(document.body, "div", "poverlay");
  const close = () => overlay.classList.remove("open");
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  const open = (entry) => {
    const panel = detail(entry);
    const shut = element(panel, "button", "pclose", "×");
    shut.setAttribute("aria-label", "Close");
    shut.onclick = close;
    overlay.replaceChildren(panel);
    overlay.classList.add("open");
  };

  palette.forEach((entry, i) => {
    const row = BAND.row + Math.floor(i / BAND.perRow);
    const [x, y] = centre(BAND.col + (i % BAND.perRow), row);
    const cell = svg("g", { class: "cell", tabindex: 0, role: "button", "aria-label": `${entry.name}, ${entry.hex}` }, board);
    cell.style.animationDelay = `${i * 45}ms`;
    cell.style.transformOrigin = `${x}px ${y}px`;
    svg("polygon", { points: hexPoints(x, y, R), fill: entry.hex }, cell);
    label(cell, x, y, entry);
    cell.addEventListener("click", () => open(entry));
    cell.addEventListener("keydown", (e) => { if (e.key === "Enter") open(entry); });
  });
  return { name: "palette" };
}
