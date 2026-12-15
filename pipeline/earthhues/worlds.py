"""What-if worlds: one surface everywhere, seen through paint, coupled or climate air."""

import json
from dataclasses import dataclass
from pathlib import Path

import numpy as np

from .aerosols import AEROSOL_TYPES, CLASS_AEROSOL, WORLD_AEROSOL, aod_climatology, spectral_depth
from .atmosphere import cos_solar_zenith, optical_depth, solar_declination, top_of_atmosphere_with_aerosol
from .clouds import CLOUD_OPTICAL_THICKNESS, cloud_albedo, fill_gaps, monthly_climatology
from .color import rgb_to_hex
from .colorspace import linear_to_srgb
from .extract import read_month
from .masks import build_masks
from .scenarios import band_index, band_means, fill_bands, smooth_bands
from .seaice import ice_climatology, with_sea_ice
from .sources import MONTHS, Sources
from .space import add_clouds, surface_reflectance, views_from_surface
from .texture import band_contrast, textured
from .weights import latitudes

WORLDS = ["today", "ocean", "forest", "desert", "ice", "grass", "farm", "city"]
LEVELS = ["paint", "coupled", "climate"]
VIEWS = ["surface", "atmosphere", "space"]

WORLD_MASK = {
    "ocean": "Oceans",
    "forest": "Forests",
    "desert": "Deserts",
    "ice": "Snow and Ice",
    "grass": "Grasslands",
    "farm": "Croplands",
    "city": "Urban Areas",
}

# land worlds borrow only snow-free pixels; their snow comes from the simulation instead
SNOW_FREE = ["forest", "desert", "grass", "farm", "city"]
# a pixel reads as snow when even its darkest channel is bright and it is near grey, or when
# it is bluer than it is red and not dark (snow under a low winter sun); bare ground is redder
SNOW_MIN_REFLECTANCE = 0.3
SNOW_MAX_CHROMA = 0.2
BLUE_SNOW_MIN_MEAN = 0.1

SOLAR_CONSTANT = 1361.0
STEFAN_BOLTZMANN = 5.670374419e-8
CLIMATE_FILE = Path(__file__).with_name("climate_levels.json")


@dataclass
class WorldInputs:
    """Per-world tables by month and latitude band, borrowed from today's pixels."""

    surface_tables: dict
    contrast: dict
    cloud_tables: dict
    aod_tables: dict
    fill_codes: dict
    climate: dict
    snow_rgb: np.ndarray = None  # linear reflectance of today's snow and ice, for simulated snow


def world_dem(dem: np.ndarray, world: str) -> np.ndarray:
    """Elevation the air sits on: sea level everywhere for the ocean world, else land only."""
    if world == "ocean":
        return np.zeros_like(dem)
    return np.maximum(dem, 0.0)


def implied_temperature(albedo: float) -> float:
    """Effective temperature in Celsius; illustrative, since the albedo is visible-band only."""
    return float((SOLAR_CONSTANT * (1 - albedo) / (4 * STEFAN_BOLTZMANN)) ** 0.25 - 273.15)


def snowy(surface: np.ndarray) -> np.ndarray:
    """Pixels whose linear reflectance (3, rows, cols) reads as snow: bright and grey, or bluish."""
    low, high = surface.min(axis=0), surface.max(axis=0)
    grey = (low > SNOW_MIN_REFLECTANCE) & ((high - low) / np.maximum(high, 1e-6) < SNOW_MAX_CHROMA)
    bluish = (surface[2] > surface[0]) & (surface.mean(axis=0) > BLUE_SNOW_MIN_MEAN)
    return grey | bluish


def with_snow(surface: np.ndarray, cover: np.ndarray, snow_rgb: np.ndarray) -> np.ndarray:
    """Blend a surface (3, rows, cols) toward snow by a cover fraction per pixel (rows, cols)."""
    return surface * (1 - cover) + np.asarray(snow_rgb).reshape(3, 1, 1) * cover


