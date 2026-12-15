import numpy as np
import pytest

from earthhues.hexgrid import hex_means

LATS = np.arange(89.5, -90, -1.0)
LONS = np.arange(-179.5, 180, 1.0)
SHAPE = (len(LATS), len(LONS))
WEIGHTS = np.broadcast_to(np.cos(np.radians(LATS))[:, None], SHAPE)


@pytest.fixture(scope="module")
def cells():
    field = np.random.default_rng(4).random((3,) + SHAPE)
    return field, hex_means(field, np.ones(SHAPE, bool), LATS, LONS, WEIGHTS, res=2)


def test_hex_means_reproduce_global_mean(cells):
    field, result = cells
    means = np.array([m for m, _ in result.values()])
    w = np.array([w for _, w in result.values()])
    for c in range(3):
        expected = (field[c] * WEIGHTS).sum() / WEIGHTS.sum()
        assert (means[:, c] * w).sum() / w.sum() == pytest.approx(expected, rel=1e-9)


def test_res2_has_5882_cells_on_a_full_grid(cells):
    _, result = cells
    assert len(result) == 5882
