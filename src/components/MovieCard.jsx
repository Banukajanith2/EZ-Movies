import { useMediaActions } from "../hooks/useMediaActions";
import { PlaylistMenu, CreatePlaylistModal } from "./AddToPlaylist";
import { srcSet } from "../utils/tmdbImage";
import { useNavigate } from "react-router-dom";

const MovieCard = ({
  movie: {
    id,
    title,
    vote_average,
    poster_path,
    release_date,
    original_language,
  },
  className = "",
}) => {
  const navigate = useNavigate();



  const createSlug = (title, id) => {
    const slug = (title || "unknown")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    return `${slug}-${id}`;
  };

  const handleClick = () => {
    navigate(`/movie/${createSlug(title, id)}`);
  };



  // Move data parsing logic UP so the payload can access them safely
  const year = release_date ? release_date.split("-")[0] : null;
  const lang = original_language === "en" ? "EN" : original_language?.toUpperCase();

  // ── Extended Payload Object ──
  const currentItemPayload = {
    id: Number(id),
    type: "movie",
    title: title,
    poster_path: poster_path,
    year: year,                          // Added field
    rating: Number(vote_average),        // Added field
    language: lang                       // Added field
  };
  const actions = useMediaActions(currentItemPayload);




  return (
    <>
      <div className={`movie-card-new relative ${className}`} onClick={handleClick}>

        {/* ── Poster image wrap ── */}
        <div className="mcn-img-wrap relative">
          <img
            src={poster_path ? `https://image.tmdb.org/t/p/w500${poster_path}` : `${import.meta.env.BASE_URL}no-movie.png`}
            srcSet={srcSet(poster_path)}
            sizes="(min-width: 1024px) 210px, (min-width: 480px) 30vw, 45vw"
            alt={title}
            loading="lazy"
          />

          {/* Hover overlay */}
          <div className="mcn-overlay">
            <div className="mcn-overlay-inner">
              
              {/* Vote/Rating Counter */}
              {vote_average > 0 && (
                <span className="mcn-rating">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#facc15" className="w-5 h-5 shrink-0">
                    <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z" clipRule="evenodd" />
                  </svg>
                  {vote_average.toFixed(1)}
                </span>
              )}

              {/* Controls Cluster */}
              <div className="movie-controls">
                
                {/* Playlist Addition Plus Button */}
                <button 
                  onClick={actions.toggleMenu}
                  className="media-chip-btn"
                  aria-label="Add to Playlist"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </button>

                {/* Heart Favorite Button */}
                <button 
                  onClick={actions.toggleFavorite}
                  className={`media-chip-btn ${actions.isFavorite ? "is-fav" : ""}`}
                  aria-label="Favorite Movie"
                >
                  <svg 
                    xmlns="http://www.w3.org/2000/svg" 
                    viewBox="0 0 24 24" 
                    fill={actions.isFavorite ? "currentColor" : "none"} 
                    stroke="currentColor" 
                    strokeWidth={2} 
                    className="w-4 h-4"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
                  </svg>
                </button>

                {/* Standard Play Button */}
                <button className="mcn-play-btn" aria-label="Watch">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path fillRule="evenodd" d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
              
            </div>
          </div>

          {/* ── Dropdown Options Menu ── */}
          <PlaylistMenu actions={actions} className="left-1/2 -translate-x-1/2 bottom-14 w-48" />

          <span className="mcn-type-badge">Movie</span>
        </div>

        {/* ── Info below poster ── */}
        <div className="mcn-info">
          <p className="mcn-title">{title}</p>
          <div className="mcn-meta">
            {year && <span>{year}</span>}
            {year && lang && <span className="text-gray-600">•</span>}
            {lang && <span>{lang}</span>}
          </div>
        </div>
      </div>

      {/* ── Playlist Creation Modal (Portaled to body to completely prevent layout clipping) ── */}
      <CreatePlaylistModal actions={actions} itemLabel="movie" placeholder="e.g., Friday Night Thrillers" />
    </>
  );
};

export default MovieCard;