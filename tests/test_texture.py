import numpy as np

from earthhues.scenarios import band_count, band_means
from earthhues.texture import band_contrast, sphere_noise, textured

LATS = np.linspace(-89.95, 89.95, 360)
LONS = np.linspace(-179.95, 179.95, 720)
WEIGHTS = np.broadcast_to(np.cos(np.radians(LATS))[:, None], (360, 720))


def test_noise_is_continuous_across_the_antimeridian():
    lons = np.array([-179.95, 179.95])
    n = sphere_noise(LATS, lons, scale=6.5, seed=0)
    assert np.abs(n[:, 0] - n[:, 1]).max() < 0.05


def test_noise_does_not_pinch_at_the_pole():
    # the top row is a tiny circle round the pole, so it should be nearly constant;
    # noise in lon/lat would sweep the whole range along it
    n = sphere_noise(np.array([89.95]), LONS, scale=6.5, seed=0)
    assert n.std() < 0.02


def test_texture_keeps_band_means():
    rng = np.random.default_rng(0)
    band_rgb = rng.uniform(0.01, 0.6, (band_count(), 3))
    contrast = rng.uniform(0.0, 0.5, band_count())
    field = textured(band_rgb, contrast, LATS, LONS, WEIGHTS, seed=3)
    means, _ = band_means(field, np.ones((360, 720), bool), LATS, WEIGHTS)
    assert np.allclose(means, band_rgb, rtol=1e-6)


def test_zero_contrast_gives_flat_bands():
    band_rgb = np.tile([0.1, 0.2, 0.3], (band_count(), 1))
    field = textured(band_rgb, np.zeros(band_count()), LATS, LONS, WEIGHTS)
    assert np.allclose(field, np.array([0.1, 0.2, 0.3])[:, None, None])


def test_band_contrast_of_known_field():
    # one band, luminance 1 and 3 with equal weight: mean 2, std 1, CV 0.5
    lats = np.array([0.05])
    field = np.ones((3, 1, 2)) * np.array([1.0, 3.0])
    cv = band_contrast(field, np.ones((1, 2), bool), lats, np.ones((1, 2)))
    assert np.isclose(cv[45], 0.5)
    assert cv[0] == 0


def test_high_contrast_leaves_no_black_holes():
    band_rgb = np.full((band_count(), 3), 0.3)
    field = textured(band_rgb, np.full(band_count(), 2.0), LATS, LONS, WEIGHTS, seed=1)
    assert (field[0] < 0.003).mean() < 0.01


def test_texture_stays_in_range_and_keeps_means():
    band_rgb = np.full((band_count(), 3), 0.8)
    field = textured(band_rgb, np.full(band_count(), 0.5), LATS, LONS, WEIGHTS, seed=2)
    assert field.max() <= 1.0
    means, _ = band_means(field, np.ones((360, 720), bool), LATS, WEIGHTS)
    assert np.allclose(means, band_rgb, rtol=1e-3)
