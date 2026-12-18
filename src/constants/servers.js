/**
 * Streaming servers (third-party embed providers), shared by MoviePage and TVPage.
 *
 * The list is NOT in the code (owner, F18): it lives in Firestore (config/site.servers), is edited in
 * the admin panel (Servers tab) and reaches every visitor through SiteConfigProvider. Each entry is
 * { label, movie, tv, enabled } with URL templates using {id} (TMDB id), {season} and {episode}.
 * Before the list has loaded (first visit) or if it can't be loaded, there are no servers and the
 * watch pages say so.
 */

const fill = (template, values) =>
  template.replace(/\{(id|season|episode)\}/g, (_, key) => encodeURIComponent(values[key]));

/** Template entry -> { label, movie(id), tv(id, s, e) } as the watch pages use it. */
export const buildServer = (t) => ({
  label: t.label,
  movie: (id) => fill(t.movie, { id }),
  tv: (id, season, episode) => fill(t.tv, { id, season, episode }),
});

/** The servers users see: the enabled, well-formed entries of `templates`. */
export const activeServers = (templates) =>
  (Array.isArray(templates) ? templates : [])
    .filter((t) => t && t.enabled !== false && t.label && t.movie && t.tv)
    .map(buildServer);

/* Last-used server, remembered in this browser (shared by movie and TV pages).
   Stored by label, not index, so reordering, disabling or removing servers can't point it at the
   wrong provider; a label that no longer exists falls back to the first server. */
const SERVER_KEY = "ezm.server";

export function savedServerLabel() {
  try {
    return localStorage.getItem(SERVER_KEY) || "";
  } catch {
    return ""; // storage blocked (privacy mode, embedded webview)
  }
}

export function saveServerLabel(label) {
  try {
    localStorage.setItem(SERVER_KEY, label);
  } catch {
    /* not saved: the choice still applies to this page */
  }
}

/** Index of `label` in `servers`, or 0. */
export const serverIndex = (servers, label) => Math.max(0, servers.findIndex((s) => s.label === label));
