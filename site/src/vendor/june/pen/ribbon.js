// Ported from reference/paintbrush/viz-stack/packages/paint (stroke, geometry, width, fill, dabs, rng).
// A mark is a filled outline whose width carries the expression; noise runs along arc length.
import { rng } from "../core/rng.js";

const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const smoothstep = (t) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const quintic = (t) => t * t * t * (t * (t * 6 - 15) + 10);

export function arcLength(pts) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

// drops repeats and non-finite points, which give NaN tangents
export function dedupe(pts, eps = 1e-9) {
  const out = [];
  for (const p of pts) {
    if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) continue;
    const last = out[out.length - 1];
    if (!last || dist(last, p) > eps) out.push(p);
  }
  return out;
}

// uniform arc-length spacing; noise on uneven spacing bunches and looks jagged
export function resampleEven(pts, spacing) {
  const src = dedupe(pts);
  if (src.length < 2 || spacing <= 0) return src;
  const out = [src[0]];
  let carry = 0;
  for (let i = 1; i < src.length; i++) {
    const a = src[i - 1], b = src[i], seg = dist(a, b);
    if (seg === 0) continue;
    let tr = spacing - carry;
    while (tr <= seg) {
      const t = tr / seg;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      tr += spacing;
    }
    carry = seg - (tr - spacing);
  }
  const last = src[src.length - 1];
  if (dist(out[out.length - 1], last) > spacing * 0.35) out.push(last);
  return out;
}

export function chaikinN(pts, iterations = 2, closed = false) {
  let cur = dedupe(pts);
  for (let it = 0; it < iterations; it++) {
    if (cur.length < 3) break;
    const next = closed ? [] : [cur[0]];
    const limit = closed ? cur.length : cur.length - 1;
    for (let i = 0; i < limit; i++) {
      const a = cur[i], b = cur[(i + 1) % cur.length];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    if (!closed) next.push(cur[cur.length - 1]);
    cur = next;
  }
  return cur;
}

const lerpT = (a, b, ta, tb, t) => {
  const span = tb - ta || 1e-6, w = (tb - t) / span, v = (t - ta) / span;
  return [a[0] * w + b[0] * v, a[1] * w + b[1] * v];
};

// centripetal Catmull-Rom; uniform knots cusp on uneven spacing and tear the ribbon
export function catmullRom(pts, per = 8, alpha = 0.5) {
  const p = dedupe(pts);
  if (p.length < 3) return p;
  // pad by reflection; a duplicated endpoint extrapolates the first segment off-canvas
  const head = [2 * p[0][0] - p[1][0], 2 * p[0][1] - p[1][1]];
  const n = p.length, tail = [2 * p[n - 1][0] - p[n - 2][0], 2 * p[n - 1][1] - p[n - 2][1]];
  const q = [head, ...p, tail], out = [];
  for (let i = 1; i < q.length - 2; i++) {
    const [p0, p1, p2, p3] = [q[i - 1], q[i], q[i + 1], q[i + 2]];
    const t1 = Math.pow(Math.max(dist(p0, p1), 1e-4), alpha);
    const t2 = t1 + Math.pow(Math.max(dist(p1, p2), 1e-4), alpha);
    const t3 = t2 + Math.pow(Math.max(dist(p2, p3), 1e-4), alpha);
    for (let s = 0; s < per; s++) {
      const t = t1 + ((t2 - t1) * s) / per;
      const a1 = lerpT(p0, p1, 0, t1, t), a2 = lerpT(p1, p2, t1, t2, t), a3 = lerpT(p2, p3, t2, t3, t);
      out.push(lerpT(lerpT(a1, a2, 0, t2, t), lerpT(a2, a3, t1, t3, t), t1, t2, t));
    }
  }
  out.push(p[n - 1]);
  return out;
}

export function normals(pts) {
  const n = pts.length, out = new Array(n);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    out[i] = [-ty / l, tx / l];
  }
  return out;
}

// up the left side, back down the right: the outline of a variable-width stroke
export function outline(spine, halfWidths) {
  const n = spine.length;
  if (n < 2) return [];
  const nm = normals(spine), left = new Array(n), right = new Array(n);
  for (let i = 0; i < n; i++) {
    const h = Math.max(0, halfWidths[i]);
    left[i] = [spine[i][0] + nm[i][0] * h, spine[i][1] + nm[i][1] * h];
    right[i] = [spine[i][0] - nm[i][0] * h, spine[i][1] - nm[i][1] * h];
  }
  return left.concat(right.reverse());
}

