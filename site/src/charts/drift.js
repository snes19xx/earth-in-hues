import { axisBottom, axisLeft, curveCatmullRom, easeLinear, line, scaleLinear, scalePoint } from "d3";
import { figure, gridLines, styleAxis } from "./frame.js";

const MONTHS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const W = 1100, H = 400;
const M = { top: 24, right: 170, bottom: 32, left: 44 };
const DRAW_MS = 1800, STAGGER_MS = 80, ROW_H = 19;

export function driftChart(parent, series) {
  const { fig, svg } = figure(parent, {
    title: "Seasonal colour drift from January",
    subtitle: "Euclidean RGB distance of each month’s mean colour from the January baseline",
    width: W,
    height: H,
  });
  const x = scalePoint().domain(MONTHS.map((_, i) => i)).range([M.left, W - M.right]);
  const y = scaleLinear().domain([0, Math.max(...series.flatMap((s) => s.values)) * 1.06]).nice().range([H - M.bottom, M.top]);

  // minor grid between the major values, then the majors, then one vertical line per month
  const major = y.ticks(5);
  const minor = y.ticks(25).filter((v) => !major.includes(v));
  svg.append("g").selectAll("line").data(minor).join("line").attr("x1", M.left).attr("x2", W - M.right)
    .attr("y1", (v) => y(v)).attr("y2", (v) => y(v)).attr("stroke", "#ece7de").attr("stroke-width", 0.7);
  gridLines(svg, y, 5, [M.left, W - M.right]);
  svg.append("g").selectAll("line").data(MONTHS.map((_, i) => i)).join("line").attr("x1", (i) => x(i)).attr("x2", (i) => x(i))
    .attr("y1", M.top).attr("y2", H - M.bottom).attr("stroke", "#ece7de").attr("stroke-width", 0.7);
  styleAxis(svg.append("g").attr("transform", `translate(0,${H - M.bottom})`).call(axisBottom(x).tickFormat((i) => MONTHS[i]).tickSize(4)));
  styleAxis(svg.append("g").attr("transform", `translate(${M.left},0)`).call(axisLeft(y).ticks(5).tickSize(4)));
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
  const lx = W - M.right + 18;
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
