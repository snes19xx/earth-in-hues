import numpy as np
import pytest
from pyproj import Proj

from earthhues.lookups import SQUARES, decode_lookup, encode_lookup, lookup

SIZE = 128


@pytest.fixture(scope="module")
def spilhaus():
    definition, _, check = SQUARES["spilhaus"]
    return (definition,) + lookup(definition, SIZE, check)


@pytest.fixture(scope="module")
def peirce():
    definition, _, check = SQUARES["peirce"]
    return (definition,) + lookup(definition, SIZE, check)


def back_to_pixel(definition, half, lonlat):
    x, y = Proj(definition)(lonlat[:, 0], lonlat[:, 1])
    col = (np.asarray(x) + half) / (2 * half) * SIZE - 0.5
    row = (half - np.asarray(y)) / (2 * half) * SIZE - 0.5
    return row, col


def test_peirce_covers_every_pixel(peirce):
    _, grid, _ = peirce
    assert np.isfinite(grid).all()


def test_spilhaus_marks_off_map_pixels(spilhaus):
    _, grid, _ = spilhaus
    off = ~np.isfinite(grid[..., 0])
    assert off.mean() < 0.005
    rgba = encode_lookup(grid)
    assert np.all(rgba[off] == 255)


@pytest.mark.parametrize("name", ["spilhaus", "peirce"])
def test_lookup_round_trip_under_a_pixel(name, spilhaus, peirce):
    definition, grid, half = spilhaus if name == "spilhaus" else peirce
    rows, cols = np.mgrid[0:SIZE, 0:SIZE]
    inner = (rows > 4) & (rows < SIZE - 5) & (cols > 4) & (cols < SIZE - 5)
    if name == "peirce":
        # stay inside the northern diamond, clear of the equator fold
        u, v = (cols + 0.5) / SIZE * 2 - 1, (rows + 0.5) / SIZE * 2 - 1
        inner &= np.abs(u) + np.abs(v) < 0.8
    inner &= np.isfinite(grid[..., 0])
    pick = np.random.default_rng(0).choice(np.flatnonzero(inner), 500, replace=False)
    row, col = back_to_pixel(definition, half, grid.reshape(-1, 2)[pick])
    assert np.abs(row - rows.ravel()[pick]).max() < 1
    assert np.abs(col - cols.ravel()[pick]).max() < 1


def test_encode_decode_precision():
    rng = np.random.default_rng(1)
    lonlat = np.stack([rng.uniform(-180, 180, (16, 16)), rng.uniform(-90, 90, (16, 16))], axis=-1)
    assert np.abs(decode_lookup(encode_lookup(lonlat)) - lonlat).max() < 0.006
