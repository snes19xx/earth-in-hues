import numpy as np

from earthhues.scenarios import band_index, band_means, fill_bands

NB = 90


def empty_tables(channels=1):
    return np.full((12, NB, channels), np.nan), np.zeros((12, NB))


def own(means, weight, month, band, value):
    means[month, band] = value
    weight[month, band] = 100.0


def test_band_index_covers_the_globe():
    lats = np.linspace(-89.95, 89.95, 1800)
    idx = band_index(lats)
    assert idx[0] == 0 and idx[-1] == NB - 1
    assert np.all(np.diff(idx) >= 0)
    assert set(idx) == set(range(NB))


def test_band_means_weights_by_cosine():
    field = np.array([[[0.2, 0.8]]])
    means, weight = band_means(field, np.ones((1, 2), bool), np.array([0.05]), np.array([[1.0, 3.0]]))
    assert np.isclose(means[45, 0], 0.65)
    assert weight[45] == 4.0


def test_band_means_skips_masked_and_reports_zero_weight():
    field = np.array([[[0.2, 0.8]]])
    mask = np.array([[False, False]])
    means, weight = band_means(field, mask, np.array([0.05]), np.ones((1, 2)))
    assert weight[45] == 0
    assert np.isnan(means[45, 0])


def test_fill_uses_nearest_band_within_ten_degrees():
    means, weight = empty_tables()
    own(means, weight, 0, 40, 0.3)
    own(means, weight, 0, 46, 0.7)
    filled, codes = fill_bands(means, weight)
    assert filled[0, 42, 0] == 0.3 and codes[0, 42] == 1
    # band 43 (-3 deg) is three bands from both; the equatorward one (46, +3) wins over 40 (-9)
    assert filled[0, 43, 0] == 0.7 and codes[0, 43] == 1
    assert codes[0, 40] == 0


def test_fill_mirrors_hemisphere_with_six_month_shift():
    means, weight = empty_tables()
    own(means, weight, 5, 7, 0.4)  # -75 deg, June
    own(means, weight, 0, 10, 0.9)  # -69 deg, January
    filled, codes = fill_bands(means, weight)
    # +75 in December mirrors to -75 in June
    assert filled[11, 82, 0] == 0.4 and codes[11, 82] == 2
    # month index 6 mirrors to index 0
    assert filled[6, 79, 0] == 0.9 and codes[6, 79] == 2


def test_fill_never_leaves_nan():
    rng = np.random.default_rng(1)
    means = rng.random((12, NB, 3))
    weight = np.where(rng.random((12, NB)) < 0.3, 100.0, 0.0)
    means[weight == 0] = np.nan
    filled, codes = fill_bands(means, weight)
    assert np.isfinite(filled).all()
    assert set(np.unique(codes)) <= {0, 1, 2, 3}
