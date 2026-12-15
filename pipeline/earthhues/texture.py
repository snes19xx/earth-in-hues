"""Spatial texture for borrowed surfaces that leaves each band's mean colour untouched."""

import numpy as np

from .scenarios import BAND_DEG, band_index, band_means

OCTAVES = ((1.0, 0.55), (2.1, 0.30), (4.3, 0.15))
LUMA = np.array([0.2126, 0.7152, 0.0722])
# observed band CVs reach 10 over ocean (sun glint, sea ice); beyond this the texture is noise
MAX_CONTRAST = 0.5
MAX_RESCALES = 50


def _hash(x, y, z):
    s = np.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453
    return s - np.floor(s)


def _value_noise(x, y, z):
    xi, yi, zi = np.floor(x), np.floor(y), np.floor(z)
    fade = lambda t: t * t * (3 - 2 * t)
    u, v, w = fade(x - xi), fade(y - yi), fade(z - zi)
    lerp = lambda a, b, t: a + (b - a) * t
    h = lambda i, j, k: _hash(xi + i, yi + j, zi + k)
    return lerp(
        lerp(lerp(h(0, 0, 0), h(1, 0, 0), u), lerp(h(0, 1, 0), h(1, 1, 0), u), v),
        lerp(lerp(h(0, 0, 1), h(1, 0, 1), u), lerp(h(0, 1, 1), h(1, 1, 1), u), v),
        w,
    )


def sphere_noise(lats, lons, scale: float, seed: int = 0) -> np.ndarray:
    """Fractal value noise on the unit sphere, shape (len(lats), len(lons)), roughly 0-1."""
    phi = np.radians(np.asarray(lats, dtype=np.float64))[:, None]
    lam = np.radians(np.asarray(lons, dtype=np.float64))[None, :]
    x = np.cos(phi) * np.cos(lam) * scale + seed * 17.0
    y = np.cos(phi) * np.sin(lam) * scale
    z = np.broadcast_to(np.sin(phi) * scale, x.shape)
    return sum(gain * _value_noise(f * x, f * y, f * z) for f, gain in OCTAVES)


def band_contrast(field, mask, lats, weights, band_deg: float = BAND_DEG) -> np.ndarray:
    """Weighted coefficient of variation of luminance per band; 0 where a band is empty."""
    luma = np.tensordot(LUMA, np.asarray(field), axes=1)[None]
    mean, weight = band_means(luma, mask, lats, weights, band_deg)
    square, _ = band_means(luma**2, mask, lats, weights, band_deg)
    with np.errstate(invalid="ignore", divide="ignore"):
        cv = np.sqrt(np.maximum(square[:, 0] - mean[:, 0] ** 2, 0)) / mean[:, 0]
    return np.where((weight > 0) & np.isfinite(cv), cv, 0.0)


def textured(band_rgb, contrast, lats, lons, weights, seed: int = 0, scale: float = 6.5,
             band_deg: float = BAND_DEG) -> np.ndarray:
    """Band colours modulated by sphere noise at each band's contrast, shape (3, H, W).

    Values stay within 0-1 and each band's weighted mean equals band_rgb.
    """
    band_rgb = np.asarray(band_rgb, dtype=np.float64)
    contrast = np.asarray(contrast, dtype=np.float64)
    bands = band_index(lats, band_deg)
    everywhere = np.ones((len(lats), len(lons)), bool)

    noise = sphere_noise(lats, lons, scale, seed)
    mu, _ = band_means(noise[None], everywhere, lats, weights, band_deg)
    square, _ = band_means(noise[None] ** 2, everywhere, lats, weights, band_deg)
    sd = np.sqrt(np.maximum(square[:, 0] - mu[:, 0] ** 2, 1e-12))
    standard = (noise - mu[bands, 0][:, None]) / sd[bands][:, None]

    # lognormal gain is always positive, so high-contrast bands don't clip to black
    cv = np.minimum(contrast, MAX_CONTRAST)
    s = np.sqrt(np.log1p(cv**2))[bands][:, None]
    gain = np.exp(s * standard - s**2 / 2)
    field = band_rgb[bands].T[:, :, None] * gain[None]

    # clipping at 1 lowers the mean, so rescale and clip until the band means settle
    for _ in range(MAX_RESCALES):
        got, _ = band_means(field, everywhere, lats, weights, band_deg)
        with np.errstate(invalid="ignore", divide="ignore"):
            fix = np.where(got > 0, band_rgb / got, 1.0)
        field = np.minimum(field * fix[bands].T[:, :, None], 1.0)
        if np.abs(fix - 1).max() < 1e-9:
            break
    return field
