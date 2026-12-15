// Port of earthhues/atmosphere.py, aerosols.spectral_depth and clouds.cloud_albedo.
// The shader mirrors this file; tests/fixtures/parity.json pins both to the Python model.

export const BAND_WAVELENGTHS_UM = [0.645, 0.555, 0.469];
export const SCALE_HEIGHT_M = 8500;
export const AXIAL_TILT_DEG = 23.44;
export const MID_MONTH_DOY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349];
export const MIN_COS_ZENITH = 0.05;
export const TWILIGHT_COS = [-0.05, 0.1];
export const CLOUD_ASYMMETRY = 0.85;
export const CLOUD_OPTICAL_THICKNESS = 7.5;
export const REFERENCE_UM = 0.55;

const rad = (d) => (d * Math.PI) / 180;

export function rayleighDepth(w) {
  return 0.008569 * w ** -4 * (1 + 0.0113 * w ** -2 + 0.00013 * w ** -4);
}

export function opticalDepth(demM) {
  const thinning = Math.exp(-Math.max(demM, 0) / SCALE_HEIGHT_M);
  return BAND_WAVELENGTHS_UM.map((w) => rayleighDepth(w) * thinning);
}

export function solarDeclination(month) {
  return AXIAL_TILT_DEG * Math.sin(rad((360 / 365) * (MID_MONTH_DOY[month] - 81)));
}

export function cosSolarZenith(lat, month) {
  return Math.min(1, Math.max(MIN_COS_ZENITH, Math.cos(rad(lat - solarDeclination(month)))));
}

/** 1 where the noon sun is up, 0 in polar night, a smooth twilight between. */
export function daylight(lat, month) {
  const c = Math.cos(rad(lat - solarDeclination(month)));
  const t = Math.min(1, Math.max(0, (c - TWILIGHT_COS[0]) / (TWILIGHT_COS[1] - TWILIGHT_COS[0])));
  return t * t * (3 - 2 * t);
}

/** Single scattering by a uniform layer of any depth; finite as the sun nears the horizon. */
export function singleScattering(tau, phase, mu, muView = 1, ssa = 1) {
  return ((ssa * phase) / (4 * (mu + muView))) * (1 - Math.exp(-tau * (1 / mu + 1 / muView)));
}

const pathReflectance = (tau, mu) => singleScattering(tau, 0.75 * (1 + mu * mu), mu);
const transmittance = (tau, mu) => Math.exp(-tau / (2 * mu));
const sphericalAlbedo = (tau) => tau / (tau + 2);

export function topOfAtmosphere(surface, tau, mu) {
  return surface.map((s, i) => {
    const coupled = s / (1 - sphericalAlbedo(tau[i]) * s);
    return pathReflectance(tau[i], mu) + transmittance(tau[i], 1) * transmittance(tau[i], mu) * coupled;
  });
}

export function henyeyGreenstein(cosAngle, g) {
  return (1 - g * g) / (1 + g * g - 2 * g * cosAngle) ** 1.5;
}

export function withAerosol(surface, tau, mu, tauA, ssa, g) {
  const phase = henyeyGreenstein(-mu, g);
  return surface.map((s, i) => {
    const coupled = s / (1 - sphericalAlbedo(tau[i]) * s);
    const aerosolPath = singleScattering(tauA[i], phase, mu, 1, ssa);
    const dimming = Math.exp(-tauA[i] * (1 - (ssa * (1 + g)) / 2) * (1 / mu + 1));
    return pathReflectance(tau[i], mu) + aerosolPath + transmittance(tau[i], 1) * transmittance(tau[i], mu) * coupled * dimming;
  });
}

export function spectralDepth(tau550, angstrom) {
  return BAND_WAVELENGTHS_UM.map((w) => (w / REFERENCE_UM) ** -angstrom * tau550);
}

export function cloudAlbedo(thickness = CLOUD_OPTICAL_THICKNESS) {
  const reduced = (1 - CLOUD_ASYMMETRY) * thickness;
  return reduced / (1 + reduced);
}

export function addClouds(rgb, fraction, albedo = cloudAlbedo()) {
  return rgb.map((v) => fraction * albedo + (1 - fraction) * v);
}

export function pixel(s) {
  const tau = opticalDepth(s.dem);
  const mu = cosSolarZenith(s.lat, s.month);
  const lit = daylight(s.lat, s.month);
  const clear = withAerosol(s.surface, tau, mu, spectralDepth(s.aod, s.angstrom), s.ssa, s.g);
  return {
    surface: s.surface,
    atmosphere: clear.map((v, i) => s.surface[i] + (v - s.surface[i]) * lit),
    space: addClouds(clear, s.cloud).map((v, i) => s.surface[i] + (v - s.surface[i]) * lit),
  };
}
