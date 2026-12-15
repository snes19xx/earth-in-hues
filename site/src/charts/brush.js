// Painted strokes through the June engine's ribbon pen and pigment filter (vendored in ../vendor/june).
import { strokeOutlines } from "../vendor/june/pen/ribbon.js";

// June's pigment defaults (engine/looks/passes.js): wandering edges, blotchy coverage, paper specks
const PIGMENT = { roughness: 4, edgeFrequency: 0.035, grainFrequency: 0.75, grainAmount: 0.55, blotchFrequency: 0.012, blotchAmount: 0.35, seed: 4 };

// blunt ends: the brush lands and lifts at most of its width, so the tips are ragged, not pointed
const STRIPE_PROFILE = (t) => {
  const s = (v) => { const c = Math.min(1, Math.max(0, v)); return c * c * (3 - 2 * c); };
  return (0.62 + 0.38 * s(t / 0.04)) * (0.7 + 0.3 * s((1 - t) / 0.05)) * (0.92 + 0.12 * Math.sin(Math.PI * t));
};

/** Outline polygons (one per pass) for a horizontal painted stroke, as SVG path data. */
export function stripeStroke(x0, x1, y, width, key) {
  // one loaded pass: long, lazy waves in the spine and width, so neighbouring strokes leave thin, wavering gaps
  const style = {
    width, profile: STRIPE_PROFILE, spacing: 2.5, smooth: "catmull",
    wobble: width * 0.16, wobbleScale: 170, widthNoise: 0.22, widthNoiseScale: 70, octaves: 3, passes: 1,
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

