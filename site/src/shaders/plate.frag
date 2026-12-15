#version 300 es
// Colours one map pixel: find its lon/lat, read the world's surface, add Rayleigh air,
// aerosol and clouds. Mirrors src/lib/atmosphere.js, which mirrors the Python model.
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;

in vec2 v_uv;
out vec4 outColor;

// 0 lookup texture, 1 orthographic disk, 2 direct samples (tests), 3 raw lookup texel (tests)
uniform int u_mode;
uniform sampler2D u_lookup;
uniform vec2 u_centre;          // disk centre, radians
uniform sampler2DArray u_surface; // 12 months, sRGB bytes
uniform sampler2DArray u_clouds;  // today's cloud fraction, 12 months
uniform sampler2DArray u_aod;     // today's 550 nm AOD, 12 months, 0-1
uniform sampler2D u_elevation;    // metres + 11000 packed in RGB
uniform sampler2D u_types;        // today's Angstrom, SSA, g packed in RGB
uniform sampler2D u_zonal;        // world cloud fraction and AOD per (band, month)
uniform sampler2D u_direct;       // test samples, three rows of RGBA32F
uniform sampler2D u_snow;         // simulated snow cover per (band, month) in .r, 0 without a simulation
uniform vec3 u_snowColour;        // linear reflectance of today's snow and ice
uniform int u_month;
uniform int u_level;   // 0 paint, 1 coupled, 2 climate
uniform int u_view;    // 0 surface, 1 surface and air, 2 surface, air and clouds
uniform bool u_today;
uniform bool u_flatDem;
uniform bool u_clean;
uniform ivec2 u_panels;   // grid of month panels, (0, 0) for a single map
uniform bool u_ghost;
uniform bool u_linearOut;
uniform vec3 u_type;   // Angstrom, SSA, g for a borrowed world
uniform float u_cloudAlbedo;
uniform vec3 u_paper;  // linear

const float PI = 3.141592653589793;
const vec3 BAND = vec3(0.645, 0.555, 0.469);
const float SCALE_HEIGHT_M = 8500.0;
const float AXIAL_TILT_DEG = 23.44;
// the maps are drawn as if the sun were at least 17 degrees up
const float MIN_COS_ZENITH = 0.29237170;
const float DOY[12] = float[12](15.0, 46.0, 74.0, 105.0, 135.0, 166.0, 196.0, 227.0, 258.0, 288.0, 319.0, 349.0);
const int BANDS = 90;
const float BAND_DEG = 2.0;

vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(0.04045, c));
}

vec3 linearToSrgb(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 rayleighDepth(vec3 w) {
  return 0.008569 * pow(w, vec3(-4.0)) * (1.0 + 0.0113 * pow(w, vec3(-2.0)) + 0.00013 * pow(w, vec3(-4.0)));
}

vec3 opticalDepth(float dem) {
  return rayleighDepth(BAND) * exp(-max(dem, 0.0) / SCALE_HEIGHT_M);
}

float noonCos(float lat, int month) {
  float decl = AXIAL_TILT_DEG * sin(radians(360.0 / 365.0 * (DOY[month] - 81.0)));
  return cos(radians(lat - decl));
}

float cosSolarZenith(float lat, int month) {
  return clamp(noonCos(lat, month), MIN_COS_ZENITH, 1.0);
}

// single scattering by a uniform layer of any depth; finite as the sun nears the horizon
vec3 singleScattering(vec3 tau, float phase, float mu, float muv, float ssa) {
  return ssa * phase / (4.0 * (mu + muv)) * (1.0 - exp(-tau * (1.0 / mu + 1.0 / muv)));
}

float henyeyGreenstein(float cosAngle, float g) {
  return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * cosAngle, 1.5);
}

// mu_v is 1 for a nadir view; the disks pass cos of the angle from the disk centre
vec3 withAerosol(vec3 s, vec3 tau, float mu, float muv, vec3 tauA, float ssa, float g) {
  vec3 path = singleScattering(tau, 0.75 * (1.0 + mu * mu), mu, muv, 1.0);
  vec3 up = exp(-tau / (2.0 * muv));
  vec3 down = exp(-tau / (2.0 * mu));
  vec3 coupled = s / (1.0 - tau / (tau + 2.0) * s);
  vec3 aerosolPath = singleScattering(tauA, henyeyGreenstein(-mu, g), mu, muv, ssa);
  vec3 dimming = exp(-tauA * (1.0 - ssa * (1.0 + g) / 2.0) * (1.0 / mu + 1.0 / muv));
  return path + aerosolPath + up * down * coupled * dimming;
}

vec3 spectralDepth(float tau550, float angstrom) {
  return pow(BAND / 0.55, vec3(-angstrom)) * tau550;
}

vec4 finish(vec3 linear) {
  return vec4(u_linearOut ? linear : linearToSrgb(linear), 1.0);
}

int byteAt(float v) { return int(v * 255.0 + 0.5); }

float elevationAt(vec2 uv) {
  ivec2 size = textureSize(u_elevation, 0);
  ivec2 p = ivec2(clamp(uv, 0.0, 0.99999) * vec2(size));
  vec4 t = texelFetch(u_elevation, p, 0);
  return float(byteAt(t.r) * 65536 + byteAt(t.g) * 256 + byteAt(t.b)) - 11000.0;
}