def zonal(table_row: np.ndarray, lats: np.ndarray, width: int) -> np.ndarray:
    """A per-band row spread across every longitude, shape (rows, width)."""
    return np.repeat(np.asarray(table_row)[band_index(lats)][:, None], width, axis=1)


def today_aerosol_types(masks: dict) -> dict:
    """Per-pixel Angstrom exponent, single-scattering albedo and asymmetry for today."""
    shape = next(iter(masks.values())).shape
    out = {key: np.full(shape, AEROSOL_TYPES["dust"][key]) for key in ("angstrom", "ssa", "g")}
    for name, kind in CLASS_AEROSOL.items():
        for key in out:
            out[key][masks[name]] = AEROSOL_TYPES[kind][key]
    return out


def _with_aerosol(surface, dem, lats, month_index, clouds, tau550, angstrom, ssa, g):
    tau = optical_depth(dem)
    mu = cos_solar_zenith(lats, month_index)[None, :, None]
    tau_a = spectral_depth(tau550, angstrom)
    atmosphere = top_of_atmosphere_with_aerosol(surface, tau, mu, tau_a, ssa, g)
    return {
        "surface": surface,
        "atmosphere": atmosphere,
        "space": add_clouds(atmosphere, clouds[None], cloud_albedo(CLOUD_OPTICAL_THICKNESS)),
    }


def world_views(inputs: WorldInputs, world: str, month_index: int, level: str, observed_surface,
                observed_clouds, observed_aod, today_types: dict, dem, lats, lons):
    """The three views for one world, month and level, or None if the level has no source."""
    width = len(lons)
    surface_obs = np.nan_to_num(observed_surface, nan=0.0)
    clouds_obs = fill_gaps(observed_clouds) if np.isnan(observed_clouds).any() else observed_clouds

    if world == "today":
        if level == "paint":
            return views_from_surface(surface_obs, dem, lats, month_index, clouds_obs)
        aod = np.nan_to_num(observed_aod, nan=0.0)
        return _with_aerosol(surface_obs, dem, lats, month_index, clouds_obs, aod,
                             today_types["angstrom"], today_types["ssa"], today_types["g"])

    weights = np.broadcast_to(np.cos(np.radians(lats))[:, None], (len(lats), width))
    surface = textured(inputs.surface_tables[world][month_index], inputs.contrast[world][month_index],
                       lats, lons, weights, seed=WORLDS.index(world))
    if level == "paint":
        return views_from_surface(surface, dem, lats, month_index, clouds_obs)

    if level == "climate":
        entry = inputs.climate.get(world, {})
        if not entry.get("available"):
            return None
        # delta method: today's observed clouds scaled by the model's world-over-control ratio
        ratio = np.asarray(entry["cloud_ratio"], dtype=np.float64)[month_index]
        clouds = np.clip(clouds_obs * ratio[band_index(lats)][:, None], 0.0, 1.0)
        if entry.get("snow_cover") is not None and inputs.snow_rgb is not None:
            cover = zonal(np.asarray(entry["snow_cover"], dtype=np.float64)[month_index], lats, width)
            surface = with_snow(surface, cover, inputs.snow_rgb)
    else:
        clouds = zonal(inputs.cloud_tables[world][month_index], lats, width)

    kind = WORLD_AEROSOL[world]
    params = AEROSOL_TYPES[kind] if kind else {"angstrom": 1.0, "ssa": 1.0, "g": 0.7}
    tau550 = zonal(inputs.aod_tables[world][month_index], lats, width) if kind else np.zeros_like(clouds)
    return _with_aerosol(surface, world_dem(dem, world), lats, month_index, clouds, tau550,
                         params["angstrom"], params["ssa"], params["g"])


