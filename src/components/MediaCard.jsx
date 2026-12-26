import { useNavigate } from "react-router-dom";
import { useSiteConfig } from "../context/SiteConfigContext";
import { useMediaActions } from "../hooks/useMediaActions";
import { PlaylistMenu, CreatePlaylistModal } from "./AddToPlaylist";
import { srcSet } from "../utils/tmdbImage";
import { titlePath } from "../utils/slug";
import { formatDay } from "../utils/releases";
import RemindButton from "./RemindButton";

// Per-type differences (D5: MovieCard and TvCard were two copies of this card)
const TYPES = {
  movie: {
    tag: "MOVIE",
    badge: "Movie",
    badgeClass: "mcn-type-badge",
    favLabel: "Favorite Movie",
    itemLabel: "movie",
    placeholder: "e.g., Friday Night Thrillers",
  },
  tv: {
    tag: "TV",
    badge: "TV Show",
    badgeClass: "mcn-type-badge mcn-type-badge-tv",
    favLabel: "Favorite TV Show",
    itemLabel: "TV show",
    placeholder: "e.g., Weekend Binge",
  },
};

const Star = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#facc15" className={className} aria-hidden="true">
    <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z" clipRule="evenodd" />
  </svg>
);

const PlayIcon = ({ className }) => (
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
    <path fillRule="evenodd" d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" />
  </svg>
);

/**
 * THE poster card for movies and TV shows, used by every row, grid and list (F32). TMDB-shaped `item`.
 * `design` (owner, F34): "frame" in every grid (rating in a bump on the top edge, `mc-` CSS), "classic" in every
 * slider (poster with the title under it, `mcn-` CSS). Same content and buttons.
 * `comingSoon` (F13): the release date instead of year and language, plus a 🔔 reminder button.
 * `resume` ({ season, episode }, TV only) comes from Continue Watching: the card shows
 * "S2 · E3" and opens the show at that episode. `note` = an extra line (the role, on person pages).
 */
const MediaCard = ({ type, item, className = "", resume = null, note = null, comingSoon = false, design = "frame" }) => {
  const navigate = useNavigate();
  const { isHidden } = useSiteConfig();
  const t = TYPES[type] || TYPES.movie;
  const { id, vote_average, poster_path, original_language } = item;
  const title = type === "tv" ? item.name : item.title;
  const date = type === "tv" ? item.first_air_date : item.release_date;

  const year = date ? date.split("-")[0] : null;
  const lang = original_language === "en" ? "EN" : original_language?.toUpperCase();

  const handleClick = () => {
    const query = type === "tv" && resume?.season ? `?season=${resume.season}&episode=${resume.episode || 1}` : "";
    navigate(`${titlePath(type, title, id)}${query}`);
  };

  const actions = useMediaActions({
    id: Number(id),
    type,
    title,
    poster_path,
    year,
    rating: Number(vote_average),
    language: lang,
  });

  if (isHidden(type, id)) return null; // hidden in the admin panel (F18)

  const rated = vote_average > 0;

  const poster = (
    <img
      src={poster_path ? `https://image.tmdb.org/t/p/w500${poster_path}` : `${import.meta.env.BASE_URL}no-movie.png`}
      srcSet={srcSet(poster_path)}
      sizes="(min-width: 1024px) 230px, (min-width: 480px) 30vw, 45vw"
      alt={title}
      loading="lazy"
    />
  );

  const info = (
    <>
      <p className="mcn-title">{title}</p>
      <div className="mcn-meta">
        {type === "tv" && resume?.season && (
          <>
            <span className="mcn-resume">S{resume.season} · E{resume.episode || 1}</span>
            {(year || lang) && <span className="mcn-dot">•</span>}
          </>
        )}
        {comingSoon && date ? (
          <span className="mcn-date">{type === "tv" ? "Premieres" : "Out"} {formatDay(date)}</span>
        ) : (
          <>
            {year && <span>{year}</span>}
            {year && lang && <span className="mcn-dot">•</span>}
            {lang && <span>{lang}</span>}
          </>
        )}
      </div>
      {note && <p className="mcn-note" title={note}>{note}</p>}
    </>
  );

  const chips = (
    <>
      <button onClick={actions.toggleMenu} className="media-chip-btn" aria-label="Add to Playlist">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
        </svg>
      </button>

      <button
        onClick={actions.toggleFavorite}
        className={`media-chip-btn ${actions.isFavorite ? "is-fav" : ""}`}
        aria-label={t.favLabel}
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill={actions.isFavorite ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth={2}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
        </svg>
      </button>

      {comingSoon && (
        <RemindButton variant="chip" knownUpcoming item={{ id, type, title, poster_path }} />
      )}

    </>
  );

  return (
    <>
      {design === "frame" ? (
        <div
          className={`movie-card-new mc ${type === "tv" ? "is-tv" : ""} ${actions.menuOpen ? "is-open" : ""} ${className}`}
          onClick={handleClick}
        >
          {rated && <span className="mc-bump"><Star />{vote_average.toFixed(1)}</span>}
          <div className="mc-edge">
            <div className="mc-pic">
              {poster}
              <div className="mc-shade" />
              <div className="mc-low">
                <span className="mc-tag">{t.tag}</span>
                {info}
                <div className="mc-more">
                  <div>
                    <div className="mc-btns">
                      {chips}
                      <button className="media-chip-btn mc-play" aria-label="Watch"><PlayIcon /></button>
                    </div>
                  </div>
                </div>
              </div>
              <PlaylistMenu actions={actions} className="left-1/2 -translate-x-1/2 bottom-14 w-48 max-w-[94%]" />
            </div>
          </div>
        </div>
      ) : (
        <div className={`movie-card-new relative ${className}`} onClick={handleClick}>
          <div className="mcn-img-wrap">
            {poster}
            <div className="mcn-overlay">
              <div className="mcn-overlay-inner">
                {rated && <span className="mcn-rating"><Star className="w-5 h-5 shrink-0" />{vote_average.toFixed(1)}</span>}
                <div className="mcn-controls">
                  {chips}
                  <button className="mcn-play-btn" aria-label="Watch"><PlayIcon className="w-5 h-5" /></button>
                </div>
              </div>
            </div>
            <PlaylistMenu actions={actions} className="left-1/2 -translate-x-1/2 bottom-14 w-48" />
            <span className={t.badgeClass}>{t.badge}</span>
          </div>
          <div className="mcn-info">{info}</div>
        </div>
      )}

      {/* Portaled to <body>, so card/slider overflow can't clip it */}
      <CreatePlaylistModal actions={actions} itemLabel={t.itemLabel} placeholder={t.placeholder} />
    </>
  );
};

export default MediaCard;
