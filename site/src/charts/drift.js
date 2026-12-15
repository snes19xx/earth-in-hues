import { axisBottom, axisLeft, curveCatmullRom, easeLinear, line, scaleLinear, scalePoint } from "d3";
import { figure, styleAxis } from "./frame.js";

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const W = 720;
const M = { top: 24, right: 140, bottom: 32, left: 42 };
const DRAW_MS = 1800, STAGGER_MS = 80, ROW_H = 21;
// a major step of about a tenth of the range: twice the square cells, so the chart stands taller
const STEPS = 10;

// square grid: one month across equals one major step up, halves both ways for the minor grid
function layout(series) {
  const plotW = W - M.left - M.right, cell = plotW / 11;
  const peak = Math.max(...series.flatMap((s) => s.values));
  const ticks = scaleLinear().domain([0, peak]).nice(STEPS).ticks(STEPS);
  const major = ticks[1] - ticks[0];
  const top = Math.ceil(peak / major) * major;
  return { major, top, H: M.top + (top / major) * cell + M.bottom };
}

/** Height of the drift chart for these series, so a neighbour can match it. */
export const driftHeight = (series) => layout(series).H;

export function driftChart(parent, series) {
  const { major, top, H } = layout(series);

  const { fig, svg } = figure(parent, {
    title: "Seasonal colour drift from January",
    subtitle: "Euclidean RGB distance of each month’s mean colour from the January baseline",
    width: W,
    height: H,
  });
  const x = scalePoint().domain(MONTHS.map((_, i) => i)).range([M.left, W - M.right]);
  const y = scaleLinear().domain([0, top]).range([H - M.bottom, M.top]);
  const right = W - M.right, bottom = H - M.bottom;

  const g = svg.append("g").attr("class", "grid");
  for (let v = major / 2; v < top; v += major) {
    g.append("line").attr("x1", M.left).attr("x2", right).attr("y1", y(v)).attr("y2", y(v)).attr("stroke", "#efeae2").attr("stroke-width", 0.7);
  }
  for (let i = 0; i < 11; i++) {
    const xm = (x(i) + x(i + 1)) / 2;
    g.append("line").attr("x1", xm).attr("x2", xm).attr("y1", M.top).attr("y2", bottom).attr("stroke", "#efeae2").attr("stroke-width", 0.7);
  }
  for (let v = major; v <= top; v += major) {
    g.append("line").attr("x1", M.left).attr("x2", right).attr("y1", y(v)).attr("y2", y(v)).attr("stroke", "#ddd6ca");
  }
  for (let i = 1; i < 12; i++) {
    g.append("line").attr("x1", x(i)).attr("x2", x(i)).attr("y1", M.top).attr("y2", bottom).attr("stroke", "#ddd6ca");
  }
  styleAxis(svg.append("g").attr("transform", `translate(0,${bottom})`).call(axisBottom(x).tickFormat((i) => MONTHS[i]).tickSize(4)));
  // label every other major line so the axis stays readable
  styleAxis(svg.append("g").attr("transform", `translate(${M.left},0)`).call(axisLeft(y).tickValues(Array.from({ length: top / major + 1 }, (_, k) => k * major).filter((_, k) => k % 2 === 0)).tickSize(4)));
  svg.append("text").attr("class", "unit").attr("x", M.left).attr("y", M.top - 10).text("distance in sRGB (0–255)");

  const path = line().x((_, i) => x(i)).y((v) => y(v)).curve(curveCatmullRom.alpha(0.5));
  const lines = series.map((s) => {
    const p = svg.append("path").attr("d", path(s.values)).attr("fill", "none")
      .attr("stroke", s.hex).attr("stroke-width", 1.8).attr("opacity", 0.85);
    const dots = s.values.map((v, i) => {
      const c = svg.append("circle").attr("cx", x(i)).attr("cy", y(v)).attr("r", 3).attr("fill", s.hex).attr("opacity", 0.75);
      c.append("title").text(`${s.name}, ${MONTH_NAMES[i]}: ${v.toFixed(1)}`);
      return c;
    });
    return { p, dots };
  });

  // legend, in its own column to the right of the plot
  const lx = W - M.right + 14;
  series.forEach((s, i) => {
    const ly = M.top + 6 + i * ROW_H;
    svg.append("line").attr("x1", lx).attr("x2", lx + 16).attr("y1", ly).attr("y2", ly).attr("stroke", s.hex).attr("stroke-width", 1.8);
    svg.append("circle").attr("cx", lx + 8).attr("cy", ly).attr("r", 2.5).attr("fill", s.hex);
    svg.append("text").attr("class", "end-label").attr("x", lx + 24).attr("y", ly + 4).text(s.name);
  });

  // each line draws itself in, staggered, once the chart is on screen; its dots appear as it passes
  const play = () => lines.forEach(({ p, dots }, di) => {
    const len = p.node().getTotalLength();
    p.attr("stroke-dasharray", `${len} ${len}`).attr("stroke-dashoffset", len)
      .transition().delay(di * STAGGER_MS).duration(DRAW_MS).ease(easeLinear).attr("stroke-dashoffset", 0);
    dots.forEach((c, i) => c.attr("opacity", 0).transition()
      .delay(di * STAGGER_MS + (i / (dots.length - 1)) * DRAW_MS).duration(260).attr("opacity", 0.75));
  });
  const seen = new IntersectionObserver((entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    seen.disconnect();
    play();
  }, { threshold: 0.3 });
  seen.observe(fig);
  return svg;
}
