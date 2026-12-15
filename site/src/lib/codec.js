// Decoders for the packed rasters written by earthhues/lookups.py and export.py.

export const OFF_MAP = 65535;
export const STEPS = 65534;
export const ELEVATION_OFFSET_M = 11000;

export function encodeLookup(lon, lat) {
  const a = Math.round(((lon + 180) / 360) * STEPS);
  const b = Math.round(((lat + 90) / 180) * STEPS);
  return [a >> 8, a & 255, b >> 8, b & 255];
}

export function decodeLookup(r, g, b, a) {
  const lon = (r << 8) | g;
  if (lon === OFF_MAP) return null;
  const lat = (b << 8) | a;
  return [(lon / STEPS) * 360 - 180, (lat / STEPS) * 180 - 90];
}

export function unpackElevation(r, g, b) {
  return ((r << 16) | (g << 8) | b) - ELEVATION_OFFSET_M;
}

export function decodeUnit(byte, low, high) {
  return low + (byte / 255) * (high - low);
}

export function srgbToLinear(v) {
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

export function linearToSrgb(v) {
  const c = Math.min(1, Math.max(0, v));
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055;
}
