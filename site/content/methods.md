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

A band is given its own colour only if its pixels have a summed area weight of at least 100, about 100 pixels at the equator. Thinner bands are filled from elsewhere, in this order: the nearest such band within 10°, the same latitude in the other hemisphere six months later, and finally the nearest such band in any month. Each borrowed value keeps a code for its source. For the land worlds, pixels that read as snow are left out before averaging, either because they are bright and near grey or because they are bluer than they are red. Today's snow would otherwise appear on worlds that the simulation leaves dry. The filled table is then smoothed across latitude with a Gaussian of 3°, in which each band counts by its pixel weight, so that neighbouring bands blend rather than step.

A single colour per band would paint each world in flat stripes. Each band therefore carries the luminance contrast of its source pixels, measured as a coefficient of variation, and the band colour is modulated by smooth noise on the sphere at that contrast. The noise is lognormal, so no pixel turns black, and it is rescaled until every band keeps its borrowed mean.

## 6. Atmosphere levels

Each world is drawn at up to three levels, which differ in what sits between the surface and space. Every level adds Rayleigh scattering over the surface. Optical depth follows Hansen and Travis (1974) at the three MODIS bands that Blue Marble is built from (645, 555 and 469 nm), and thins with terrain height over a scale height of 8.5 km. The *paint* level adds today's observed clouds and nothing else. The *coupled* level replaces them with the world's own band-mean cloud amount, borrowed from today's pixels of the same category. This amount is drawn with today's cloud pattern rescaled to it, and an aerosol layer of the category's type is added. The *climate* level comes from ExoPlaSim 3.4.2 (Paradise and colleagues, 2022). Each world was run at T21 for 30 model years, and the mean of the last ten years is used. Today's observed clouds are scaled by the ratio of the world's simulated cloud cover to that of a present-day control run, per 2° band and month (the delta method). The land worlds also receive their simulated snow, with cover $f = d/(d + 0.01)$ for a snow depth $d$ in metres of water, as in the model's own albedo scheme. ExoPlaSim's output months are offset from the calendar by five (its sixth month holds January), so they are aligned by matching the model's solar declination to each calendar month.

Scattering is treated as a single-scattering layer that stays bounded at low sun, viewed from directly above. Aerosol scatters with a Henyey–Greenstein phase function. Its Ångström exponent, single-scattering albedo and asymmetry are typical AERONET values for dust, sea salt, organic and urban types, which have not yet been checked against Dubovik et al. (2002). Clouds use the two-stream albedo of a conservatively scattering layer with an asymmetry of 0.85. Their optical thickness is set to 7.5 rather than the MODIS value of about 12, so that the visible albedo of the whole Earth matches the observed 0.40. Near the poles and in polar night the maps are drawn as if the Sun were at least 17° above the horizon, because lower light carries too little signal for a colour.

## 7. Projections

Each map uses the projection that suits its question. The twelve monthly maps are drawn on Equal Earth, an equal-area projection, so the area a colour covers on the page matches its area on the globe. Fuller's Airocean net unfolds the globe onto the faces of an icosahedron, which keeps the continents in one piece with little distortion. The Spilhaus projection centres the world ocean and shows it as one body of water, which suits a planet whose colour is set mostly by its ocean. The disks are orthographic views from the Sun's side, centred on the latitude where the Sun stands overhead that month, which is how a distant observer would see each world.

The category-mean map is equirectangular because that is the 0.1° grid on which every average is computed, so each pixel on the map is one pixel of the analysis.

## 8. Validation

The model has one fitted parameter, an effective cloud reflectance chosen so that whole-Earth albedo matches the observed value. That fit constrains brightness but not colour balance, so the blue-to-red ratio is an independent prediction. DSCOVR EPIC photographs the full sunlit disk from a million miles away and provides the test.

Averaged over the year, the bare surface leans red, with a blue-to-red ratio of 0.889. The atmosphere alone raises it to 1.139. With clouds the model gives 0.995, against 1.041 from the camera, so the modelled planet is slightly less blue than the one EPIC records. The two chromaticities differ by at most 0.008 in any channel, on a quantity that was not fitted. The seasonal cycle is less accurate. Model and observation correlate at $r = 0.51$ across eleven months, and both are brightest in December, but the model is dimmest in September and the camera in August, and the modelled amplitude is 0.29 of the observed one. Three cloud days per month is thin sampling, and EPIC's published frames carry a display tone curve, so the two amplitudes are not directly comparable.

Long-term trends were checked against both MODIS satellites, Terra and Aqua. Every land category falls within twice the drift measured over deserts, which are radiometrically stable, and Total Land differs by 0.008 L* per decade between the two. Oceans is the exception: Terra reports +0.404 L* per decade and Aqua reports −0.234, which is not significant. The gap of 0.639 is eighteen times the 0.036 that separates the two satellites over deserts, and Terra is known to drift on dark targets. A study using one satellite would have reported a brightening ocean.

## 9. Limitations

The colours are visible-band reflectances, and the albedo derived from them is a visible albedo, not the broadband albedo that sets a planet's temperature. The what-if worlds borrow their surfaces from today's Earth, so they keep traces of today's geography: the ocean world carries today's sea ice rather than its simulated sea ice, and every world's texture follows the contrast of today's pixels. The atmosphere is a single-scattering approximation viewed from directly above, and the aerosol values are typical rather than measured.

The climate level rests on one model, one run per world and a coarse T21 grid, and it uses zonal means, so a world's clouds and snow vary with latitude but not longitude. Because the delta method scales today's cloud pattern, a world's clouds keep today's spatial structure. Finally, at the 0.05° resolution of MODIS land cover no pixel resolves a dense city, so the Urban Areas category describes low-density suburban land rather than urban land as a whole.
