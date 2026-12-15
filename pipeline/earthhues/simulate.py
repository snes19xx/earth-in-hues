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
VARIABLES = ["clt", "prw", "sic", "ts", "alb", "evap", "pr"]
YEARS = 30
AVERAGE_LAST = 10
MAX_RATIO = 4.0


def climatology(years: list[dict], variables: list[str], last: int = AVERAGE_LAST) -> dict:
    """Mean of each variable over the last few years, month by month."""
    return {v: np.mean([y[v] for y in years[-last:]], axis=0) for v in variables}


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

    files = sorted(Path(model.workdir).glob("MOST.*[0-9].npz"))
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


def build_climate_levels(sim_dir) -> dict:
    """Climate-level entries for every world with a finished run, on the 2-degree bands."""
    from .scenarios import band_centres

    sim_dir = Path(sim_dir)
    with np.load(sim_dir / "today.npz") as control:
        control_clt, model_lat = control["clt"], control["lat"]
    order = np.argsort(model_lat)
    centres = band_centres()

    levels = {}
    for world in WORLD_CONFIGS:
        if world == "today":
            continue
        path = sim_dir / f"{world}.npz"
        if not path.exists():
            levels[world] = {"available": False, "cloud_ratio": None, "sources": [], "spread_note": ""}
            continue
        with np.load(path) as d:
            ratio = cloud_ratio(d["clt"], control_clt)
        bands = np.stack([np.interp(centres, model_lat[order], ratio[m][order]) for m in range(12)])
        levels[world] = {
            "available": True,
            "cloud_ratio": np.round(bands, 4).tolist(),
            "sources": [f"ExoPlaSim T21, {YEARS} model years, mean of the last {AVERAGE_LAST}; "
                        "cloud ratio of this world over the present-day control run"],
            "spread_note": "single model, single run",
        }
    return levels
