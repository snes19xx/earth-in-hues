import seasons from "../../content/seasons.json";
import { loadJson } from "../lib/data.js";
import { rgbOf, seasonCards } from "../lib/palette.js";
import { element, section } from "./common.js";

const IMAGES = `${import.meta.env.BASE_URL}images/`;

// light text on dark swatches, ink on pale ones
function inkFor(hex) {
  const [r, g, b] = rgbOf(hex).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55 ? "#151516" : "#f2eee6";
}

function card(entry, hasPhoto, large) {
  const el = document.createElement(large ? "div" : "button");
  el.className = `pcard${large ? " large" : ""}${hasPhoto ? " photo" : ""}`;
  el.style.setProperty("--c", entry.hex);
  el.style.setProperty("--ink", inkFor(entry.hex));
  if (hasPhoto) el.style.backgroundImage = `url(${IMAGES}${entry.slug}${large ? "" : "-small"}.webp)`;
  if (!large) el.setAttribute("aria-label", `${entry.name}, ${entry.hex}`);

  const square = element(el, "div", "psq");
  element(square, "div", "pname", entry.name);
  if (large) element(square, "div", "plabel", "annual mean colour");
  element(square, "div", "phex", entry.hex);
  if (large) element(square, "div", "pmonths-label", "January to December");
  const strip = element(square, "div", "pmonths");
  for (const hex of entry.months) element(strip, "i").style.background = hex;
  return el;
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

export async function mountPalette(parent) {
  const el = section(parent, "plate palette-plate");
  const head = element(el, "header", "masthead");
  element(head, "h1", null, "What colour is the Earth?");
  element(head, "p", "deck", "The observed mean colour of each surface, over a year");
  element(head, "p", "note", "NASA Blue Marble composites, averaged in linear light.");
  element(head, "p", "byline", "· Sandesh Bhandari, 2026");
  const grid = element(el, "div", "palette");

  const [palette, photos] = await Promise.all([loadJson("palette.json"), loadJson("photos.json")]);

  const overlay = element(document.body, "div", "poverlay");
  const close = () => overlay.classList.remove("open");
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });

  const open = (entry) => {
    const panel = document.createElement("div");
    panel.className = "ppanel";
    const shut = element(panel, "button", "pclose", "×");
    shut.setAttribute("aria-label", "Close");
    shut.onclick = close;
    panel.append(card(entry, Boolean(photos[entry.slug]), true), seasonRow(entry));
    if (photos[entry.slug]) {
      const credit = element(panel, "a", "pcredit", `Photo: ${photos[entry.slug].credit}`);
      credit.href = photos[entry.slug].url;
    }
    overlay.replaceChildren(panel);
    overlay.classList.add("open");
  };

  palette.forEach((entry, i) => {
    const small = card(entry, Boolean(photos[entry.slug]), false);
    small.style.animationDelay = `${i * 50}ms`;
    small.onclick = () => open(entry);
    grid.append(small);
  });
  return { name: "palette" };
}
