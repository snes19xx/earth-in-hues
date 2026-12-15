"""Web assets for the site: world textures, cloud and elevation rasters, tables and numbers."""

import json
from fractions import Fraction
from pathlib import Path

import numpy as np
from PIL import Image

from .aerosols import AEROSOL_TYPES, WORLD_AEROSOL, aod_climatology
from .clouds import monthly_climatology
from .colorspace import linear_to_srgb
from .extract import read_month
from .masks import build_masks
from .scenarios import BAND_DEG, band_count
from .seaice import ice_climatology, with_sea_ice
from .sources import MONTHS, Sources
from .space import surface_reflectance
from .weights import latitudes
from .worlds import (LEVELS, WORLDS, WorldInputs, daily_insolation, implied_temperature, summary,
                     today_aerosol_types, world_views)

EXPORT_SHAPE = (720, 1440)
ELEVATION_OFFSET_M = 11000
WEBP_QUALITY = 90

# 8-bit ranges for today's aerosol rasters; the GIBS AOD palette tops out at 0.9
AOD_RANGE = (0.0, 1.0)
TODAY_TYPE_RANGES = {"angstrom": (0.0, 2.5), "ssa": (0.8, 1.0), "g": (0.5, 0.9)}


def export_grid(shape=EXPORT_SHAPE):
    """Centre latitudes (north to south) and longitudes of the export grid."""
    rows, cols = shape
    return 90 - (np.arange(rows) + 0.5) * 180 / rows, -180 + (np.arange(cols) + 0.5) * 360 / cols


def encode_srgb8(linear: np.ndarray) -> np.ndarray:
    """Linear (3, H, W) to sRGB-encoded uint8 (H, W, 3), clipping out-of-range light."""
    return np.round(linear_to_srgb(linear) * 255).astype(np.uint8).transpose(1, 2, 0)


def pack_elevation(dem: np.ndarray) -> np.ndarray:
    """Metres plus ELEVATION_OFFSET_M as a 24-bit integer split over R, G and B."""
    v = np.clip(np.round(dem).astype(np.int64) + ELEVATION_OFFSET_M, 0, 2**24 - 1)
    return np.stack([v >> 16, (v >> 8) & 255, v & 255], axis=-1).astype(np.uint8)


def unpack_elevation(rgb: np.ndarray) -> np.ndarray:
    rgb = rgb.astype(np.int64)
    return ((rgb[..., 0] << 16) | (rgb[..., 1] << 8) | rgb[..., 2]) - ELEVATION_OFFSET_M


def encode_unit(field: np.ndarray, low: float, high: float) -> np.ndarray:
    """Values in [low, high] to uint8, clipping outside the range."""
    scaled = (np.nan_to_num(np.asarray(field, dtype=np.float64), nan=low) - low) / (high - low)
    return np.round(np.clip(scaled, 0, 1) * 255).astype(np.uint8)


def decode_unit(coded: np.ndarray, low: float, high: float) -> np.ndarray:
    return low + coded.astype(np.float64) / 255 * (high - low)


def rgb_drift(hexes: list[str]) -> list[float]:
    """Euclidean sRGB (0-255) distance of each colour from the first."""
    rgb = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in hexes], dtype=np.float64)
    return [round(float(d), 3) for d in np.linalg.norm(rgb - rgb[0], axis=1)]


def _rebin(a: np.ndarray, axis: int, size: int) -> np.ndarray:
    """Sum blocks along one axis to a new size, splitting pixels when the ratio isn't whole."""
    ratio = Fraction(size, a.shape[axis])
    a = np.repeat(a, ratio.numerator, axis=axis)
    shape = list(a.shape)
    shape[axis:axis + 1] = [size, ratio.denominator]
    return a.reshape(shape).sum(axis=axis + 1)


def downsample(field: np.ndarray, lats: np.ndarray, shape, valid=None) -> np.ndarray:
    """Area-weighted block mean of (C, H, W) to (C, *shape); invalid or NaN pixels left out."""
    field = np.asarray(field, dtype=np.float64)
    ok = np.isfinite(field).all(axis=0)
    if valid is not None:
        ok &= valid
    w = np.cos(np.radians(lats))[:, None] * ok
    total = _rebin(_rebin(w, 0, shape[0]), 1, shape[1])
    out = np.empty((field.shape[0],) + tuple(shape))
    for c in range(field.shape[0]):
        summed = _rebin(_rebin(np.where(ok, field[c], 0.0) * w, 0, shape[0]), 1, shape[1])
        with np.errstate(invalid="ignore", divide="ignore"):
            out[c] = np.where(total > 0, summed / total, np.nan)
    return out


def _save_png(array: np.ndarray, path: Path, **kwargs):
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(array).save(path, **kwargs)


