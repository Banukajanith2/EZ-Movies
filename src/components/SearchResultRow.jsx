import { useNavigate } from "react-router-dom";
import { useSiteConfig } from "../context/SiteConfigContext";
import { useMediaActions } from "../hooks/useMediaActions";
import { PlaylistMenu, CreatePlaylistModal } from "./AddToPlaylist";
import { titlePath } from "../utils/slug";

const STAR =
  "M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z";

/**
 * One result in the navbar search box (F14). Uses only what TMDB's /search/multi already returns:
 * type · year · rating (votes) · language, title, genres (names from `genreNames`), and the
 * overview, clamped to 3 lines. ♥ / + on the right, like the poster cards.
 */
const SearchResultRow = ({ item, genreNames = {}, onOpen }) => {
  const navigate = useNavigate();
  const { isHidden } = useSiteConfig();
  const type = item.media_type === "tv" ? "tv" : "movie";
  const title = type === "tv" ? item.name : item.title;
  const date = type === "tv" ? item.first_air_date : item.release_date;
  const year = date ? date.split("-")[0] : null;
  const lang = item.original_language ? item.original_language.toUpperCase() : null;
  const rating = Number(item.vote_average) || 0;
  const votes =
    item.vote_count > 0
      ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(item.vote_count)
      : null;
  const genres = (item.genre_ids || []).map((g) => genreNames[g]).filter(Boolean).slice(0, 3);

  const actions = useMediaActions({
    id: Number(item.id),
    type,
    title,
    poster_path: item.poster_path,
    year,
    rating,
    language: lang,
  });

  const open = () => {
    onOpen?.();
    navigate(titlePath(type, title, item.id));
  };

  if (isHidden(type, item.id)) return null; // hidden in the admin panel (F18)
  return (
    <>
      <div
        className="sr-row"
        role="link"
        tabIndex={0}
        onClick={open}
        onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && open()}
      >
        <img
          className="sr-poster"
          src={item.poster_path ? `https://image.tmdb.org/t/p/w185${item.poster_path}` : `${import.meta.env.BASE_URL}no-movie.png`}
          alt={title}
          loading="lazy"
        />

        <div className="sr-body">
          <div className="sr-meta">
            <span className={`sr-type ${type === "tv" ? "is-tv" : ""}`}>{type === "tv" ? "TV Show" : "Movie"}</span>
            {year && <span>{year}</span>}
            {rating > 0 && (
              <span className="sr-rating" title={votes ? `TMDB rating from ${votes} votes` : "TMDB rating"}>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path fillRule="evenodd" d={STAR} clipRule="evenodd" />
                </svg>
                {rating.toFixed(1)}
                {votes && <span className="sr-votes">({votes})</span>}
              </span>
            )}
            {lang && <span>{lang}</span>}
          </div>

          <p className="sr-title">{title}</p>
          {genres.length > 0 && <p className="sr-genres">{genres.join(" · ")}</p>}
          <p className="sr-overview">{item.overview || "No description available yet."}</p>
        </div>

        <div className="sr-actions">
          <button
            type="button"
            onClick={actions.toggleFavorite}
            className={`ui-icon-btn ${actions.isFavorite ? "is-fav" : ""}`}
            aria-label={type === "tv" ? "Favorite TV Show" : "Favorite Movie"}
            title={actions.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
          >
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill={actions.isFavorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
            </svg>
          </button>
          <div className="relative">
            <button
              type="button"
              onClick={actions.toggleMenu}
              className={`ui-icon-btn ${actions.menuOpen ? "is-open" : ""}`}
              aria-label="Add to Playlist"
              title="Add to Playlist"
            >
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
              </svg>
            </button>
            <PlaylistMenu actions={actions} className="right-0 top-12" />
          </div>
        </div>
      </div>

      <CreatePlaylistModal actions={actions} itemLabel={type === "tv" ? "TV show" : "movie"} placeholder="e.g., Weekend Binge" />
    </>
  );
};

export default SearchResultRow;
