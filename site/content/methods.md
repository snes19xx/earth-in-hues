# Methods

[← Earth in Hues](index.html)

## 1. Data sources

| Dataset | Format | Use |
|:--|:--|:--|
| NASA Blue Marble, twelve monthly composites | GeoTIFF | True-colour surface reflectance at about 10 km, one composite per calendar month |
| GEBCO 2025 | GeoTIFF tiles | Signed elevation and depth, used to separate ocean from inland water, to define the mountain mask and to thin the atmosphere over high ground |
| MODIS MCD12C1 | HDF | IGBP land cover at 0.05° (about 5.6 km), 17 classes |
| MODIS Terra cloud fraction (daytime), via NASA GIBS | PNG | Cloud fraction on three days per month (2015, 2018 and 2021), averaged into a monthly climatology |
| MERRA-2 aerosol optical thickness at 550 nm, via NASA GIBS | PNG | Monthly aerosol optical depth |
| GHRSST MUR sea-ice concentration, via NASA GIBS | PNG | Monthly sea ice, which the Blue Marble composites leave out |
| ExoPlaSim 3.4.2 | model output | Simulated clouds and snow for the what-if worlds |

The Blue Marble composites provide the colour signal. Blue Marble is atmospherically corrected and cloud-cleared, so it records what the ground reflects rather than what a distant observer sees. GEBCO supplies the elevation, and MODIS land cover supplies the categories that separate forests from grasslands and croplands from deserts. The cloud, aerosol and sea-ice layers are needed only for the views with an atmosphere.

## 2. Grid and weights

All datasets are aligned to one reference frame taken from the January Blue Marble composite: an unprojected global grid in EPSG:4326 (WGS84) with 0.1° spacing.

$$
\text{Grid} \in \mathbb{R}^{1800 \times 3600}, \quad \Delta\lambda = \Delta\phi = 0.1^\circ
$$

GEBCO tiles, at about 450 m native resolution, are downsampled to this grid by average resampling. MODIS land cover is reprojected with nearest-neighbour resampling, because interpolating between class integers would create classes that do not exist.

In an equirectangular grid the area of a cell shrinks toward the poles, so an unweighted mean over-represents high latitudes. The width of a cell scales with the cosine of latitude, and each pixel is weighted by

$$
w(\phi) = \cos\phi ,
$$

where $\phi$ is the latitude of its row. Polar pixels are down-weighted smoothly rather than excluded.

## 3. Masks

Each pixel is assigned to a surface category from its IGBP class $L$ and elevation $E$. The mountain category uses a roughness index $\rho$ computed from the gradient of the elevation model, which separates rugged terrain from flat high plateaus.

| Category | Condition |
|:--|:--|
| Oceans | $L = 0 \;\wedge\; E < 0$ |
| Fresh Water | $L = 0 \;\wedge\; E \geq 0$ |
| Snow and Ice | $L = 15$ |
| Deserts | $L = 16$ |
| Forests | $L \in \{1, \ldots, 5\}$ |
| Grasslands | $L \in \{8, 9, 10, 14\}$ |
| Shrublands | $L \in \{6, 7\}$ |
| Croplands | $L = 12$ |
| Wetlands | $L = 11$ |
| Urban Areas | $L = 13$ |
| Mountains | $E > 1000\,\text{m} \;\wedge\; \rho > 50$ |

The ten surface categories partition the globe, so every pixel has exactly one. Mountains is the exception: it overlaps the others, and a pixel can be both Mountains and Forests.

## 4. Linear light and the gamma error

Blue Marble stores colour as gamma-encoded sRGB values, which are not proportional to reflected light. For each month $m$ and category $k$, pixels are first decoded to linear reflectance, averaged with the area weights over the valid masked pixels $\mathcal{M}_k^{(m)}$, and encoded back to sRGB:

$$
\bar{c}_k^{(m)} = \frac{\sum_{(i,j) \in \mathcal{M}_k^{(m)}} w_i \, c_{i,j}}{\sum_{(i,j) \in \mathcal{M}_k^{(m)}} w_i}, \qquad c \in \{R, G, B\} \text{ in linear light.}
$$

Averaging the encoded values directly makes every mean too dark, because the sRGB transfer curve is concave and the mean of encoded values falls below the encoding of the mean (Jensen's inequality). The error grows with the contrast inside a category. In January, Snow and Ice moves 0.3 ΔE₀₀ between the two methods and Oceans moves 0.6, because both are internally uniform. Total Earth moves 15.2, from a near-black `#28292d` to a mid grey `#565552`.

## 5. Borrowed colours

The what-if worlds cover the planet with one surface, so each needs a colour for places where that surface does not occur today. A world borrows its colour from today's pixels of the matching category. For every month, these pixels are averaged in linear light within 2° latitude bands, so a forest world at 60°N takes the colour of today's boreal forest in that month rather than a global forest mean.

<!-- To draft after review: minimum band weight (summed cos weight 50, about 50 equatorial pixels); fill order and codes (0 own band, 1 nearest band within 10°, 2 the other hemisphere six months later, 3 nearest band at any distance or month); snow-free borrowing for land worlds (grey-bright and bluish tests); texture from each band's luminance contrast. -->

## 6. Atmosphere levels

<!-- To draft: Paint (Rayleigh over the borrowed surface, today's clouds), Coupled (borrowed band clouds and aerosol), Climate (ExoPlaSim cloud ratio by the delta method, simulated snow cover snd/(snd+0.01), months aligned by declination); single scattering, 17° sun floor, cloud optical thickness 7.5, aerosol values unverified against Dubovik et al. (2002). -->

## 7. Projections

<!-- To draft: one paragraph each and why: Equal Earth month grid, Airocean net, Spilhaus one ocean, orthographic disks from the Sun's side, equirectangular category map, H3 cells on Equal Earth. -->

## 8. Validation

The model has one fitted parameter, an effective cloud reflectance chosen so that whole-Earth albedo matches the observed value. That fit constrains brightness but not colour balance, so the blue-to-red ratio is an independent prediction. DSCOVR EPIC photographs the full sunlit disk from a million miles away and provides the test.

Averaged over the year, the bare surface leans red, with a blue-to-red ratio of 0.889. The atmosphere alone raises it to 1.139. With clouds the model gives 0.995, against 1.041 from the camera, so the modelled planet is slightly less blue than the one EPIC records. The two chromaticities differ by at most 0.008 in any channel, on a quantity that was not fitted. The seasonal cycle is less accurate. Model and observation correlate at $r = 0.51$ across eleven months, and both are brightest in December, but the model is dimmest in September and the camera in August, and the modelled amplitude is 0.29 of the observed one. Three cloud days per month is thin sampling, and EPIC's published frames carry a display tone curve, so the two amplitudes are not directly comparable.

Long-term trends were checked against both MODIS satellites, Terra and Aqua. Every land category falls within twice the drift measured over deserts, which are radiometrically stable, and Total Land differs by 0.008 L* per decade between the two. Oceans is the exception: Terra reports +0.404 L* per decade and Aqua reports −0.234, which is not significant. The gap of 0.639 is eighteen times the 0.036 that separates the two satellites over deserts, and Terra is known to drift on dark targets. A study using one satellite would have reported a brightening ocean.

## 9. Limitations

<!-- To draft: visible-only albedo (implied temperatures illustrative); borrowed colours keep today's context (ocean world borrows today's sea ice, not its simulated sea ice); single-scattering simplifications; one model (ExoPlaSim T21), one run, zonal means; urban class describes low-density suburban fabric at 0.05°; 17° sun floor near the poles. -->
