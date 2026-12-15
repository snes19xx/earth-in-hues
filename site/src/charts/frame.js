import { select } from "d3";
// d3 is marked side-effect free, so the build drops selection.transition unless imported directly
import "d3-transition";

export const INK = "#151516";
export const SLATE = "#5a6477";
export const STONE = "#ddd6ca";

/** A chart figure: plain title, optional italic subtitle, and an SVG drawing area. */
export function figure(parent, { title, subtitle, width, height }) {
  const fig = document.createElement("figure");
  fig.className = "chart";
  parent.append(fig);
  if (title) {
    const h = document.createElement("h3");
    h.textContent = title;
    fig.append(h);
  }
  if (subtitle) {
    const p = document.createElement("p");
    p.className = "chart-subtitle";
    p.textContent = subtitle;
    fig.append(p);
  }
  const svg = select(fig).append("svg").attr("viewBox", `0 0 ${width} ${height}`).attr("width", width).attr("height", height);
  return { fig, svg };
}

/** Left and bottom axes only, short slate ticks, no domain lines on the grid side. */
export function styleAxis(g) {
  g.selectAll(".domain").attr("stroke", SLATE);
  g.selectAll(".tick line").attr("stroke", SLATE);
  g.selectAll(".tick text").attr("fill", SLATE).attr("font-size", 13);
  return g;
}

export function gridLines(svg, scale, ticks, [x0, x1]) {
  svg.append("g").attr("class", "grid")
    .selectAll("line").data(scale.ticks(ticks)).join("line")
    .attr("x1", x0).attr("x2", x1).attr("y1", (d) => scale(d)).attr("y2", (d) => scale(d))
    .attr("stroke", STONE).attr("stroke-width", 1);
}

/** Positions for labels wanting y values, pushed apart to at least gap, kept inside [top, bottom]. */
export function dodge(wanted, gap, top, bottom) {
  const order = wanted.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]);
  const placed = new Array(wanted.length);
  let last = -Infinity;
  for (const [y, i] of order) {
    placed[i] = Math.max(y, last + gap);
    last = placed[i];
  }
  const overflow = Math.max(0, last - bottom);
  for (let i = 0; i < placed.length; i++) placed[i] = Math.max(top, placed[i] - overflow);
  return placed;
}

export function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
