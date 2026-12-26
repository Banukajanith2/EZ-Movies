import { API_BASE_URL } from "../constants/tmdbapicall";
import { WITHOUT_NEWS_TALK } from "./newsTalk";
import { tmdbJson } from "./tmdbFetch";

/*
 * Release status from TMDB, used by reminders (F13): the bell, the 🔔 buttons and the Coming soon row.
 * Dates are TMDB's "YYYY-MM-DD" strings, compared as strings against the local date.
 * Both helpers go through tmdbJson, so repeated checks within 15 minutes are free.
 */

const pad = (n) => String(n).padStart(2, "0");

/** Local date as "YYYY-MM-DD" (`offsetDays` moves it, e.g. 1 = tomorrow). */
export const isoDay = (offsetDays = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** "2027-01-14" -> "Jan 14" (this year) or "Jan 14, 2027". */
export const formatDay = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(y !== new Date().getFullYear() && { year: "numeric" }),
  });
};

/** Episode code stored in a TV reminder's `seen`: "S2E5". */
export const episodeCode = (season, episode) => `S${season}E${episode}`;

export const parseEpisodeCode = (code) => {
  const m = /^S(\d+)E(\d+)$/.exec(code || "");
  return m ? { season: Number(m[1]), episode: Number(m[2]) } : null;
};

/** True when episode a comes after episode b. */
export const isLaterEpisode = (a, b) =>
  a.season !== b.season ? a.season > b.season : a.episode > b.episode;

const toEpisode = (ep) => ({
  season: ep.season_number,
  episode: ep.episode_number,
  code: episodeCode(ep.season_number, ep.episode_number),
  name: ep.name || "",
  air_date: ep.air_date || null,
});

/**
 * TV show: the latest episode that has aired, the next one, and whether the show has ended.
 * TMDB sometimes keeps an aired episode in `next_episode_to_air` for a day, so both fields are
 * checked for "aired" (air date today or earlier). Specials (season 0) are ignored.
 */
export async function getTvStatus(id, { signal } = {}) {
  const show = await tmdbJson(`${API_BASE_URL}/tv/${id}?language=en-US`, { signal });
  const today = isoDay();
  let latest = null;
  for (const ep of [show.last_episode_to_air, show.next_episode_to_air]) {
    if (!ep?.air_date || ep.air_date > today || !ep.season_number) continue;
    const e = toEpisode(ep);
    if (!latest || isLaterEpisode(e, latest)) latest = e;
  }
  const upcoming = show.next_episode_to_air;
  const next =
    upcoming && upcoming.season_number && (!upcoming.air_date || upcoming.air_date > today) ? toEpisode(upcoming) : null;
  return {
    title: show.name,
    poster_path: show.poster_path || null,
    latest,
    next,
    ended: show.status === "Ended" || show.status === "Canceled",
  };
}

// Earliest digital (TMDB release type 4) date of one country entry
const digitalDate = (country) =>
  (country?.release_dates || [])
    .filter((r) => r.type === 4 && r.release_date)
    .map((r) => r.release_date.slice(0, 10))
    .sort()[0] || null;

/**
 * Movie: the DIGITAL release (owner's choice: when it can be streamed), not the cinema date.
 * Digital date = the US type-4 release, else the earliest type-4 release anywhere.
 * When TMDB has no digital date, the movie counts as out once US streaming, rent or buy
 * providers list it (TMDB often never adds a type-4 date for smaller films).
 */
export async function getMovieStatus(id, { signal } = {}) {
  const m = await tmdbJson(
    `${API_BASE_URL}/movie/${id}?language=en-US&append_to_response=release_dates,watch/providers`,
    { signal }
  );
  const countries = m.release_dates?.results || [];
  const digital =
    digitalDate(countries.find((c) => c.iso_3166_1 === "US")) ||
    countries.map(digitalDate).filter(Boolean).sort()[0] ||
    null;
  const us = m["watch/providers"]?.results?.US;
  const streamable = !!(us && (us.flatrate || us.rent || us.buy || us.free || us.ads));
  const today = isoDay();
  // A known future digital date wins over provider listings (those can include pre-orders)
  const released = digital ? digital <= today : streamable;
  return {
    title: m.title,
    poster_path: m.poster_path || null,
    digital,
    released,
    releasedOn: released ? digital : null, // null = out, but TMDB has no digital date
    cinema: m.release_date || null,
  };
}

export const getReleaseStatus = (type, id, opts) =>
  type === "tv" ? getTvStatus(id, opts) : getMovieStatus(id, opts);


/** Coming soon row on the home page (F13): the most popular movies whose first release is still ahead (next 12 months, F31). */
export const comingSoonEndpoint = () =>
  `${API_BASE_URL}/discover/movie?language=en-US&include_adult=false&sort_by=popularity.desc` +
  `&primary_release_date.gte=${isoDay(1)}&primary_release_date.lte=${isoDay(365)}&page=1`;

/** Same window for TV (owner, 2026-12-18): the most popular new series whose first episode is still ahead. */
export const comingSoonTvEndpoint = () =>
  `${API_BASE_URL}/discover/tv?language=en-US&include_adult=false&${WITHOUT_NEWS_TALK}&include_null_first_air_dates=false&sort_by=popularity.desc` +
  `&first_air_date.gte=${isoDay(1)}&first_air_date.lte=${isoDay(365)}&page=1`;

/** "Latest Popular TV Shows": series that started in the last 12 months, most popular first (F28). */
export const latestTvEndpoint = () =>
  `${API_BASE_URL}/discover/tv?language=en-US&include_adult=false&${WITHOUT_NEWS_TALK}&sort_by=popularity.desc` +
  `&first_air_date.gte=${isoDay(-365)}&first_air_date.lte=${isoDay()}&vote_count.gte=10&page=1`;

/** "Trending Popular TV Shows" (F29): this week's trending list, two pages because news, talk and new series are dropped. */
export const trendingTvEndpoints = () =>
  [1, 2].map((page) => `${API_BASE_URL}/trending/tv/week?language=en-US&page=${page}`);

/** Started before the "Latest" row's 12 months, so no show is in both TV rows. */
export const isEarlierSeries = (show) => Boolean(show.first_air_date) && show.first_air_date < isoDay(-365);

/** For the movie rows (F31): TMDB's popular list also holds movies that aren't out yet; those belong in Coming soon. */
export const isOutMovie = (movie) => Boolean(movie.release_date) && movie.release_date <= isoDay();

/** Both Coming soon queries; MediaSlider merges them, alternating movie / TV. */
export const comingSoonEndpoints = () => [comingSoonEndpoint(), comingSoonTvEndpoint()];
