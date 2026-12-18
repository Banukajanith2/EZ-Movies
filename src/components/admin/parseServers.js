/**
 * Reads a server list out of a .txt / .md file for the admin panel's "Import from file" (F18).
 * Understands, in any mix:
 *   VidSrc | https://vidsrc.mov/embed/movie/{id} | https://vidsrc.mov/embed/tv/{id}/{season}/{episode}
 *   | VidSrc | https://… | https://… |                  (Markdown table rows; header/separator rows are ignored)
 *   ## VidSrc  /  - **VidSrc**  /  Name: VidSrc         (a name line, URLs on the next lines)
 *   Movie: https://…   TV: https://…                     (labelled URL lines)
 *   label: "VidSrc", movie: (id) => `https://…/${id}`  (the old servers.js format)
 *   https://…  (bare URLs: grouped by website, named after it)
 * Placeholders are normalised to {id}, {season}, {episode} (${id}, {tmdb}, ${s}, {s}, ${e}, {ep}, …).
 * A URL is a TV URL when it has a season/episode placeholder or says tv; otherwise a movie URL.
 * Returns [{ label, movie, tv, enabled }] (movie or tv may be "" when the file had only one).
 * enabled is false when a line of the server ends with "(off)" (what Export writes for servers that are off).
 */
const PLACEHOLDERS = [
  [/\$\{\s*(?:id|tmdb|tmdbid|tmdb_id|mid)\s*\}/gi, "{id}"],
  [/\{\s*(?:tmdb|tmdbid|tmdb_id|mid|ID|Id)\s*\}/g, "{id}"],
  [/\$\{\s*(?:s|season|seasonnumber|season_number|sea)\s*\}/gi, "{season}"],
  [/\{\s*(?:s|season_number|seasonnumber|sea)\s*\}/gi, "{season}"],
  [/\$\{\s*(?:e|ep|episode|episodenumber|episode_number)\s*\}/gi, "{episode}"],
  [/\{\s*(?:e|ep|episode_number|episodenumber)\s*\}/gi, "{episode}"],
];
const URL_RE = /https?:\/\/[^\s"'`<>|)\]]+/g;
const KEYWORD = /^(movies?|films?|tv|tv\s*shows?|series|shows?|episodes?)$/i;

const normalise = (url) => {
  let u = url.replace(/[.,;:]+$/, "");
  for (const [re, to] of PLACEHOLDERS) u = u.replace(re, to);
  return u;
};

const isTvUrl = (url, hint) =>
  hint === "tv" ? true : hint === "movie" ? false : /\{season\}|\{episode\}/.test(url) || /\/tv\b|embedtv|[?&/]tv[=/]/i.test(url);

const hostLabel = (url) => {
  try {
    return new URL(url.replace(/\{[a-z]+\}/g, "1")).hostname.replace(/^(www|player|embed)\./, "");
  } catch {
    return "Server";
  }
};

// "- **VidSrc** :", "## VidSrc", "Name: VidSrc", 'label: "VidSrc",' -> "VidSrc"
function cleanLabel(raw) {
  let t = raw
    .replace(/(?:^|[\s,{])(?:label|name|server|title)\s*[:=]\s*/i, " ")
    .replace(/["'`*_#>[\]{}()]/g, " ")
    .replace(/^\s*\d+[.)]\s+/, "") // list numbering "1. " / "2) " (not the 2 in "2Embed")
    .replace(/^[\s\-–—•·|:=]+/, "")
    .replace(/[\s\-–—•·|:=,]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (/=>|\bmovie\s*:|\btv\s*:/i.test(raw) && !/(?:label|name)\s*[:=]/i.test(raw)) t = "";
  return t && t.length <= 40 && /[a-z]/i.test(t) && !KEYWORD.test(t) && !/^https?:/i.test(t) ? t : "";
}

export function parseServers(text) {
  const groups = []; // { label, movie, tv, named }
  let pending = ""; // name from a line without URLs, used by the URLs that follow

  const groupFor = (label, named) => {
    const key = label.toLowerCase();
    let g = groups.find((x) => x.key === key && (!x.movie || !x.tv));
    if (!g) {
      g = { key, label, movie: "", tv: "", named };
      groups.push(g);
    }
    return g;
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^\|?\s*:?-{3,}/.test(line)) continue; // blank / markdown table separator
    const urls = line.match(URL_RE) || [];

    if (!urls.length) {
      const label = cleanLabel(line);
      // A table header row like "| Name | Movie | TV |" isn't a server name
      if (label && !/^\|.*\|$/.test(line)) pending = label;
      continue;
    }

    const beforeFirst = line.slice(0, line.indexOf(urls[0]));
    const inline = /^\|/.test(line) ? cleanLabel(line.split("|").filter(Boolean)[0] || "") : cleanLabel(beforeFirst);

    urls.forEach((rawUrl, i) => {
      const url = normalise(rawUrl);
      // "movie:" / "TV:" just before this URL decides its kind
      const prefix = line.slice(i === 0 ? 0 : line.indexOf(urls[i - 1]) + urls[i - 1].length, line.indexOf(rawUrl));
      const hint = /\b(tv|series|shows?|episodes?)\b\s*[:=(|-]?[^a-z]*$/i.test(prefix)
        ? "tv"
        : /\b(movies?|films?)\b\s*[:=(|-]?[^a-z]*$/i.test(prefix)
          ? "movie"
          : null;
      const label = inline || pending || hostLabel(url);
      const g = groupFor(label, !!(inline || pending));
      const slot = isTvUrl(url, hint) ? "tv" : "movie";
      if (g[slot]) {
        // Slot taken: a new server with the same name (or bare URLs from the same site)
        const fresh = { key: g.key, label: g.label, movie: "", tv: "", named: g.named };
        fresh[slot] = url;
        groups.push(fresh);
      } else {
        g[slot] = url;
      }
    });
    if (/\(off\)\s*$/i.test(line)) groups[groups.length - 1].off = true;
    // A name line applies to the server that follows it, until that server is complete
    const last = groups[groups.length - 1];
    if (pending && last && last.movie && last.tv) pending = "";
  }

  return groups.map(({ label, movie, tv, off }) => ({ label, movie, tv, enabled: !off }));
}