void direct() {
  int i = int(gl_FragCoord.x);
  vec4 a = texelFetch(u_direct, ivec2(i, 0), 0);
  vec4 b = texelFetch(u_direct, ivec2(i, 1), 0);
  vec4 c = texelFetch(u_direct, ivec2(i, 2), 0);
  int month = int(b.y + 0.5);
  float mu = cosSolarZenith(b.x, month);
  vec3 atm = withAerosol(a.rgb, opticalDepth(a.w), mu, 1.0, spectralDepth(b.w, c.x), c.y, c.z);
  vec3 space = b.z * u_cloudAlbedo + (1.0 - b.z) * atm;
  outColor = vec4(u_view == 1 ? atm : space, 1.0);
}

void main() {
  if (u_mode == 2) { direct(); return; }

  float lon, lat;
  float muv = 1.0;
  if (u_mode == 1) {
    vec2 xy = vec2(v_uv.x * 2.0 - 1.0, 1.0 - v_uv.y * 2.0);
    float rho = length(xy);
    if (rho > 1.0) { outColor = vec4(0.0); return; }
    float c = asin(rho);
    float phi0 = u_centre.y;
    lat = degrees(asin(cos(c) * sin(phi0) + (rho > 0.0 ? xy.y * sin(c) * cos(phi0) / rho : 0.0)));
    lon = degrees(u_centre.x + atan(xy.x * sin(c), rho * cos(c) * cos(phi0) - xy.y * sin(c) * sin(phi0)));
    lon = mod(lon + 180.0, 360.0) - 180.0;
    muv = max(cos(c), MIN_COS_ZENITH);
  } else {
    ivec2 size = textureSize(u_lookup, 0);
    vec4 t = texelFetch(u_lookup, ivec2(v_uv * vec2(size)), 0);
    if (u_mode == 3) { outColor = t; return; }
    int lonCode = byteAt(t.r) * 256 + byteAt(t.g);
    if (lonCode == 65535) { outColor = vec4(0.0); return; }
    int latCode = byteAt(t.b) * 256 + byteAt(t.a);
    lon = float(lonCode) / 65534.0 * 360.0 - 180.0;
    lat = float(latCode) / 65534.0 * 180.0 - 90.0;
  }

  int month = u_month;
  if (u_panels.x > 0) {
    ivec2 cell = ivec2(v_uv * vec2(u_panels));
    month = clamp(cell.y * u_panels.x + cell.x, 0, 11);
  }
  vec2 uv = vec2((lon + 180.0) / 360.0, (90.0 - lat) / 180.0);
  vec3 surface = srgbToLinear(texture(u_surface, vec3(uv, float(month))).rgb);
  if (!u_today && u_level == 2) {
    int snowBand = clamp(int(floor((lat + 90.0) / BAND_DEG)), 0, BANDS - 1);
    surface = mix(surface, u_snowColour, texelFetch(u_snow, ivec2(snowBand, month), 0).r);
  }
  if (u_view == 0) { outColor = finish(surface); return; }

  float dem = u_flatDem ? 0.0 : elevationAt(uv);
  float mu = cosSolarZenith(lat, month);
  float cloud;
  float tau550 = 0.0;
  vec3 type = vec3(1.0, 1.0, 0.7);
  if (u_today || u_level == 0) {
    cloud = texture(u_clouds, vec3(uv, float(month))).r;
    if (u_today && u_level >= 1) {
      tau550 = texture(u_aod, vec3(uv, float(month))).r;
      vec3 packed = texture(u_types, uv).rgb;
      type = vec3(packed.r * 2.5, 0.8 + packed.g * 0.2, 0.5 + packed.b * 0.4);
    }
  } else {
    int band = clamp(int(floor((lat + 90.0) / BAND_DEG)), 0, BANDS - 1);
    vec4 z = texelFetch(u_zonal, ivec2(band, month), 0);
    // the world's band cloud amount, drawn with today's cloud pattern rescaled to that mean
    float pattern = texture(u_clouds, vec3(uv, float(month))).r;
    // climate: today's clouds times the simulated ratio; coupled: rescaled to the borrowed band mean
    cloud = u_level == 2 ? clamp(pattern * z.a, 0.0, 1.0) : clamp(pattern * z.r / max(z.b, 0.02), 0.0, 1.0);
    tau550 = u_clean ? 0.0 : z.g;
    type = u_type;
  }

  vec3 atm = withAerosol(surface, opticalDepth(dem), mu, muv, spectralDepth(tau550, type.x), type.y, type.z);
  vec3 colour = u_view == 1 ? atm : cloud * u_cloudAlbedo + (1.0 - cloud) * atm;

  if (u_ghost) {
    vec2 step = 1.0 / vec2(textureSize(u_elevation, 0));
    bool land = elevationAt(uv) >= 0.0;
    bool edge = (elevationAt(uv + vec2(step.x, 0.0)) >= 0.0) != land || (elevationAt(uv + vec2(0.0, step.y)) >= 0.0) != land;
    if (edge) colour = mix(colour, u_paper, 0.55);
  }
  outColor = finish(colour);
}
