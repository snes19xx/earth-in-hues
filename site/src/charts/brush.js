// Painted strokes through the June engine's ribbon pen and pigment filter (vendored in ../vendor/june).
import { strokeOutlines } from "../vendor/june/pen/ribbon.js";

// June's pigment defaults (engine/looks/passes.js): wandering edges, blotchy coverage, paper specks
const PIGMENT = { roughness: 4, edgeFrequency: 0.035, grainFrequency: 0.75, grainAmount: 0.55, blotchFrequency: 0.012, blotchAmount: 0.35, seed: 4 };

// a quick bite in, a short lift out, a slight swell: ends taper, but January and December stay readable
const STRIPE_PROFILE = (t) => {
  const s = (v) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); };
  return s(t / 0.03) * s((1 - t) / 0.06) * (0.9 + 0.14 * Math.sin(Math.PI * t));
};

/** Outline polygons (one per pass) for a horizontal painted stroke, as SVG path data. */
export function stripeStroke(x0, x1, y, width, key) {
  const style = {
    width, profile: STRIPE_PROFILE, spacing: 2.5, smooth: "catmull",
    wobble: width * 0.07, wobbleScale: 120, widthNoise: 0.22, widthNoiseScale: 55, octaves: 4, passes: 2, passSpread: 0.8,
  };
  return strokeOutlines([[x0, y], [x1, y]], style, key).map(
    (poly) => `M${poly.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join("L")}Z`,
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
