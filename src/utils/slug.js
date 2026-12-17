/**
 * URL slugs (D2): "The Dark Knight" + 155 -> "the-dark-knight-155".
 * Pages read the TMDB id back from the last dash-separated part.
 */
export const slugify = (text, id) =>
  `${(text || "unknown")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "")}-${id}`;

/** "/movie/the-dark-knight-155" or "/tv/breaking-bad-1396" */
export const titlePath = (type, title, id) => `/${type === "tv" ? "tv" : "movie"}/${slugify(title, id)}`;

/** "/person/christian-bale-3894" */
export const personPath = (name, id) => `/person/${slugify(name, id)}`;

/** "the-dark-knight-155" -> "155" */
export const idFromSlug = (slug) => slug?.split("-").pop();