def daily_insolation(lats: np.ndarray, month_index: int) -> np.ndarray:
    """Relative daily-mean top-of-atmosphere insolation per latitude, 0 in polar night."""
    phi = np.radians(np.asarray(lats, dtype=np.float64))
    delta = np.radians(solar_declination(month_index))
    h0 = np.arccos(np.clip(-np.tan(phi) * np.tan(delta), -1.0, 1.0))
    return np.maximum(h0 * np.sin(phi) * np.sin(delta) + np.cos(phi) * np.cos(delta) * np.sin(h0), 0.0)


def summary(views: dict, weights: np.ndarray, valid: np.ndarray, insolation=None) -> dict:
    """Area-weighted mean colour and visible albedo of the space view over valid pixels.

    With insolation (per row), also the sunlight-weighted albedo the temperature uses.
    """
    w = weights[valid]
    mean = np.array([np.average(views["space"][i][valid], weights=w) for i in range(3)])
    result = {"hex": rgb_to_hex(*(linear_to_srgb(mean) * 255)), "albedo": round(float(mean.mean()), 4)}
    if insolation is not None:
        sun = (weights * np.asarray(insolation)[:, None])[valid]
        lit = np.mean([np.average(views["space"][i][valid], weights=sun) for i in range(3)])
        result["albedo_sun"] = round(float(lit), 4)
    return result


def load_climate(path=CLIMATE_FILE) -> dict:
    return json.loads(Path(path).read_text())


def build_inputs(sources: Sources, cloud_dir, aod_dir, ice_dir, cache_dir, verbose: bool = True) -> WorldInputs:
    """Borrowed surface, contrast, cloud and aerosol tables for every world, reading each month once."""
    masks = build_masks(sources.dem, sources.landcover)
    lats = latitudes(sources.grid)
    weights = sources.weights
    clouds = monthly_climatology(cloud_dir, cache_dir, verbose)
    aod = aod_climatology(aod_dir, cache_dir, verbose)
    ice = ice_climatology(ice_dir, cache_dir, verbose)
    water = sources.landcover == 0

    names = list(WORLD_MASK)
    surf = {w: [] for w in names}
    weight = {w: [] for w in names}
    contrast = {w: [] for w in names}
    cloud = {w: [] for w in names}
    aero = {w: [] for w in names}
    snow_sum, snow_weight = np.zeros(3), 0.0

    for index, month in enumerate(MONTHS):
        if verbose:
            print(f"  borrowing {month}")
        rgb, valid = read_month(sources, month)
        surface = with_sea_ice(surface_reflectance(rgb), ice[index], water)
        snow = snowy(surface)
        ice_sheet = masks["Snow and Ice"] & valid
        snow_sum += [np.sum(surface[i][ice_sheet] * weights[ice_sheet]) for i in range(3)]
        snow_weight += float(weights[ice_sheet].sum())
        for w in names:
            mask = masks[WORLD_MASK[w]] & valid
            if w in SNOW_FREE:
                mask &= ~snow
            means, wsum = band_means(surface, mask, lats, weights)
            surf[w].append(means)
            weight[w].append(wsum)
            contrast[w].append(band_contrast(surface, mask, lats, weights))
            cloud[w].append(band_means(clouds[index][None], mask, lats, weights)[0])
            aero[w].append(band_means(aod[index][None], mask, lats, weights)[0])

    out = {k: {} for k in ("surface", "contrast", "cloud", "aod", "codes")}
    for w in names:
        wsum = np.stack(weight[w])
        filled, out["codes"][w] = fill_bands(np.stack(surf[w]), wsum)
        out["surface"][w] = smooth_bands(filled, wsum)
        out["contrast"][w] = smooth_bands(fill_bands(np.stack(contrast[w])[..., None], wsum)[0], wsum)[..., 0]
        out["cloud"][w] = fill_bands(np.stack(cloud[w]), wsum)[0][..., 0]
        out["aod"][w] = fill_bands(np.stack(aero[w]), wsum)[0][..., 0]

    return WorldInputs(out["surface"], out["contrast"], out["cloud"], out["aod"], out["codes"], load_climate(),
                       snow_sum / snow_weight)
