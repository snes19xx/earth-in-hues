import numpy as np

from earthhues.aerosols import AEROSOL_TYPES, interval_value, spectral_depth
from earthhues.atmosphere import optical_depth, top_of_atmosphere, top_of_atmosphere_with_aerosol

TAU_R = optical_depth(np.zeros((1, 1)))
MU = np.ones((1, 1, 1))


def toa(surface, tau_a=0.0, kind="sea_salt"):
    t = AEROSOL_TYPES[kind]
    tau = spectral_depth(np.full((1, 1), tau_a), t["angstrom"])
    return top_of_atmosphere_with_aerosol(np.full((3, 1, 1), surface), TAU_R, MU, tau, t["ssa"], t["g"])


def test_zero_aerosol_matches_rayleigh_only():
    surface = np.full((3, 1, 1), 0.3)
    assert np.array_equal(toa(0.3, 0.0), top_of_atmosphere(surface, TAU_R, MU))


def test_dust_reddens_relative_to_smoke():
    dust = spectral_depth(np.array(0.2), AEROSOL_TYPES["dust"]["angstrom"])
    smoke = spectral_depth(np.array(0.2), AEROSOL_TYPES["organic"]["angstrom"])
    # bands are red, green, blue
    assert dust[2] / dust[0] < smoke[2] / smoke[0]


def test_aerosol_brightens_dark_ocean():
    assert np.all(toa(0.005, 0.1) > toa(0.005, 0.0))


def test_absorbing_aerosol_darkens_bright_surface():
    surface = np.full((3, 1, 1), 0.8)
    tau = np.full((3, 1, 1), 0.5)
    hazy = top_of_atmosphere_with_aerosol(surface, TAU_R, MU, tau, 0.85, 0.7)
    assert np.all(hazy < top_of_atmosphere(surface, TAU_R, MU))


def test_interval_values_parse_gibs_ranges():
    assert interval_value("[0.000,0.005)") == 0.0025
    assert interval_value("[-INF,0.000)") == 0.0
    assert interval_value("[0.900,+INF)") == 0.9
    assert interval_value("0.35") == 0.35
