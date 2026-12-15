"""Borrowed colours: a class's mean colour per latitude band and month, gaps filled."""

import numpy as np

BAND_DEG = 2.0
# summed cos weight; about 100 equatorial pixels at 0.1 degree. At 50, a few dozen dark
# rock pixels near 82N owned their bands and set the desert's colour for the whole Arctic
MIN_BAND_WEIGHT = 100.0
# latitude smoothing of borrowed tables, so neighbouring bands blend instead of stepping
SMOOTH_SIGMA_DEG = 3.0
MAX_FILL_DISTANCE_DEG = 10.0

OWN, NEAREST, MIRROR, FAR = 0, 1, 2, 3


def band_count(band_deg: float = BAND_DEG) -> int:
    return int(np.ceil(180.0 / band_deg))


def band_centres(band_deg: float = BAND_DEG) -> np.ndarray:
    return -90.0 + (np.arange(band_count(band_deg)) + 0.5) * band_deg


def band_index(lats: np.ndarray, band_deg: float = BAND_DEG) -> np.ndarray:
    """Band of each latitude, 0 at the south pole."""
    idx = np.floor((np.asarray(lats) + 90.0) / band_deg).astype(int)
    return np.clip(idx, 0, band_count(band_deg) - 1)


def band_means(field, mask, lats, weights, band_deg: float = BAND_DEG):
    """Weighted mean per band of the masked, finite pixels, shape (nb, C), and the weight per band.

    Empty bands get NaN and weight 0.
    """
    field = np.asarray(field)
    use = mask & np.isfinite(field).all(axis=0)
    bands = np.broadcast_to(band_index(lats, band_deg)[:, None], use.shape)[use]
    w = np.asarray(weights)[use]
    nb = band_count(band_deg)

    weight = np.bincount(bands, weights=w, minlength=nb)
    sums = np.stack([np.bincount(bands, weights=w * field[c][use], minlength=nb) for c in range(field.shape[0])], axis=1)
    with np.errstate(invalid="ignore", divide="ignore"):
        means = np.where(weight[:, None] > 0, sums / weight[:, None], np.nan)
    return means, weight


def _nearest(candidates: np.ndarray, band: int, centres: np.ndarray, max_bands=None):
    """Closest band in candidates; ties go to the one nearer the equator."""
    if candidates.size == 0:
        return None
    distance = np.abs(candidates - band)
    if max_bands is not None:
        keep = distance <= max_bands
        candidates, distance = candidates[keep], distance[keep]
        if candidates.size == 0:
            return None
    order = np.lexsort((np.abs(centres[candidates]), distance))
    return int(candidates[order[0]])


def fill_bands(means, weight, band_deg: float = BAND_DEG):
    """Fill thin bands from neighbours, the other hemisphere six months on, or anywhere.

    Returns the filled table and a source code per cell: 0 own, 1 nearest band within
    MAX_FILL_DISTANCE_DEG, 2 hemisphere mirror, 3 nearest band at any distance or month.
    """
    means = np.asarray(means, dtype=np.float64)
    owned = (np.asarray(weight) >= MIN_BAND_WEIGHT) & np.isfinite(means).all(axis=2)
    if not owned.any():
        raise ValueError("no band has enough pixels to borrow from")

    months, nb = owned.shape
    centres = band_centres(band_deg)
    max_bands = int(round(MAX_FILL_DISTANCE_DEG / band_deg))
    filled = means.copy()
    codes = np.full((months, nb), OWN, dtype=np.int8)

    for m in range(months):
        mine = np.flatnonzero(owned[m])
        for b in range(nb):
            if owned[m, b]:
                continue
            source = _nearest(mine, b, centres, max_bands)
            if source is not None:
                filled[m, b], codes[m, b] = means[m, source], NEAREST
                continue
            mirror_month, mirror_band = (m + 6) % months, nb - 1 - b
            if owned[mirror_month, mirror_band]:
                filled[m, b], codes[m, b] = means[mirror_month, mirror_band], MIRROR
                continue
            for step in range(months):
                for other in sorted({(m + step) % months, (m - step) % months}):
                    source = _nearest(np.flatnonzero(owned[other]), b, centres)
                    if source is not None:
                        break
                if source is not None:
                    break
            filled[m, b], codes[m, b] = means[other, source], FAR

    return filled, codes


def smooth_bands(table, weight, band_deg: float = BAND_DEG, sigma_deg: float = SMOOTH_SIGMA_DEG):
    """Gaussian smoothing of a filled (months, nb, C) table across latitude, month by month.

    Each band counts by its pixel weight, at least MIN_BAND_WEIGHT, so filled bands (weight 0)
    take on their neighbours' colour while well-sampled bands keep theirs.
    """
    table = np.asarray(table, dtype=np.float64)
    nb = table.shape[1]
    offsets = (np.arange(nb)[:, None] - np.arange(nb)[None, :]) * band_deg
    kernel = np.exp(-0.5 * (offsets / sigma_deg) ** 2)
    out = np.empty_like(table)
    for m in range(table.shape[0]):
        w = kernel * np.maximum(np.asarray(weight)[m], MIN_BAND_WEIGHT)[None, :]
        out[m] = (w @ table[m]) / w.sum(axis=1)[:, None]
    return out
