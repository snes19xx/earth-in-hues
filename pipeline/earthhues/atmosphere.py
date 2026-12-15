import numpy as np

# MODIS bands 1, 4 and 3, the channels Blue Marble is built from
BAND_WAVELENGTHS_UM = np.array([0.645, 0.555, 0.469])

SCALE_HEIGHT_M = 8500.0
AXIAL_TILT_DEG = 23.44
MID_MONTH_DOY = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349]

# floor for the slant-path terms near the terminator; polar night is handled by daylight()
MIN_COS_ZENITH = 0.05
# twilight runs from the noon sun about 3 degrees below the horizon to about 6 above
TWILIGHT_COS = (-0.05, 0.10)


def rayleigh_optical_depth(wavelength_um: np.ndarray) -> np.ndarray:
    """Sea-level Rayleigh optical depth, Hansen and Travis (1974)."""
    w = np.asarray(wavelength_um, dtype=np.float64)
    return 0.008569 * w**-4 * (1 + 0.0113 * w**-2 + 0.00013 * w**-4)


def optical_depth(dem: np.ndarray) -> np.ndarray:
    """Per-band optical depth thinned by terrain height, shape (3, rows, cols)."""
    sea_level = rayleigh_optical_depth(BAND_WAVELENGTHS_UM)
    thinning = np.exp(-np.maximum(dem, 0.0) / SCALE_HEIGHT_M)
    return (sea_level[:, None, None] * thinning[None, :, :]).astype(np.float32)


def solar_declination(month_index: int) -> float:
    """Declination in degrees at the middle of a calendar month."""
    doy = MID_MONTH_DOY[month_index]
    return AXIAL_TILT_DEG * np.sin(np.radians(360.0 / 365.0 * (doy - 81)))


def cos_solar_zenith(latitudes: np.ndarray, month_index: int) -> np.ndarray:
    """Cosine of the solar zenith angle at local noon for each latitude."""
    angle = np.radians(np.asarray(latitudes) - solar_declination(month_index))
    return np.clip(np.cos(angle), MIN_COS_ZENITH, 1.0)


def daylight(latitudes: np.ndarray, month_index: int) -> np.ndarray:
    """1 where the noon sun is up, 0 in polar night, a smooth twilight between; weights air and clouds against the bare surface."""
    c = np.cos(np.radians(np.asarray(latitudes) - solar_declination(month_index)))
    t = np.clip((c - TWILIGHT_COS[0]) / (TWILIGHT_COS[1] - TWILIGHT_COS[0]), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def single_scattering(tau, phase, mu_sun, mu_view=1.0, ssa=1.0):
    """Single-scattering reflectance of a uniform layer of any optical depth.

    For a thin layer it reduces to tau * phase / (4 mu_sun mu_view); unlike that limit it
    stays finite as the sun nears the horizon.
    """
    return ssa * phase / (4 * (mu_sun + mu_view)) * (1 - np.exp(-tau * (1 / mu_sun + 1 / mu_view)))


def path_reflectance(tau: np.ndarray, mu_sun: np.ndarray, mu_view: float = 1.0) -> np.ndarray:
    """Single-scattering Rayleigh reflectance for a nadir view."""
    return single_scattering(tau, 0.75 * (1 + mu_sun**2), mu_sun, mu_view)


def transmittance(tau: np.ndarray, mu: np.ndarray) -> np.ndarray:
    """Direct plus forward-scattered transmittance along one path."""
    return np.exp(-tau / (2 * mu))


def spherical_albedo(tau: np.ndarray) -> np.ndarray:
    """Two-stream spherical albedo of the Rayleigh layer."""
    return tau / (tau + 2.0)


def top_of_atmosphere(surface: np.ndarray, tau: np.ndarray, mu_sun: np.ndarray) -> np.ndarray:
    """Add a Rayleigh layer above linear surface reflectance."""
    up = transmittance(tau, np.ones_like(mu_sun))
    down = transmittance(tau, mu_sun)
    coupled = surface / (1 - spherical_albedo(tau) * surface)
    return path_reflectance(tau, mu_sun) + up * down * coupled


def henyey_greenstein(cos_angle, g: float):
    return (1 - g**2) / (1 + g**2 - 2 * g * cos_angle) ** 1.5


def top_of_atmosphere_with_aerosol(surface, tau, mu_sun, tau_a, ssa: float, g: float) -> np.ndarray:
    """Rayleigh layer plus a single-scattering aerosol layer, nadir view.

    The aerosol's forward-scattered share (1 + g) / 2 of its scattering still reaches the
    ground, so only the rest dims the surface term.
    """
    up = transmittance(tau, np.ones_like(mu_sun))
    down = transmittance(tau, mu_sun)
    coupled = surface / (1 - spherical_albedo(tau) * surface)

    # nadir view: scattering angle is 180 degrees minus the solar zenith
    aerosol_path = single_scattering(tau_a, henyey_greenstein(-mu_sun, g), mu_sun, 1.0, ssa)
    lost = tau_a * (1 - ssa * (1 + g) / 2)
    dimming = np.exp(-lost * (1 / mu_sun + 1))
    return path_reflectance(tau, mu_sun) + aerosol_path + up * down * coupled * dimming
