"""Sea ice, which the Blue Marble composites leave out: a monthly concentration climatology."""

from pathlib import Path

import numpy as np

from .aerosols import decode, load_colormap
from .clouds import CLIMATOLOGY_DATES
from .colorspace import srgb_to_linear
from .gibs import WMS, fetch

LAYER = "GHRSST_L4_MUR_Sea_Ice_Concentration"
COLORMAP_URL = "https://gibs.earthdata.nasa.gov/colormaps/v1.3/GHRSST_Sea_Ice_Concentration.xml"
# the observed annual colour of the Snow and Ice category, #ebeef0, in linear light
ICE_LINEAR = srgb_to_linear(np.array([0xEB, 0xEE, 0xF0]) / 255.0)


def with_sea_ice(surface: np.ndarray, ice: np.ndarray, water: np.ndarray) -> np.ndarray:
    """Water pixels mixed toward the ice colour by concentration (0-1); land and gaps untouched."""
    c = np.where(water & np.isfinite(ice), np.clip(np.nan_to_num(ice), 0.0, 1.0), 0.0)[None]
    return surface * (1 - c) + ICE_LINEAR.reshape(3, 1, 1) * c


def download(date: str, directory, width: int = 3600, height: int = 1800) -> Path:
    target = Path(directory) / f"{date}.png"
    if target.exists() and target.stat().st_size > 0:
        return target
    url = (
        f"{WMS}?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS={LAYER}"
        f"&CRS=EPSG:4326&BBOX=-90,-180,90,180&WIDTH={width}&HEIGHT={height}"
        f"&FORMAT=image/png&TIME={date}"
    )
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(fetch(url))
    return target


def ice_climatology(directory, cache_dir, verbose: bool = True) -> np.ndarray:
    """Mean sea ice concentration (0-1) per calendar month, shape (12, rows, cols); NaN off the sea."""
    cached = Path(cache_dir) / "sea_ice_climatology.npy"
    if cached.exists():
        return np.load(cached)
    colormap = load_colormap(cache_dir, COLORMAP_URL, "sea_ice_colormap.xml")
    months = []
    for index, dates in enumerate(CLIMATOLOGY_DATES):
        if verbose:
            print(f"  sea ice month {index + 1}/12")
        fields = np.stack([decode(download(d, directory), colormap) for d in dates]) / 100.0
        with np.errstate(invalid="ignore"):
            months.append(np.nanmean(fields, axis=0))
    result = np.stack(months).astype(np.float32)
    cached.parent.mkdir(parents=True, exist_ok=True)
    np.save(cached, result)
    return result
