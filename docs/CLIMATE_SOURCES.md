# Climate level sources

The Climate level replaces each world's borrowed cloud cover with zonal cloud fraction
from published model runs. No numbers are invented: a world without a usable published
profile shows its Climate level as unavailable (`pipeline/earthhues/climate_levels.json`).

As of 2026-12-14 every world is unavailable. What exists, world by world:

## Ocean

Blackburn, M., et al. (2013). The Aqua-Planet Experiment (APE): CONTROL SST simulation.
*J. Meteor. Soc. Japan*, 91A, 17–56. doi:10.2151/jmsj.2013-A02 (open access).

- Text, p. 40: global cloud fraction "varies by a factor of almost two, from a particularly
  high value in AGU (0.87) to less than 0.55 in a cluster of four models". Fig. 11 shows
  each model's global value.
- Fig. 12, p. 41: zonal-time average cloud fraction for each model. There is no ensemble
  mean, and the text gives no zonal values, only that cloud fraction "varies by more than a
  factor of two in both the sub-tropical and polar regions", with three outliers below 0.4
  in the subtropics.
- To use it: digitise each model's curve in Fig. 12 (e.g. with WebPlotDigitizer), take the
  median per latitude, and record the spread. Not done, because reading a median off
  overlapping curves by eye would not be a published number.

## Forest, Grass, Farm

Bala, G., et al. (2007). Combined climate and carbon-cycle effects of large-scale
deforestation. *PNAS*, 104(16), 6550–6555. Not yet checked for zonal cloud fraction.

## Ice

Snowball-Earth GCM runs. Not yet searched.

## Desert

Desert-world and land-planet runs. Not yet searched.

## City

No published global-city climate run is expected.