// smooth 1-D gradient noise in about [-1, 1]; pure in x for a given key
export function noise1D(key, lattice = 1024) {
  const r = rng(key), grad = new Float64Array(lattice);
  for (let i = 0; i < lattice; i++) grad[i] = r() * 2 - 1;
  return (x) => {
    const i0 = Math.floor(x), t = x - i0;
    const g0 = grad[((i0 % lattice) + lattice) % lattice], g1 = grad[(((i0 + 1) % lattice) + lattice) % lattice];
    const u = quintic(t);
    return g0 * t * (1 - u) + g1 * (t - 1) * u;
  };
}

export function fbm1D(key, octaves = 3, lacunarity = 2.1, gain = 0.5) {
  const layers = Array.from({ length: octaves }, (_, i) => noise1D(`${key}:${i}`));
  let norm = 0;
  for (let i = 0, a = 1; i < octaves; i++, a *= gain) norm += a;
  return (x) => {
    let sum = 0, amp = 1, freq = 1;
    for (let i = 0; i < octaves; i++) {
      sum += layers[i](x * freq) * amp;
      freq *= lacunarity;
      amp *= gain;
    }
    return sum / norm;
  };
}

// pressure along a stroke, t in [0, 1], as a width multiplier
export const PROFILES = {
  constant: () => 1,
  taper: (t) => smoothstep(t / 0.12) * smoothstep((1 - t) / 0.12),
  // pen nib: bites at once, lifts slowly
  nib: (t) => smoothstep(t / 0.04) * smoothstep((1 - t) / 0.3) * (1.15 - 0.3 * t),
  swell: (t) => 0.75 + 0.35 * Math.sin(Math.PI * t),
  // runs out of pigment
  dry: (t) => Math.max(0.12, 1.25 - 1.15 * t) * smoothstep(t / 0.03),
  brush: (t) => smoothstep(t / 0.18) * smoothstep((1 - t) / 0.22) * (0.85 + 0.25 * Math.sin(Math.PI * t)),
};

export const DEFAULT_STROKE = {
  width: 2.4, profile: "taper", spacing: 3, smooth: "catmull", wobble: 0.6, wobbleScale: 90,
  widthNoise: 0.25, widthNoiseScale: 45, octaves: 3, passes: 1, passSpread: 0.9,
};

function spine(pts, st) {
  const base = resampleEven(pts, st.spacing);
  if (base.length < 2) return base;
  const smooth = st.smooth === "catmull" ? catmullRom(base, 6) : st.smooth === "chaikin" ? chaikinN(base, 2) : base;
  // smoothing moves vertices; resample so the noise frequency stays constant
  return resampleEven(smooth, st.spacing);
}

// outline polygons for one stroke, one per pass; key names the mark, step boils it
export function strokeOutlines(pts, style = {}, key = "stroke", step = 0) {
  const st = { ...DEFAULT_STROKE, ...style };
  const sp = spine(pts, st);
  if (sp.length < 2) return [];
  const profile = typeof st.profile === "function" ? st.profile : PROFILES[st.profile];
  const total = arcLength(sp) || 1, nm = normals(sp), seed = `${key}:${step}`, out = [];
  for (let pass = 0; pass < Math.max(1, st.passes); pass++) {
    const wander = fbm1D(`${seed}:w:${pass}`, st.octaves);
    const swell = fbm1D(`${seed}:s:${pass}`, Math.max(1, st.octaves - 1));
    const shift = pass === 0 ? 0 : (pass % 2 === 0 ? 1 : -1) * st.wobble * st.passSpread;
    const moved = new Array(sp.length), half = new Array(sp.length);
    for (let i = 0; i < sp.length; i++) {
      const along = (i * total) / (sp.length - 1), t = i / (sp.length - 1);
      const off = wander(along / st.wobbleScale) * st.wobble + shift;
      moved[i] = [sp[i][0] + nm[i][0] * off, sp[i][1] + nm[i][1] * off];
      half[i] = Math.max(0, (st.width * profile(t) * (1 + swell(along / st.widthNoiseScale) * st.widthNoise)) / 2);
    }
    out.push(outline(moved, half));
  }
  return out;
}

// a painted stroke: overlaid passes share the alpha so a worked mark does not go opaque
export function brush(s, pts, style, key, step, { color, alpha = 1 }) {
  const polys = strokeOutlines(pts, style, key, step);
  const a = polys.length > 1 ? alpha / Math.sqrt(polys.length) : alpha;
  for (const p of polys) s.ribbon(p, color, a);
}

// a closed ring painted flat, with no ends to taper
export function brushRing(s, ring, style, key, step, o) {
  brush(s, ring.length > 1 ? [...ring, ring[0], ring[1]] : ring, { profile: "constant", ...style }, key, step, o);
}

