/**
 * News and talk shows are left out of every list (owner, F27): rows, hero, browse, person pages.
 * The TV genre filters "News" / "Talk" show them, and searching by name always finds them. A user's own lists (favorites, playlists,
 * Continue watching, reminders) and direct links keep working.
 */
const NEWS_TALK_GENRES = [10763, 10767]; // TMDB TV genres; movies don't have them

export const isNewsOrTalk = (item) => (item.genre_ids || []).some((g) => NEWS_TALK_GENRES.includes(g));

/** For /discover/tv URLs. The other TMDB lists can't exclude genres: filter those with isNewsOrTalk. */
export const WITHOUT_NEWS_TALK = `without_genres=${NEWS_TALK_GENRES.join(",")}`;

/** Leaves them out of a /discover/tv URL object, unless `genres` (the picked ids) asks for one of them. */
export const excludeNewsAndTalk = (url, genres = []) => {
  if (!genres.some((g) => NEWS_TALK_GENRES.includes(Number(g)))) {
    url.searchParams.set("without_genres", NEWS_TALK_GENRES.join(","));
  }
};
