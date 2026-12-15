import numpy as np
import pytest

from earthhues.export import decode_unit, downsample, encode_srgb8, encode_unit, pack_elevation, rgb_drift, unpack_elevation


def test_encode_clips_overbright():
    linear = np.array([1.7, -0.1, 0.5]).reshape(3, 1, 1)
    out = encode_srgb8(np.repeat(linear, 1, axis=0))
    assert out.shape == (1, 1, 3) and out.dtype == np.uint8
    assert list(out[0, 0]) == [255, 0, 188]


def test_elevation_round_trips():
    dem = np.array([[-10994.0, 0.0, 8848.0, -0.4]])
    assert np.array_equal(unpack_elevation(pack_elevation(dem)), np.round(dem))


def test_rgb_drift_matches_hand_value():
    assert rgb_drift(["#000000", "#030400"]) == [0.0, 5.0]


def test_resample_keeps_global_mean():
    rng = np.random.default_rng(2)
    lats = 90 - (np.arange(100) + 0.5) * 1.8
    field = rng.random((3, 100, 200))
    small = downsample(field, lats, (40, 80))
    small_lats = 90 - (np.arange(40) + 0.5) * 4.5
    w_big = np.cos(np.radians(lats))[:, None]
    w_small = np.cos(np.radians(small_lats))[:, None]
    for c in range(3):
        big_mean = (field[c] * w_big).sum() / (w_big.sum() * 200)
        small_mean = (small[c] * w_small).sum() / (w_small.sum() * 80)
        assert small_mean == pytest.approx(big_mean, rel=1e-3)


def test_downsample_ignores_invalid_pixels():
    lats = np.array([0.5, -0.5])
    field = np.array([[[0.2, 0.9], [0.2, 0.2]]])
    valid = np.array([[True, False], [True, True]])
    assert downsample(field, lats, (1, 1), valid)[0, 0, 0] == pytest.approx(0.2)


def test_unit_encoding_round_trips_within_a_step():
    values = np.array([[0.0, 0.45, 0.9, 1.3]])
    coded = encode_unit(values, 0.0, 1.0)
    assert coded.dtype == np.uint8 and coded[0, -1] == 255
    assert np.abs(decode_unit(coded, 0.0, 1.0) - np.clip(values, 0, 1)).max() <= 0.5 / 255 + 1e-12
    ssa = np.array([[0.85, 0.98]])
    assert np.abs(decode_unit(encode_unit(ssa, 0.8, 1.0), 0.8, 1.0) - ssa).max() <= 0.1 / 255 + 1e-12
