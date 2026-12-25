/** Helpers for TMDB people: search results (F26) and the person page. */
import { isNewsOrTalk } from "./newsTalk";

const ROLES = {
  Acting: "Actor",
  Directing: "Director",
  Writing: "Writer",
  Production: "Producer",
  Creator: "Creator",
};

/** "Acting" -> "Actor"; departments without a neat job title keep TMDB's own name. */
export const personRole = (department) => ROLES[department] || department || "Person";

/** Titles a search result is known for, e.g. "The Dark Knight, The Prestige". `isHidden` = titles hidden in the admin panel. */
export const knownForTitles = (person, isHidden = () => false) =>
  (person.known_for || [])
    .filter((t) => !isHidden(t.media_type, t.id) && !isNewsOrTalk(t))
    .map((t) => t.title || t.name)
    .filter(Boolean)
    .join(", ");

// Reality shows fill an actor's list with one-off guest spots (news and talk shows are never listed)
const REALITY = 10764;

/** Each title once, with every role in it ("Bruce Wayne / Batman" stays, two roles are joined). */
const uniqueTitles = (credits) => {
  const byKey = new Map();
  for (const c of credits) {
    if (!c.poster_path) continue;
    const key = `${c.media_type}-${c.id}`;
    const known = byKey.get(key);
    if (!known) byKey.set(key, { ...c, roles: c.character ? [c.character] : [] });
    else if (c.character && !known.roles.includes(c.character)) known.roles.push(c.character);
  }
  return [...byKey.values()];
};

/** combined_credits -> { movie, tv, directing, created } */
export const splitCredits = (credits, isHidden = () => false) => {
  const visible = (c) => !isHidden(c.media_type, c.id) && !isNewsOrTalk(c);
  const cast = uniqueTitles(
    (credits?.cast || []).filter((c) => visible(c) && !(c.genre_ids || []).includes(REALITY))
  );
  const byJob = (job) => uniqueTitles((credits?.crew || []).filter((c) => visible(c) && c.job === job));
  return {
    movie: cast.filter((c) => c.media_type === "movie"),
    tv: cast.filter((c) => c.media_type === "tv"),
    directing: byJob("Director"),
    created: byJob("Creator"),
  };
};

export const CREDIT_SORTS = [
  { value: "popular", label: "Most popular" },
  { value: "newest", label: "Newest" },
  { value: "rating", label: "Top rated" },
];

// vote_count = how well known a title is. TMDB's `popularity` is only what's trending this week
const byFame = (a, b) => (b.vote_count || 0) - (a.vote_count || 0) || (b.popularity || 0) - (a.popularity || 0);
const MIN_VOTES = 50; // below this a rating says little: those titles go last in "Top rated"
const dateOf = (c) => c.release_date || c.first_air_date || "";

export const sortCredits = (list, sort) => {
  const compare = {
    newest: (a, b) => dateOf(b).localeCompare(dateOf(a)) || byFame(a, b),
    rating: (a, b) =>
      Number(b.vote_count >= MIN_VOTES) - Number(a.vote_count >= MIN_VOTES) ||
      (b.vote_average || 0) - (a.vote_average || 0) ||
      byFame(a, b),
  };
  return [...list].sort(compare[sort] || byFame);
};
