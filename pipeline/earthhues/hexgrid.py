"""Mean colour per H3 hexagon, for the methods page's averaging map."""

import json
from pathlib import Path

import h3
import numpy as np
from h3.api import numpy_int as h3int

from .color import rgb_to_hex
from .colorspace import linear_to_srgb
from .extract import read_month
from .sources import Sources
from .space import surface_reflectance
from .weights import latitudes

RESOLUTION = 2
HEX_MONTH = "jul"


def hex_means(field, valid, lats, lons, weights, res: int = RESOLUTION) -> dict:
    """Cell id to (weighted linear mean, summed weight) over the valid, finite pixels."""
    field = np.asarray(field, dtype=np.float64)
    use = valid & np.isfinite(field).all(axis=0)
    rows, cols = np.nonzero(use)
    ids = np.fromiter((h3int.latlng_to_cell(lats[r], lons[c], res) for r, c in zip(rows, cols)),
                      dtype=np.uint64, count=rows.size)
    cells, inverse = np.unique(ids, return_inverse=True)
    w = np.asarray(weights)[use]
    total = np.bincount(inverse, weights=w)
    means = np.stack([np.bincount(inverse, weights=w * field[c][use]) for c in range(field.shape[0])], axis=1)
    means /= total[:, None]
    return {h3.int_to_str(int(cell)): (means[i], float(total[i])) for i, cell in enumerate(cells)}


def write_hexgrid(sources: Sources, out_dir, month: str = HEX_MONTH) -> int:
    """Today's observed surface for one month, one hex colour per cell, to hexgrid.json."""
    rgb, valid = read_month(sources, month)
    lats = latitudes(sources.grid)
    lons = -180 + (np.arange(sources.grid.width) + 0.5) * 360 / sources.grid.width
    result = hex_means(surface_reflectance(rgb), valid, lats, lons, sources.weights)
    payload = {
        "resolution": RESOLUTION,
        "month": month,
        "cells": {cell: rgb_to_hex(*(linear_to_srgb(mean) * 255)) for cell, (mean, _) in result.items()},
    }
    path = Path(out_dir) / "hexgrid.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload))
    return len(payload["cells"])
