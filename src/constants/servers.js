/**
 * Streaming servers (third-party embed providers), shared by MoviePage and TVPage (D3).
 * One entry per provider: `movie(id)` and `tv(id, season, episode)` build the embed URLs.
 * They're tried in order: if one is down, the user picks another (S on the keyboard = next).
 * These domains change or die often; most updates to this project are edits to this list.
 */
export const SERVERS = [
  {
    label: "VidSrc",
    movie: (id) => `https://vidsrc.mov/embed/movie/${id}`,
    tv: (id, s, e) => `https://vidsrc.mov/embed/tv/${id}/${s}/${e}`,
  },
  {
    label: "EmbosTop",
    movie: (id) => `https://embos.top/movie/?mid=${id}`,
    tv: (id, s, e) => `https://embos.top/tv/?mid=${id}&s=${s}&e=${e}`,
  },
  {
    label: "VidSrc 2",
    movie: (id) => `https://vidsrc.to/embed/movie/${id}`,
    tv: (id, s, e) => `https://vidsrc.to/embed/tv/${id}/${s}/${e}`,
  },
  {
    label: "VidKing",
    movie: (id) => `https://www.vidking.net/embed/movie/${id}`,
    tv: (id, s, e) => `https://www.vidking.net/embed/tv/${id}/${s}/${e}`,
  },
  {
    label: "2Embed",
    movie: (id) => `https://www.2embed.cc/embed/${id}`,
    tv: (id, s, e) => `https://www.2embed.cc/embedtv/${id}&s=${s}&e=${e}`,
  },
  {
    label: "MultiEmbed",
    movie: (id) => `https://multiembed.mov/?video_id=${id}&tmdb=1`,
    tv: (id, s, e) => `https://multiembed.mov/?video_id=${id}&tmdb=1&s=${s}&e=${e}`,
  },
  {
    label: "VidPlus",
    movie: (id) => `https://player.vidplus.to/embed/movie/${id}`,
    tv: (id, s, e) => `https://player.vidplus.to/embed/tv/${id}/${s}/${e}`,
  },
  {
    label: "Vid Easy",
    movie: (id) => `https://player.videasy.net/movie/${id}`,
    tv: (id, s, e) => `https://player.videasy.net/tv/${id}/${s}/${e}`,
  },
  {
    label: "VidLink",
    movie: (id) => `https://vidlink.pro/movie/${id}`,
    tv: (id, s, e) => `https://vidlink.pro/tv/${id}/${s}/${e}`,
  },
  {
    label: "VidFast",
    movie: (id) => `https://vidfast.pro/movie/${id}`,
    tv: (id, s, e) => `https://vidfast.pro/tv/${id}/${s}/${e}`,
  },
  {
    label: "VidCore",
    movie: (id) => `https://vidcore.org/embed/movie/${id}`,
    tv: (id, s, e) => `https://vidcore.org/embed/tv/${id}/${s}/${e}`,
  },
  {
    label: "VidSrc PM",
    movie: (id) => `https://vidsrc.pm/embed/movie/${id}`,
    tv: (id, s, e) => `https://vidsrc.pm/embed/tv/${id}/${s}/${e}`,
  },
];

/* Last-used server, remembered in this browser (shared by movie and TV pages).
   Stored by label, not index, so reordering or removing entries above can't point it at the
   wrong provider; a label that no longer exists falls back to the first server. */
const SERVER_KEY = "ezm.server";

export function savedServerIndex() {
  try {
    const i = SERVERS.findIndex((s) => s.label === localStorage.getItem(SERVER_KEY));
    return i === -1 ? 0 : i;
  } catch {
    return 0; // storage blocked (privacy mode, embedded webview)
  }
}

export function saveServer(index) {
  try {
    localStorage.setItem(SERVER_KEY, SERVERS[index].label);
  } catch {
    /* not saved: the choice still applies to this page */
  }
}
