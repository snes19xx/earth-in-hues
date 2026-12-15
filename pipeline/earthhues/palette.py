"""Observed colour of Earth and each surface category: annual mean and the twelve months."""

import json
from pathlib import Path

import numpy as np

from .color import rgb_to_hex
from .colorspace import linear_to_srgb, srgb_to_linear

# (name shown on the site, key in earth_hues.json)
CATEGORIES = [
    ("Earth", "Total Earth Mean"),
    ("Oceans", "Oceans"),
    ("Fresh Water", "Fresh Water"),
    ("Snow and Ice", "Snow and Ice"),
    ("Deserts", "Deserts"),
    ("Forests", "Forests"),
    ("Grasslands", "Grasslands"),
    ("Shrublands", "Shrublands"),
    ("Croplands", "Croplands"),
    ("Wetlands", "Wetlands"),
    ("Urban Areas", "Urban Areas"),
    ("Mountains", "Mountains"),
]
CATEGORY_ORDER = [name for name, _ in CATEGORIES]


def _rgb(hex_code: str) -> np.ndarray:
    return np.array([int(hex_code[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float64) / 255


def build_palette(records: list[dict]) -> list[dict]:
    """One entry per category: annual mean (averaged in linear light), its RGB and the monthly hexes."""
    palette = []
    for name, key in CATEGORIES:
        months = [r[key] for r in records]
        mean = np.mean([srgb_to_linear(_rgb(h)) for h in months], axis=0)
        encoded = linear_to_srgb(mean) * 255
        palette.append({
            "name": name,
            "key": key,
            "slug": name.lower().replace(" ", "-"),
            "hex": rgb_to_hex(*encoded),
            "rgb": [int(round(v)) for v in encoded],
            "months": months,
        })
    return palette


def write_palette(categories_json, out_dir) -> Path:
    path = Path(out_dir) / "palette.json"
    path.write_text(json.dumps(build_palette(json.loads(Path(categories_json).read_text())), indent=1))
    return path


# the colour stripes figure: surfaces in the original order, then the three totals
STRIPES = [
    ("Oceans", "Oceans"),
    ("Fresh Water", "Fresh Water"),
    ("Snow and Ice", "Snow and Ice"),
    ("Deserts", "Deserts"),
    ("Mountains", "Mountains"),
    ("Forests", "Forests"),
    ("Grasslands", "Grasslands"),
    ("Shrublands", "Shrublands"),
    ("Croplands", "Croplands"),
    ("Wetlands", "Wetlands"),
    ("Urban Areas", "Urban Areas"),
    ("Total land", "Total Land Mean"),
    ("Total ocean", "Total Ocean Mean"),
    ("Total Earth", "Total Earth Mean"),
]


def build_stripes(records: list[dict]) -> list[dict]:
    return [{"name": name, "months": [r[key] for r in records], "total": key.startswith("Total")} for name, key in STRIPES]


def write_stripes(categories_json, out_dir) -> Path:
    path = Path(out_dir) / "stripes.json"
    path.write_text(json.dumps(build_stripes(json.loads(Path(categories_json).read_text())), indent=1))
    return path
