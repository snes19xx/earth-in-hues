// Painted strokes through the June engine's ribbon pen and pigment filter (vendored in ../vendor/june).
import { strokeOutlines } from "../vendor/june/pen/ribbon.js";

// June's pigment defaults (engine/looks/passes.js): wandering edges, blotchy coverage, paper specks
const PIGMENT = { roughness: 4, edgeFrequency: 0.035, grainFrequency: 0.75, grainAmount: 0.55, blotchFrequency: 0.012, blotchAmount: 0.35, seed: 4 };

// full width end to end; the ends get their own rounded caps below
const STRIPE_PROFILE = (t) => 0.94 + 0.1 * Math.sin(Math.PI * t);

/**
 * Close a ribbon (left side out, right side back) with blunt, slightly irregular rounded caps,
 * so a stroke ends the way a loaded flat brush lifts off, not in a point.
 */
function capped(poly, key) {
  const n = poly.length / 2, left = poly.slice(0, n), right = poly.slice(n).reverse();
  const seed = [...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const jitter = (k) => { const f = Math.sin((seed % 997) * 0.37 + k * 12.9898) * 43758.5453; return f - Math.floor(f) - 0.5; };
  const cap = (a, b, outward, k0) => {
    const cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2, half = Math.hypot(b[0] - a[0], b[1] - a[1]) / 2;
    const ux = (a[0] - cx) / (half || 1), uy = (a[1] - cy) / (half || 1);
    const pts = [];
    for (let k = 1; k < 8; k++) {
      const th = (Math.PI * k) / 8, depth = half * 0.42 * (1 + 0.35 * jitter(k0 + k));
      pts.push([cx + ux * half * Math.cos(th) + outward[0] * depth * Math.sin(th), cy + uy * half * Math.cos(th) + outward[1] * depth * Math.sin(th)]);
    }
    return pts;
  };
  const dir = (p, q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; return [(q[0] - p[0]) / l, (q[1] - p[1]) / l]; };
  const endOut = dir(left[n - 2], left[n - 1]), startOut = dir(left[1], left[0]);
  return [...left, ...cap(left[n - 1], right[n - 1], endOut, 0), ...right.slice().reverse(), ...cap(right[0], left[0], startOut, 20)];
}

/** Outline polygons (one per pass) for a horizontal painted stroke, as SVG path data. */
export function stripeStroke(x0, x1, y, width, key) {
  // one loaded pass: long, lazy waves in the spine and width, so neighbouring strokes leave thin, wavering gaps
  const style = {
    width, profile: STRIPE_PROFILE, spacing: 2.5, smooth: "catmull",
    wobble: width * 0.16, wobbleScale: 170, widthNoise: 0.22, widthNoiseScale: 70, octaves: 3, passes: 1,
  };
  return strokeOutlines([[x0, y], [x1, y]], style, key).map(
    (poly) => `M${capped(poly, key).map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join("L")}Z`,
  );
}

/** June's pigment pass as an SVG filter, added to defs. */
export function pigmentFilter(defs, id, opts = {}) {
  const o = { ...PIGMENT, ...opts };
  const erode = (a) => `0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 ${-a} 0 0 0 1`;
  defs.node().insertAdjacentHTML("beforeend",
    `<filter id="${id}" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">` +
    `<feTurbulence type="fractalNoise" baseFrequency="${o.edgeFrequency}" numOctaves="2" seed="${o.seed}" result="warp"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="warp" scale="${o.roughness}" xChannelSelector="R" yChannelSelector="G" result="rough"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="${o.blotchFrequency}" numOctaves="1" seed="${o.seed + 17}" result="blotch"/>` +
    `<feColorMatrix in="blotch" type="matrix" values="${erode(o.blotchAmount)}" result="blotchA"/>` +
    `<feComposite in="rough" in2="blotchA" operator="in" result="mottled"/>` +
    `<feTurbulence type="fractalNoise" baseFrequency="${o.grainFrequency}" numOctaves="2" seed="${o.seed + 43}" result="specks"/>` +
    `<feColorMatrix in="specks" type="matrix" values="${erode(o.grainAmount)}" result="speckA"/>` +
    `<feComposite in="mottled" in2="speckA" operator="in"/></filter>`);
}

