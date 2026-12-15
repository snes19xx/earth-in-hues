import numpy as np
import pytest

from earthhues.atmosphere import cos_solar_zenith, optical_depth, top_of_atmosphere
from earthhues.clouds import cloud_albedo
from earthhues.scenarios import band_count
from earthhues.space import add_clouds, views_from_surface
from earthhues.worlds import WORLDS, WorldInputs, daily_insolation, implied_temperature, summary, world_dem, world_views

LATS = np.arange(-89.0, 90.0, 2.0)
LONS = np.arange(-179.0, 180.0, 2.0)
SHAPE = (len(LATS), len(LONS))
WEIGHTS = np.broadcast_to(np.cos(np.radians(LATS))[:, None], SHAPE)
NB = band_count()
MONTH = 6


def flat(value, months=12, channels=None):
    shape = (months, NB) if channels is None else (months, NB, channels)
    return np.full(shape, value, dtype=np.float64)


def make_inputs(surface=0.2, clouds=0.5, aod=0.0, climate=None):
    tables = {w: flat(surface, channels=3) for w in WORLDS if w != "today"}
    return WorldInputs(
        surface_tables=tables,
        contrast={w: flat(0.0) for w in tables},
        cloud_tables={w: flat(clouds) for w in tables},
        aod_tables={w: flat(aod) for w in tables},
        fill_codes={w: np.zeros((12, NB), np.int8) for w in tables},
        climate=climate or {w: {"available": False} for w in tables},
    )


def observed(surface=0.2, clouds=0.5, aod=0.1):
    return {
        "observed_surface": np.full((3,) + SHAPE, surface),
        "observed_clouds": np.full(SHAPE, clouds),
        "observed_aod": np.full(SHAPE, aod),
        "today_types": {"angstrom": np.full(SHAPE, 1.0), "ssa": np.full(SHAPE, 0.95), "g": np.full(SHAPE, 0.7)},
        "dem": np.zeros(SHAPE),
        "lats": LATS,
        "lons": LONS,
    }


def test_views_from_surface_matches_month_views_logic():
    rng = np.random.default_rng(0)
    surface = rng.uniform(0, 0.6, (3,) + SHAPE)
    dem = rng.uniform(-3000, 4000, SHAPE)
    clouds = rng.uniform(0, 1, SHAPE)
    views = views_from_surface(surface, dem, LATS, MONTH, clouds)
    mu = cos_solar_zenith(LATS, MONTH)[None, :, None]
    atmosphere = top_of_atmosphere(surface, optical_depth(dem), mu)
    assert np.array_equal(views["atmosphere"], atmosphere)
    assert np.array_equal(views["space"], add_clouds(atmosphere, clouds[None], cloud_albedo()))
    assert np.array_equal(views["surface"], surface)


def test_paint_today_equals_current_space_model():
    obs = observed()
    views = world_views(make_inputs(), "today", MONTH, "paint", **obs)
    expected = views_from_surface(obs["observed_surface"], obs["dem"], LATS, MONTH, obs["observed_clouds"])
    for name in expected:
        assert np.array_equal(views[name], expected[name])


def test_coupled_today_adds_observed_aerosol():
    paint = world_views(make_inputs(), "today", MONTH, "paint", **observed(aod=0.0))
    clean = world_views(make_inputs(), "today", MONTH, "coupled", **observed(aod=0.0))
    hazy = world_views(make_inputs(), "today", MONTH, "coupled", **observed(aod=0.3))
    assert np.allclose(clean["space"], paint["space"])
    assert not np.allclose(hazy["space"], paint["space"])


def test_paint_differs_from_today_only_in_surface():
    obs = observed(surface=0.2)
    today = world_views(make_inputs(surface=0.2), "today", MONTH, "paint", **obs)
    forest = world_views(make_inputs(surface=0.2), "forest", MONTH, "paint", **obs)
    for name in today:
        assert np.allclose(forest[name], today[name])


def test_ocean_world_flattens_elevation():
    dem = np.array([[-4000.0, 0.0, 2500.0]])
    assert np.all(world_dem(dem, "ocean") == 0)
    forest = world_dem(dem, "forest")
    assert np.array_equal(forest, [[0.0, 0.0, 2500.0]])


def test_coupled_desert_is_less_cloudy_than_paint():
    inputs = make_inputs(clouds=0.1)
    obs = observed(clouds=0.6)
    valid = np.ones(SHAPE, bool)
    paint = summary(world_views(inputs, "desert", MONTH, "paint", **obs), WEIGHTS, valid)
    coupled = summary(world_views(inputs, "desert", MONTH, "coupled", **obs), WEIGHTS, valid)
    assert coupled["albedo"] < paint["albedo"]


def test_climate_unavailable_returns_none():
    assert world_views(make_inputs(), "ocean", MONTH, "climate", **observed()) is None


def test_climate_uses_published_cloud_profile():
    climate = {w: {"available": False} for w in WORLDS if w != "today"}
    climate["ocean"] = {"available": True, "cloud_fraction_by_lat": [[-90, 0.9], [90, 0.9]]}
    obs = observed()
    views = world_views(make_inputs(clouds=0.1, climate=climate), "ocean", MONTH, "climate", **obs)
    coupled = world_views(make_inputs(clouds=0.9, climate=climate), "ocean", MONTH, "coupled", **obs)
    assert np.allclose(views["space"], coupled["space"])


def test_outputs_are_finite_with_invalid_pixels():
    obs = observed()
    obs["observed_clouds"][10:20, 30:40] = np.nan
    obs["observed_surface"][:, 50:55, :] = np.nan
    valid = np.ones(SHAPE, bool)
    valid[50:55, :] = False
    for world in WORLDS:
        for level in ("paint", "coupled"):
            views = world_views(make_inputs(), world, MONTH, level, **obs)
            assert all(np.isfinite(v).all() for v in views.values()), (world, level)
            result = summary(views, WEIGHTS, valid)
            assert np.isfinite(result["albedo"])


def test_summary_ignores_invalid_pixels():
    views = {"space": np.full((3,) + SHAPE, 0.2)}
    views["space"][:, :5, :] = 0.9
    valid = np.ones(SHAPE, bool)
    valid[:5, :] = False
    assert summary(views, WEIGHTS, valid)["albedo"] == pytest.approx(0.2)


def test_implied_temperature_of_earth_albedo():
    assert implied_temperature(0.30) == pytest.approx(-18.6, abs=0.5)


def test_daily_insolation_is_zero_in_polar_night():
    sun = daily_insolation(np.array([85.0, 0.0, -85.0]), 11)
    assert sun[0] == 0
    assert sun[2] > sun[1] > 0


def test_sunlit_albedo_ignores_polar_night():
    views = {"space": np.full((3,) + SHAPE, 0.3)}
    views["space"][:, LATS > 70, :] = 0.9
    result = summary(views, WEIGHTS, np.ones(SHAPE, bool), daily_insolation(LATS, 11))
    assert result["albedo"] > 0.3
    assert result["albedo_sun"] == pytest.approx(0.3, abs=1e-9)
