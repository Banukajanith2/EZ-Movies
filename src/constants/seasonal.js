/**
 * Seasonal themes (admin panel › Other settings). Stored in config/site.seasonal as { [id]: mode }:
 * "auto" = only in its season (the default when nothing is saved), "on" = always, "off" = never.
 * Add a new theme here and read it with seasonalActive(seasonal, id) where it is drawn.
 */
export const SEASONAL_THEMES = [
  { id: "snow", icon: "❄️", label: "Christmas snow", season: "December", inSeason: (d) => d.getMonth() === 11 },
];

export const SEASONAL_MODES = [
  ["auto", "Auto"],
  ["on", "On"],
  ["off", "Off"],
];

export const seasonalMode = (seasonal, id) => {
  const mode = seasonal?.[id];
  return mode === "on" || mode === "off" ? mode : "auto";
};

export function seasonalActive(seasonal, id, date = new Date()) {
  const mode = seasonalMode(seasonal, id);
  if (mode !== "auto") return mode === "on";
  return !!SEASONAL_THEMES.find((t) => t.id === id)?.inSeason(date);
}
