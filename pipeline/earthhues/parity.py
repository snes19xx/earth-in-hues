"""Reference samples for checking the site's JS and shader against the Python model."""

import json
from pathlib import Path

import numpy as np

from .aerosols import AEROSOL_TYPES, spectral_depth
from .atmosphere import cos_solar_zenith, daylight, optical_depth, top_of_atmosphere_with_aerosol
from .clouds import cloud_albedo
from .space import add_clouds


def sample(surface, dem, lat, month, cloud, aod, kind) -> dict:
    """One pixel through Rayleigh, aerosol and clouds, inputs and outputs as plain lists."""
    t = AEROSOL_TYPES[kind]
    s = np.asarray(surface, dtype=np.float64).reshape(3, 1, 1)
    tau = optical_depth(np.array([[dem]]))
    mu = cos_solar_zenith(np.array([lat]), month)[None, :, None]
    tau_a = spectral_depth(np.array([[aod]]), t["angstrom"])
    lit = daylight(np.array([lat]), month)[None, :, None]
    clear = top_of_atmosphere_with_aerosol(s, tau, mu, tau_a, t["ssa"], t["g"])
    atmosphere = s + (clear - s) * lit
    space = s + (add_clouds(clear, np.array([[[cloud]]]), cloud_albedo()) - s) * lit
    return {
        "surface": [float(v) for v in surface],
        "dem": float(dem),
        "lat": float(lat),
        "month": int(month),
        "cloud": float(cloud),
        "aod": float(aod),
        "angstrom": t["angstrom"],
        "ssa": t["ssa"],
        "g": t["g"],
        "expected": {
            "atmosphere": atmosphere.ravel().tolist(),
            "space": space.ravel().tolist(),
        },
    }


def write_fixture(path, count: int = 60, seed: int = 7) -> None:
    rng = np.random.default_rng(seed)
    kinds = list(AEROSOL_TYPES)
    samples = []
    for i in range(count):
        aod = 0.0 if i % 4 == 0 else float(rng.uniform(0, 0.8))
        samples.append(sample(
            rng.uniform(0, 0.9, 3), rng.uniform(-4000, 6000), rng.uniform(-85, 85),
            int(rng.integers(0, 12)), rng.uniform(0, 1), aod, kinds[i % len(kinds)],
        ))
    Path(path).parent.mkdir(parents=True, exist_ok=True)
    Path(path).write_text(json.dumps({"cloud_albedo": cloud_albedo(), "samples": samples}, indent=1))
