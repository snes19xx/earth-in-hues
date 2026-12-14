"""Lookup textures for the PROJ-only projections: lon/lat for every output pixel."""

import json
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Proj
from scipy.ndimage import distance_transform_edt

# Peirce folds the southern hemisphere over the square's corners, so a round trip can
# land on the twin point; its inverse is valid everywhere in the square
SQUARES = {
    "spilhaus": ("+proj=spilhaus +ellps=WGS84", 1024, True),
    "peirce": ("+proj=peirce_q +shape=square +ellps=WGS84", 1024, False),
}

OFF_MAP = 65535
STEPS = 65534


def lookup(definition: str, size: int, check: bool):
    """(size, size, 2) lon/lat per pixel centre, NaN off the map, and the square's half-width."""
    proj = Proj(definition)

    lon, lat = np.meshgrid(np.linspace(-180, 180, 721), np.linspace(-89.9, 89.9, 361))
    x, y = proj(lon.ravel(), lat.ravel())
    x, y = np.asarray(x), np.asarray(y)
    finite = np.isfinite(x) & np.isfinite(y)
    half = float(max(np.abs(x[finite]).max(), np.abs(y[finite]).max()))

    centres = (np.arange(size) + 0.5) / size * 2 * half - half
    gx, gy = np.meshgrid(centres, -centres)
    lons, lats = (np.asarray(v, dtype=np.float64) for v in proj(gx.ravel(), gy.ravel(), inverse=True))

    miss = ~np.isfinite(lons) | ~np.isfinite(lats)
    if check:
        bx, by = proj(lons, lats)
        miss |= ~np.isfinite(bx) | (np.hypot(np.asarray(bx) - gx.ravel(), np.asarray(by) - gy.ravel()) > half / size)
    lons[miss] = np.nan
    lats[miss] = np.nan

    if not check and miss.any():
        # the inverse is undefined exactly on the fold lines; borrow the nearest pixel
        _, (ii, jj) = distance_transform_edt(miss.reshape(size, size), return_indices=True)
        lons = lons.reshape(size, size)[ii, jj].ravel()
        lats = lats.reshape(size, size)[ii, jj].ravel()

    return np.stack([lons, lats], axis=1).reshape(size, size, 2), half


def encode_lookup(lonlat: np.ndarray) -> np.ndarray:
    """Lon and lat as 16-bit integers split hi/lo over RGBA; all 255 off the map."""
    off = ~np.isfinite(lonlat).all(axis=-1)
    lon = np.round((np.nan_to_num(lonlat[..., 0]) + 180) / 360 * STEPS).astype(np.int64)
    lat = np.round((np.nan_to_num(lonlat[..., 1]) + 90) / 180 * STEPS).astype(np.int64)
    lon[off] = OFF_MAP
    lat[off] = OFF_MAP
    return np.stack([lon >> 8, lon & 255, lat >> 8, lat & 255], axis=-1).astype(np.uint8)


def decode_lookup(rgba: np.ndarray) -> np.ndarray:
    v = rgba.astype(np.int64)
    lon, lat = (v[..., 0] << 8) | v[..., 1], (v[..., 2] << 8) | v[..., 3]
    out = np.stack([lon / STEPS * 360 - 180, lat / STEPS * 180 - 90], axis=-1)
    out[lon == OFF_MAP] = np.nan
    return out


def write_lookups(out_dir, squares=SQUARES) -> dict:
    """One RGBA PNG per projection under lookups/, plus lookups.json with their sizes."""
    folder = Path(out_dir) / "lookups"
    folder.mkdir(parents=True, exist_ok=True)
    meta = {}
    for name, (definition, size, check) in squares.items():
        grid, _ = lookup(definition, size, check)
        Image.fromarray(encode_lookup(grid), mode="RGBA").save(folder / f"{name}.png", optimize=True)
        meta[name] = {"size": size, "definition": definition}
    (folder / "lookups.json").write_text(json.dumps(meta, indent=1))
    return meta
