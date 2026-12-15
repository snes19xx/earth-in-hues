import { easeCubicOut } from "d3";
import { pigmentFilter, stripeStroke } from "./brush.js";
import { figure } from "./frame.js";

const W = 720, LEFT = 104, RIGHT = 10, TOP = 4;
const PAINT_MS = 1100, STAGGER_MS = 90;

/** One painted stroke per surface, shading from January to December; totals below a dashed rule. */
export function stripesChart(parent, stripes, height) {
  const pitch = (height - TOP * 2) / stripes.length, width = pitch * 0.92;
  const { fig, svg } = figure(parent, { title: "Earth’s colour stripes", subtitle: "January to December", width: W, height });
  const defs = svg.append("defs");
  // June's edges, with far less erosion: a stripe's colour is data, so the pigment must stay dense
  pigmentFilter(defs, "stripe-pigment", { grainAmount: 0.06, blotchAmount: 0.04, roughness: 1.6, edgeFrequency: 0.02 });
  const x0 = LEFT, x1 = W - RIGHT;

  const reveals = stripes.map((s, i) => {
    const grad = defs.append("linearGradient").attr("id", `stripe-${i}`)
      .attr("gradientUnits", "userSpaceOnUse").attr("x1", x0).attr("x2", x1);
    s.months.forEach((hex, m) => grad.append("stop").attr("offset", `${(m / (s.months.length - 1)) * 100}%`).attr("stop-color", hex));

    const cy = TOP + (i + 0.5) * pitch;
    if (s.total && !stripes[i - 1]?.total) {
      svg.append("line").attr("x1", LEFT - 20).attr("x2", x1).attr("y1", cy - pitch / 2).attr("y2", cy - pitch / 2)
        .attr("stroke", "#c9c3b8").attr("stroke-dasharray", "4 4");
    }
    svg.append("text").attr("class", s.total ? "row-label total" : "row-label").attr("x", LEFT - 12).attr("y", cy + 4)
      .attr("text-anchor", "end").text(s.name);

    const reveal = defs.append("clipPath").attr("id", `paint-${i}`).append("rect")
      .attr("x", x0 - 8).attr("y", cy - pitch).attr("height", pitch * 2).attr("width", x1 - x0 + 16);
    const g = svg.append("g").attr("clip-path", `url(#paint-${i})`).append("g").attr("filter", "url(#stripe-pigment)");
    // opaque passes: their union gives the worked edge without thinning the colour
    for (const d of stripeStroke(x0, x1, cy, width, `stripe:${s.name}`)) g.append("path").attr("d", d).attr("fill", `url(#stripe-${i})`);
    return reveal;
  });

  // each stroke is painted left to right, one after another, once the figure is on screen
  reveals.forEach((r) => r.attr("width", 0));
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    reveals.forEach((r, i) => r.transition().delay(i * STAGGER_MS).duration(PAINT_MS).ease(easeCubicOut).attr("width", x1 - x0 + 16));
  }, { threshold: 0.2 });
  seen.observe(fig);
  return svg;
}