export const DEFAULT_WASH = { edgeWobble: 2.2, edgeScale: 70, spacing: 4 };

// a ring displaced along its normals so the filled edge reads as torn paper
export function washOutline(ring, style = {}, key = "wash", step = 0) {
  const st = { ...DEFAULT_WASH, ...style };
  const base = resampleEven([...ring, ring[0]], st.spacing);
  if (base.length < 4) return base;
  const nm = normals(base), wander = fbm1D(`${key}:${step}:wash`, 3), out = new Array(base.length);
  for (let i = 0; i < base.length; i++) {
    const t = i / (base.length - 1);
    // blend back to the start so the seam does not step
    const off = (wander((i * st.spacing) / st.edgeScale) * (1 - t) + wander(0) * t) * st.edgeWobble;
    out[i] = [base[i][0] + nm[i][0] * off, base[i][1] + nm[i][1] * off];
  }
  return catmullRom(out, 3);
}

export function wash(s, rings, style, key, step, { color, alpha = 1 }) {
  s.fill(rings.map((r, i) => washOutline(r, style, `${key}:${i}`, step)), color, alpha);
}

// parallel segments clipped to rings (even-odd), for interior brush texture
export function hatchLines(rings, spacing, angleDeg, key = "hatch") {
  if (spacing <= 0 || !rings.length) return [];
  const a = (angleDeg * Math.PI) / 180, c = Math.cos(-a), sn = Math.sin(-a);
  const rot = ([x, y]) => [x * c - y * sn, x * sn + y * c];
  const unrot = ([x, y]) => [x * c + y * sn, -x * sn + y * c];
  const edges = [];
  let y0 = Infinity, y1 = -Infinity;
  for (const ring of rings) {
    const r = ring.map(rot);
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length];
      if (p[1] !== q[1]) edges.push([p, q]);
      y0 = Math.min(y0, p[1]);
      y1 = Math.max(y1, p[1]);
    }
  }
  if (!edges.length) return [];
  // jitter each row so it does not read as a printed screen
  const jitter = fbm1D(`${key}:rows`, 2), out = [];
  for (let y = y0 + spacing * 0.5, row = 0; y < y1; y += spacing, row++) {
    const yj = y + jitter(row * 0.7) * spacing * 0.35, xs = [];
    for (const [p, q] of edges) {
      if (yj < Math.min(p[1], q[1]) || yj >= Math.max(p[1], q[1])) continue;
      xs.push(p[0] + ((yj - p[1]) / (q[1] - p[1])) * (q[0] - p[0]));
    }
    xs.sort((m, n) => m - n);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      if (xs[i + 1] - xs[i] >= spacing * 0.4) out.push([unrot([xs[i], yj]), unrot([xs[i + 1], yj])]);
    }
  }
  return out;
}

export const DEFAULT_DAB = { length: 5.5, width: 2.2, angle: -28, angleJitter: 26, lengthJitter: 0.45, curve: 0.18, steps: 7 };

// full through the middle, soft at both ends, as a round brush lands and lifts
const belly = (t) => smoothstep(t / 0.3) * smoothstep((1 - t) / 0.3);

export function dabOutline(x, y, st, r) {
  const ang = ((st.angle + (r() * 2 - 1) * st.angleJitter) * Math.PI) / 180;
  const len = st.length * (1 + (r() * 2 - 1) * st.lengthJitter), wid = st.width * (0.75 + r() * 0.5);
  const bow = (r() * 2 - 1) * st.curve * len, dx = Math.cos(ang), dy = Math.sin(ang);
  const n = Math.max(3, st.steps), left = [], right = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), sAlong = (t - 0.5) * len, off = Math.sin(Math.PI * t) * bow;
    const cx = x + dx * sAlong - dy * off, cy = y + dy * sAlong + dx * off, h = (wid * belly(t)) / 2;
    left.push([cx - dy * h, cy + dx * h]);
    right.push([cx + dy * h, cy - dx * h]);
  }
  return left.concat(right.reverse());
}

// a field of brush ticks, one fill per colour; points are [x, y, colour]
export function dabs(s, points, style, key, step, { alpha = 1 } = {}) {
  const st = { ...DEFAULT_DAB, ...style }, r = rng(key, step), by = new Map();
  for (const [x, y, color] of points) {
    const d = dabOutline(x, y, st, r);
    if (!by.has(color)) by.set(color, []);
    by.get(color).push(d);
  }
  // nonzero within a colour: ticks overlap without punching holes
  for (const [color, list] of by) for (const d of list) s.ribbon(d, color, alpha);
}
