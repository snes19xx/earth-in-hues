import { create, easeCubicOut } from "d3";
import { pigmentFilter, stripeStroke } from "./brush.js";
import { figure } from "./frame.js";

const LEFT = 104, RIGHT = 10, TOP = 4;
const PAINT_MS = 1100, STAGGER_MS = 90;
const PIGMENT = { grainAmount: 0.06, blotchAmount: 0.04, roughness: 1.6, edgeFrequency: 0.02 };

/**
 * Paint the strokes once, filter and all, into a bitmap. The pigment filter is too costly
 * to recompute on every frame of the reveal, so the reveal clips the bitmap instead.
 */
async function bake(paint, w, h, scale) {
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(paint.node())], { type: "image/svg+xml" }));
  const img = new Image();
  img.src = url;
  await img.decode();
  URL.revokeObjectURL(url);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((done) => canvas.toBlob(done));
  return URL.createObjectURL(blob);
}

/** One stroke in its own detached SVG, cropped to a band two rows tall around it. */
function strokeSvg(s, i, cy, pitch, width, x0, x1, W) {
  const top = cy - pitch, h = pitch * 2;
  // the viewBox keeps page coordinates, so the pigment noise lands where it did when drawn live
  const paint = create("svg").attr("xmlns", "http://www.w3.org/2000/svg")
    .attr("viewBox", `0 ${top} ${W} ${h}`).attr("width", W).attr("height", h);
  const defs = paint.append("defs");
  // June's edges, with far less erosion: a stripe's colour is data, so the pigment must stay dense
  pigmentFilter(defs, "stripe-pigment", PIGMENT);
  const grad = defs.append("linearGradient").attr("id", `stripe-${i}`)
    .attr("gradientUnits", "userSpaceOnUse").attr("x1", x0).attr("x2", x1);
  s.months.forEach((hex, m) => grad.append("stop").attr("offset", `${(m / (s.months.length - 1)) * 100}%`).attr("stop-color", hex));
  const g = paint.append("g").attr("filter", "url(#stripe-pigment)");
  // opaque passes: their union gives the worked edge without thinning the colour
  for (const d of stripeStroke(x0, x1, cy, width, `stripe:${s.name}`)) g.append("path").attr("d", d).attr("fill", `url(#stripe-${i})`);
  return { paint, top, h };
}

/**
 * One painted stroke per surface, shading from January to December; totals below a dashed rule.
 * after: a promise to wait for (another chart's animation), so only one chart animates at a time.
 */
export function stripesChart(parent, stripes, height, W = 720, after = Promise.resolve()) {
  const pitch = (height - TOP * 2) / stripes.length, width = pitch * 0.92;
  const { fig, svg } = figure(parent, { title: "Earth’s colour stripes", subtitle: "January to December", width: W, height });
  const defs = svg.append("defs");
  const x0 = LEFT, x1 = W - RIGHT;
  // enough pixels for the figure's drawn size on this screen
  const drawn = fig.querySelector("svg").getBoundingClientRect().width || W;
  const scale = Math.max(2, Math.ceil((devicePixelRatio * drawn) / W));

  const rows = stripes.map((s, i) => {
    const cy = TOP + (i + 0.5) * pitch;
    if (s.total && !stripes[i - 1]?.total) {
      svg.append("line").attr("x1", LEFT - 20).attr("x2", x1).attr("y1", cy - pitch / 2).attr("y2", cy - pitch / 2)
        .attr("stroke", "#c9c3b8").attr("stroke-dasharray", "4 4");
    }
    svg.append("text").attr("class", s.total ? "row-label total" : "row-label").attr("x", LEFT - 12).attr("y", cy + 4)
      .attr("text-anchor", "end").text(s.name);

    const reveal = defs.append("clipPath").attr("id", `paint-${i}`).append("rect")
      .attr("x", x0 - 8).attr("y", cy - pitch).attr("height", pitch * 2).attr("width", 0);
    const { paint, top, h } = strokeSvg(s, i, cy, pitch, width, x0, x1, W);
    const image = svg.append("image").attr("y", top).attr("width", W).attr("height", h)
      .attr("preserveAspectRatio", "none").attr("clip-path", `url(#paint-${i})`);
    const baked = bake(paint, W, h, scale).then((href) => image.attr("href", href));
    return { reveal, baked };
  });

  // each stroke is painted left to right, one after another, once the figure is on screen
  // and the chart before it has finished
  const seen = new IntersectionObserver(async (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    await Promise.all([after, ...rows.map((r) => r.baked)]);
    rows.forEach(({ reveal }, i) => reveal.transition().delay(i * STAGGER_MS).duration(PAINT_MS).ease(easeCubicOut).attr("width", x1 - x0 + 16));
  }, { threshold: 0.6 });
  seen.observe(fig);
  return svg;
}
