"""What-if worlds in ExoPlaSim (Paradise and colleagues, 2022); land worlds have no ocean, so their only water starts in the soil.

Albedos are textbook broadband values from Oke 1987 (table 1.1) and Bonan 2015.
"""

import json
from pathlib import Path

import numpy as np

# ExoPlaSim configure() arguments per world; the control run ("today") is stock Earth
WORLD_CONFIGS = {
    "today": {},
    "ocean": {"aquaplanet": True},
    "desert": {"desertplanet": True, "soilalbedo": 0.35, "soilsaturation": 0.0},
    "forest": {"desertplanet": True, "soilalbedo": 0.13, "soilsaturation": 1.0, "soilwatercap": 0.5,
               "vegetation": True, "initgrowth": 1.0},
    "grass": {"desertplanet": True, "soilalbedo": 0.20, "soilsaturation": 1.0, "soilwatercap": 0.3,
              "vegetation": True, "initgrowth": 0.4},
    "farm": {"desertplanet": True, "soilalbedo": 0.19, "soilsaturation": 1.0, "soilwatercap": 0.25,
             "vegetation": True, "initgrowth": 0.5},
    # pavement holds almost no water
    "city": {"desertplanet": True, "soilalbedo": 0.15, "soilsaturation": 1.0, "soilwatercap": 0.02},
    # an ice-bright, dry land surface; ExoPlaSim has no all-ice switch
    "ice": {"desertplanet": True, "soilalbedo": 0.80, "soilsaturation": 0.0},
}
VARIABLES = ["clt", "prw", "sic", "ts", "alb", "evap", "pr", "snd", "zdec"]
YEARS = 30
AVERAGE_LAST = 10
MAX_RATIO = 4.0
# snow depth (m water equivalent) at which half the ground is snow-covered; PlaSim's
# landmod.f90 blends albedo toward snow by snd / (snd + 0.01)
SNOW_HALF_DEPTH = 0.01
# worlds that are all land, so their snow cover is the ground's
LAND_WORLDS = ["forest", "desert", "grass", "farm", "city", "ice"]


def climatology(years: list[dict], variables: list[str], last: int = AVERAGE_LAST) -> dict:
    """Mean of each variable over the last few years, month by month."""
    return {v: np.mean([y[v] for y in years[-last:]], axis=0) for v in variables}


def month_shift(zdec: np.ndarray) -> int:
    """Model months run ahead of the calendar; the shift that lines the model's solar
    declination up with each calendar month's (model month (m + shift) % 12 is month m)."""
    from .atmosphere import solar_declination

    real = np.array([solar_declination(m) for m in range(12)])
    errors = [np.abs(np.roll(zdec, -k) - real).mean() for k in range(12)]
    return int(np.argmin(errors))


def to_calendar(field: np.ndarray, shift: int) -> np.ndarray:
    """Reorder a (12, ...) model-month field so index m is calendar month m."""
    return np.roll(field, -shift, axis=0)


def snow_cover(snd: np.ndarray) -> np.ndarray:
    """Snow-covered fraction of the ground from snow depth, as PlaSim's albedo uses it."""
    snd = np.maximum(snd, 0.0)
    return snd / (snd + SNOW_HALF_DEPTH)


def cloud_ratio(world_clt: np.ndarray, control_clt: np.ndarray) -> np.ndarray:
    """Zonal-mean cloud cover of a world over the control run, (12, nlat), clipped to [0, MAX_RATIO]."""
    w, c = world_clt.mean(axis=-1), control_clt.mean(axis=-1)
    with np.errstate(invalid="ignore", divide="ignore"):
        ratio = np.where(c > 1e-3, w / c, 1.0)
    return np.clip(ratio, 0.0, MAX_RATIO)


def run_world(world: str, workdir, outdir, years: int = YEARS, ncpus: int = 1) -> Path:
    """Run one world and save its monthly climatology to outdir/<world>.npz."""
    import exoplasim as exo

    # ExoPlaSim makes its own folder but not the parents
    Path(workdir).mkdir(parents=True, exist_ok=True)
    model = exo.Model(workdir=str(Path(workdir) / world), modelname=world, resolution="T21",
                      layers=10, ncpus=ncpus, precision=4)
    model.configure(**WORLD_CONFIGS[world])
    model.exportcfg()
    model.run(years=years, crashifbroken=True)
    return save_climatology(world, model.workdir, outdir, years)


def save_climatology(world: str, rundir, outdir, years: int = YEARS) -> Path:
    """Monthly climatology of a finished run's yearly files, saved to outdir/<world>.npz.

    Kept in model months, as the model wrote them; zdec is saved so readers can align them.
    """
    files = sorted(Path(rundir).glob("MOST.*[0-9].npz"))
    records = []
    for f in files:
        with np.load(f) as d:
            records.append({v: d[v] for v in VARIABLES} | {"lat": d["lat"]})
    clim = climatology(records, VARIABLES)
    out = Path(outdir) / f"{world}.npz"
    out.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(out, lat=records[-1]["lat"], **clim)
    (Path(outdir) / f"{world}.json").write_text(json.dumps({"config": WORLD_CONFIGS[world], "years": years,
                                                            "averaged": min(AVERAGE_LAST, len(records))}))
    return out


def load_calendar(path) -> dict:
    """A saved climatology with every monthly field in calendar order (no zdec: taken as aligned)."""
    with np.load(path) as d:
        data = {k: d[k] for k in d.files}
    shift = month_shift(data["zdec"]) if "zdec" in data else 0
    return {k: (to_calendar(v, shift) if v.ndim and v.shape[0] == 12 and k != "lat" else v) for k, v in data.items()}


def build_climate_levels(sim_dir) -> dict:
    """Climate-level entries for every world with a finished run, on the 2-degree bands."""
    from .scenarios import band_centres

    sim_dir = Path(sim_dir)
    control = load_calendar(sim_dir / "today.npz")
    control_clt, model_lat = control["clt"], control["lat"]
    order = np.argsort(model_lat)
    centres = band_centres()

    def to_bands(field):
        return np.stack([np.interp(centres, model_lat[order], field[m][order]) for m in range(12)])

    levels = {}
    for world in WORLD_CONFIGS:
        if world == "today":
            continue
        path = sim_dir / f"{world}.npz"
        if not path.exists():
            levels[world] = {"available": False, "cloud_ratio": None, "snow_cover": None, "sources": [], "spread_note": ""}
            continue
        run = load_calendar(path)
        snow = None
        if world in LAND_WORLDS and "snd" in run:
            snow = np.round(to_bands(snow_cover(run["snd"]).mean(axis=-1)), 4).tolist()
        levels[world] = {
            "available": True,
            "cloud_ratio": np.round(to_bands(cloud_ratio(run["clt"], control_clt)), 4).tolist(),
            "snow_cover": snow,
            "sources": [f"ExoPlaSim T21, {YEARS} model years, mean of the last {AVERAGE_LAST}; "
                        "cloud ratio of this world over the present-day control run"],
            "spread_note": "single model, single run",
        }
    return levels
