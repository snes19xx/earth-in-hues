import { geoPath } from "d3";

const SQRT3 = Math.sqrt(3);
const SVG = "http://www.w3.org/2000/svg";

function svg(tag, attrs, parent) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  parent?.append(el);
  return el;
}

/**
 * The triangle lattice an Airocean net sits on: three rows of triangles with horizontal
 * edges, so the outline's height is three triangle heights and its top-left corner is a vertex.
 */
export function netLattice(projection) {
  const outline = { type: "Sphere" };
  const [[x0, y0], [, y1]] = geoPath(projection).bounds(outline);
  const h = (y1 - y0) / 3;
  const s = (2 * h) / SQRT3;
  let left = Infinity;
  geoPath(projection, {
    moveTo: (x, y) => { if (Math.abs(y - y0) < 1 && x < left) left = x; },
    lineTo: (x, y) => { if (Math.abs(y - y0) < 1 && x < left) left = x; },
    closePath() {},
    arc() {},
  })(outline);
  return { s, h, x: Number.isFinite(left) ? left : x0, y: y0, path: geoPath(projection)(outline) };
}

/** Line segments of the lattice across a box, as SVG path data. */
export function latticePath({ s, h, x, y }, [bx0, by0, bx1, by1]) {
  const parts = [];
  // rows strictly inside the box; rows on or past its edges ran across the page as stray rules
  for (let row = Math.ceil((by0 - y) / h); row <= Math.floor((by1 - y) / h); row++) {
    const yy = y + row * h;
    if (yy - by0 > 1 && by1 - yy > 1) parts.push(`M${bx0},${yy}H${bx1}`);
  }
  // lines at +-60 degrees through every vertex: x = x0 + k s +- (y - y0) / sqrt 3
  const span = (by1 - by0) / SQRT3;
  for (let k = Math.floor((bx0 - x - span) / s) - 1; k <= Math.ceil((bx1 - x + span) / s) + 1; k++) {
    const c = x + k * s;
    parts.push(`M${c + (by0 - y) / SQRT3},${by0}L${c + (by1 - y) / SQRT3},${by1}`);
    parts.push(`M${c - (by0 - y) / SQRT3},${by0}L${c - (by1 - y) / SQRT3},${by1}`);
  }
  return parts.join("");
}

/** A wireframe icosahedron seen face-on: solid front edges, dotted back edges. */
export function icosahedronIcon(size) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const v = [];
  for (const a of [-1, 1]) for (const b of [-phi, phi]) v.push([0, a, b], [a, b, 0], [b, 0, a]);
  // turn the (1, 1, 1) face normal toward the viewer
  const n = [1, 1, 1].map((c) => c / SQRT3);
  const up = [0, 1, 0];
  const right = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]];
  const rl = Math.hypot(...right);
  const r = right.map((c) => c / rl);
  const u = [n[1] * r[2] - n[2] * r[1], n[2] * r[0] - n[0] * r[2], n[0] * r[1] - n[1] * r[0]];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const p = v.map((q) => [dot(q, r), -dot(q, u), dot(q, n)]);
  const scale = size / 2 / Math.max(...p.map(([a, b]) => Math.hypot(a, b)));

  const el = svg("svg", { viewBox: `${-size / 2 - 2} ${-size / 2 - 2} ${size + 4} ${size + 4}`, width: size, height: size, class: "icosahedron" });
  for (let i = 0; i < v.length; i++) {
    for (let j = i + 1; j < v.length; j++) {
      if (Math.abs(Math.hypot(...v[i].map((c, k) => c - v[j][k])) - 2) > 1e-6) continue;
      const front = p[i][2] + p[j][2] > -1e-6;
      svg("line", {
        x1: p[i][0] * scale, y1: p[i][1] * scale, x2: p[j][0] * scale, y2: p[j][1] * scale,
        class: front ? "front" : "back",
      }, el);
    }
  }
  return el;
}

export { svg };
