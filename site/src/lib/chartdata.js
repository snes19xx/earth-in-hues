// the original chart's colours: distinct, so each line can be told apart (oceans left out, as there)
export const DRIFT_COLOURS = {
  "Fresh Water": "#2196f3",
  "Snow and Ice": "#879cae",
  Deserts: "#c8a84b",
  Mountains: "#4d3e39",
  Forests: "#2e7d32",
  Grasslands: "#6ab04c",
  Shrublands: "#9bb42b",
  Croplands: "#e67e22",
  Wetlands: "#00897b",
  "Urban Areas": "#c0392b",
};

/** Seasonal drift from January for each palette category the original chart showed. */
export function driftSeries(worlds, palette) {
  return palette
    .filter((entry) => DRIFT_COLOURS[entry.key] && worlds.drift_categories[entry.key])
    .map((entry) => ({ name: entry.name, hex: DRIFT_COLOURS[entry.key], values: worlds.drift_categories[entry.key] }));
}
