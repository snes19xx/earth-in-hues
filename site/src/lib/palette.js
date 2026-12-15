const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DEFAULT_MONTHS = [0, 3, 6, 9];

export function rgbOf(hex) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

/** Four month cards for one category; written labels from seasons.json where they exist. */
export function seasonCards(entry, labels) {
  const written = labels[entry.slug];
  const picks = written ?? DEFAULT_MONTHS.map((m) => [m, MONTH_NAMES[m]]);
  return picks.map(([month, title]) => ({
    month,
    title,
    subtitle: written ? MONTH_NAMES[month] : "",
    hex: entry.months[month],
    rgb: rgbOf(entry.months[month]),
  }));
}