def write_all(inputs: WorldInputs, sources: Sources, cloud_dir, aod_dir, ice_dir, cache_dir, out_dir,
              categories_json, verbose: bool = True) -> dict:
    """Every web asset for the worlds; returns the worlds.json payload."""
    out = Path(out_dir)
    full_lats = latitudes(sources.grid)
    lats, lons = export_grid()
    weights = np.broadcast_to(np.cos(np.radians(lats))[:, None], EXPORT_SHAPE)
    everywhere = np.ones(EXPORT_SHAPE, bool)

    clouds = monthly_climatology(cloud_dir, cache_dir, verbose)
    aod = aod_climatology(aod_dir, cache_dir, verbose)
    ice = ice_climatology(ice_dir, cache_dir, verbose)
    water = sources.landcover == 0
    dem = downsample(sources.dem[None], full_lats, EXPORT_SHAPE)[0]
    types_full = today_aerosol_types(build_masks(sources.dem, sources.landcover))
    today_types = {k: downsample(v[None], full_lats, EXPORT_SHAPE)[0] for k, v in types_full.items()}
    _save_png(pack_elevation(dem), out / "elevation.png")
    _save_png(np.stack([encode_unit(today_types[k], *TODAY_TYPE_RANGES[k]) for k in ("angstrom", "ssa", "g")], axis=-1),
              out / "aerosol_types.png", optimize=True)

    table = {w: {lvl: [None] * 12 for lvl in LEVELS} for w in WORLDS}
    for m, month in enumerate(MONTHS):
        if verbose:
            print(f"  exporting {month}")
        rgb, valid = read_month(sources, month)
        surface = with_sea_ice(surface_reflectance(rgb), ice[m], water)
        obs_surface = downsample(surface, full_lats, EXPORT_SHAPE, valid)
        obs_valid = np.isfinite(obs_surface).all(axis=0)
        obs_clouds = downsample(clouds[m][None], full_lats, EXPORT_SHAPE)[0]
        obs_aod = downsample(aod[m][None], full_lats, EXPORT_SHAPE)[0]
        _save_png(encode_unit(obs_clouds, 0.0, 1.0), out / "clouds" / f"today_{m + 1:02d}.png", optimize=True)
        _save_png(encode_unit(obs_aod, *AOD_RANGE), out / "aod" / f"today_{m + 1:02d}.png", optimize=True)
        sun = daily_insolation(lats, m)

        for world in WORLDS:
            for level in LEVELS:
                views = world_views(inputs, world, m, level, obs_surface, obs_clouds, obs_aod,
                                    today_types, dem, lats, lons)
                if views is None:
                    continue
                table[world][level][m] = summary(views, weights, obs_valid if world == "today" else everywhere, sun)
                if level == "paint":
                    _save_png(encode_srgb8(views["surface"]), out / "surface" / f"{world}_{m + 1:02d}.webp",
                              format="WEBP", quality=WEBP_QUALITY)

    categories = json.loads(Path(categories_json).read_text())
    names = [k for k in categories[0] if k != "month"]
    payload = {
        "worlds": WORLDS,
        "levels": LEVELS,
        "months": MONTHS,
        "summary": table,
        "available": {w: {lvl: all(v is not None for v in table[w][lvl]) for lvl in LEVELS} for w in WORLDS},
        "temperature": {
            w: {lvl: (round(implied_temperature(np.mean([v["albedo_sun"] for v in table[w][lvl]])), 2)
                      if all(v is not None for v in table[w][lvl]) else None) for lvl in LEVELS}
            for w in WORLDS
        },
        "drift": {w: rgb_drift([v["hex"] for v in table[w]["coupled"]]) for w in WORLDS},
        "drift_categories": {name: rgb_drift([r[name] for r in categories]) for name in names},
    }
    tables = {
        "band_deg": BAND_DEG,
        "bands": band_count(),
        "order": "south to north",
        "clouds": {w: np.round(v, 4).tolist() for w, v in inputs.cloud_tables.items()},
        "aod": {w: np.round(v, 4).tolist() for w, v in inputs.aod_tables.items()},
        "fill_codes": {w: v.tolist() for w, v in inputs.fill_codes.items()},
        "aerosol_types": AEROSOL_TYPES,
        "today_rasters": {"aod": AOD_RANGE, "aerosol_types_rgb": TODAY_TYPE_RANGES},
        "world_aerosol": WORLD_AEROSOL,
        "climate": inputs.climate,
        "climate_ratio": {w: (v.get("cloud_ratio") if v.get("available") else None) for w, v in inputs.climate.items()},
        "climate_snow": {w: (v.get("snow_cover") if v.get("available") else None) for w, v in inputs.climate.items()},
        "snow_rgb": [round(float(v), 4) for v in inputs.snow_rgb],
    }
    for name, data in (("worlds.json", payload), ("tables.json", tables)):
        (out / name).write_text(json.dumps(data, indent=1))
    return payload
