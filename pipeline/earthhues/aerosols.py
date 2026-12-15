"""Aerosol types, their spectral optical depth, and a monthly AOD climatology from GIBS."""

import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image

from .atmosphere import BAND_WAVELENGTHS_UM
from .clouds import fill_gaps
from .gibs import WMS, fetch

UNVERIFIED = (
    "unverified: typical AERONET values for this type; check against Dubovik et al. (2002), "
    "J. Atmos. Sci. 59, 590-608, Table 1"
)

AEROSOL_TYPES = {
    "dust": {"angstrom": 0.3, "ssa": 0.95, "g": 0.72, "source": UNVERIFIED},
    "sea_salt": {"angstrom": 0.5, "ssa": 0.98, "g": 0.75, "source": UNVERIFIED},
    "organic": {"angstrom": 1.8, "ssa": 0.90, "g": 0.65, "source": UNVERIFIED},
    "urban": {"angstrom": 1.5, "ssa": 0.92, "g": 0.66, "source": UNVERIFIED},
}

# None means clean air
WORLD_AEROSOL = {
    "ocean": "sea_salt",
    "forest": "organic",
    "desert": "dust",
    "ice": None,
    "grass": "dust",
    "farm": "dust",
    "city": "urban",
}

# today's pixels, typed by their surface class
CLASS_AEROSOL = {
    "Oceans": "sea_salt",
    "Fresh Water": "sea_salt",
    "Wetlands": "sea_salt",
    "Snow and Ice": "sea_salt",
    "Forests": "organic",
    "Deserts": "dust",
    "Shrublands": "dust",
    "Grasslands": "dust",
    "Croplands": "dust",
    "Urban Areas": "urban",
}

LAYER = "MERRA2_Total_Aerosol_Optical_Thickness_550nm_Extinction_Monthly"
COLORMAP_URL = f"https://gibs.earthdata.nasa.gov/colormaps/v1.3/{LAYER}.xml"
CLIMATOLOGY_YEARS = (2015, 2018, 2021)
REFERENCE_UM = 0.55


def spectral_depth(tau550, angstrom) -> np.ndarray:
    """Optical depth at the three Blue Marble bands, shape (3, ...).

    The Angstrom exponent is a number or an array shaped like tau550.
    """
    tau550 = np.asarray(tau550, dtype=np.float64)
    ratio = (BAND_WAVELENGTHS_UM / REFERENCE_UM).reshape((3,) + (1,) * tau550.ndim)
    return ratio ** -np.asarray(angstrom, dtype=np.float64) * tau550[None]


def interval_value(text: str) -> float:
    """A GIBS colormap value: a number, or an interval like [0.000,0.005) read at its midpoint."""
    text = text.strip()
    if not text.startswith("["):
        return float(text)
    if "," not in text:
        return float(text[1:-1])
    low, high = (part.strip() for part in text[1:-1].split(","))
    if "INF" in low:
        return float(high)
    if "INF" in high:
        return float(low)
    return (float(low) + float(high)) / 2


def load_colormap(cache_dir, url: str = COLORMAP_URL, name: str = "aod_colormap.xml") -> dict:
    """RGB triple to value for a GIBS palette, fetched once and cached."""
    path = Path(cache_dir) / name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(fetch(url))
    return {
        tuple(int(v) for v in entry.attrib["rgb"].split(",")): interval_value(entry.attrib["value"])
        for entry in ET.parse(path).getroot().iter()
        if entry.tag.endswith("ColorMapEntry") and entry.attrib.get("nodata") != "true"
    }


def download(date: str, directory, width: int = 3600, height: int = 1800) -> Path:
    """One month of rendered AOD, skipping dates already on disk."""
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


def decode(path, colormap: dict) -> np.ndarray:
    """Rendered AOD back to values, NaN where the palette has no match."""
    pixels = np.array(Image.open(path).convert("RGB")).astype(np.int32)
    codes = pixels[..., 0] * 65536 + pixels[..., 1] * 256 + pixels[..., 2]
    keys = np.array([r * 65536 + g * 256 + b for r, g, b in colormap], dtype=np.int32)
    values = np.array(list(colormap.values()), dtype=np.float32)
    order = np.argsort(keys)
    keys, values = keys[order], values[order]
    index = np.clip(np.searchsorted(keys, codes), 0, len(keys) - 1)
    matched = keys[index] == codes
    out = np.full(codes.shape, np.nan, dtype=np.float32)
    out[matched] = values[index[matched]]
    return out


def aod_climatology(directory, cache_dir, verbose: bool = True) -> np.ndarray:
    """Mean 550 nm AOD per calendar month over CLIMATOLOGY_YEARS, shape (12, rows, cols)."""
    cached = Path(cache_dir) / "aod_climatology.npy"
    if cached.exists():
        return np.load(cached)

    colormap = load_colormap(cache_dir)
    months = []
    for month in range(1, 13):
        if verbose:
            print(f"  aod month {month}/12")
        fields = np.stack([decode(download(f"{y}-{month:02d}-01", directory), colormap) for y in CLIMATOLOGY_YEARS])
        present = np.isfinite(fields)
        counts = present.sum(axis=0)
        mean = np.where(counts > 0, np.where(present, fields, 0).sum(axis=0) / np.maximum(counts, 1), np.nan)
        months.append(fill_gaps(mean))

    result = np.stack(months).astype(np.float32)
    cached.parent.mkdir(parents=True, exist_ok=True)
    np.save(cached, result)
    return result
