import { easeCubicOut } from "d3";
import { figure } from "./frame.js";

const W = 1100, ROW = 36, GAP = 8, LEFT = 120, RIGHT = 10, TOP = 6;
const GROW_MS = 1200, STAGGER_MS = 80;

/** One bar per surface, shading from January to December; totals below a dashed rule. */
export function stripesChart(parent, stripes) {
  const H = TOP + stripes.length * (ROW + GAP);
  const { fig, svg } = figure(parent, { title: "Earth’s colour stripes", subtitle: "January to December", width: W, height: H });
  const defs = svg.append("defs");
  const barW = W - LEFT - RIGHT;

  const bars = stripes.map((s, i) => {
    const id = `stripe-${i}`;
    const grad = defs.append("linearGradient").attr("id", id).attr("x1", "0%").attr("x2", "100%");
    s.months.forEach((hex, m) => grad.append("stop").attr("offset", `${(m / (s.months.length - 1)) * 100}%`).attr("stop-color", hex));

    const y = TOP + i * (ROW + GAP);
    if (s.total && !stripes[i - 1]?.total) {
      svg.append("line").attr("x1", LEFT - 20).attr("x2", W - RIGHT).attr("y1", y - GAP / 2).attr("y2", y - GAP / 2)
        .attr("stroke", "#c9c3b8").attr("stroke-dasharray", "4 4");
    }
    svg.append("text").attr("class", s.total ? "row-label total" : "row-label").attr("x", LEFT - 14).attr("y", y + ROW / 2 + 4)
      .attr("text-anchor", "end").text(s.name);
    return svg.append("rect").attr("x", LEFT).attr("y", y).attr("height", ROW).attr("rx", 4).attr("width", barW).attr("fill", `url(#${id})`);
  });

  // bars grow in from the left, one after another, once the figure is on screen
  bars.forEach((b) => b.attr("width", 0));
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    bars.forEach((b, i) => b.transition().delay(i * STAGGER_MS).duration(GROW_MS).ease(easeCubicOut).attr("width", barW));
  }, { threshold: 0.2 });
  seen.observe(fig);
  return svg;
}
