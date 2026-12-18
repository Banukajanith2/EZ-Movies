import { useEffect, useRef, useState } from "react";
import { srcSet } from "../utils/tmdbImage";
import TrailerButton from "./TrailerButton";
import ImdbButton from "./ImdbButton";
import ShareButton from "./ShareButton";
import { PlaylistMenu } from "./AddToPlaylist";
import RemindButton from "./RemindButton";

/**
 * Poster + details block under the player on the movie and TV watch pages (F6 redesign).
 *
 * Layout follows the usual streaming title page (Apple TV / Netflix / IMDb): one framed card,
 * poster on the left; on the right a kicker (type · genres), the title, ONE metadata line
 * (score · year · runtime/seasons · language), the actions, a 3-line overview and a compact
 * label/value fact list. Everything is sized to sit level with the poster.
 *
 * Props:
 *   type        "movie" | "tv"
 *   item        TMDB details object (id, poster_path, genres, overview, tagline, vote_average, vote_count)
 *   title       display title
 *   meta        strings for the metadata line, e.g. ["2008", "2h 32m", "EN"]
 *   facts       [{ key, value }] for the fact list (falsy values are skipped)
 *   actions     useMediaActions() result (favorite + playlist)
 *   onPlay      starts the player; playLabel e.g. "Play" / "Play S1 · E3"; playing hides it
 */
const TitleDetails = ({ type, item, title, meta = [], facts = [], actions, onPlay, playLabel = "Play", playing }) => {
  const [overviewOpen, setOverviewOpen] = useState(false);
  const isMovie = type === "movie";
  const placeholder = `${import.meta.env.BASE_URL}no-movie.png`;

  const score = item.vote_average ? Number(item.vote_average) : null;
  const tone = score == null ? "" : score >= 7 ? "is-good" : score >= 5 ? "is-mixed" : "is-poor";
  const votes =
    item.vote_count > 0
      ? new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(item.vote_count)
      : null;

  const genres = (item.genres || []).map((g) => g.name);
  const shownFacts = facts.filter((f) => f.value);
  const overview = item.overview || "";
  // The overview is clamped to 3 lines, or 5 once the Play button is gone (it fills the freed space).
  // "More" shows only when the clamp actually cuts text: measured, re-checked when the width changes.
  const overviewRef = useRef(null);
  const [overviewCut, setOverviewCut] = useState(false);
  useEffect(() => {
    const el = overviewRef.current;
    if (!el || overviewOpen) return;
    const check = () => setOverviewCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [overview, playing, overviewOpen]);
  const longOverview = overviewOpen || overviewCut;

  return (
    <section className={`td wp-rise ${isMovie ? "" : "td-tv"}`} style={{ "--d": "0.18s" }}>
      <div className="td-poster">
        <img
          src={item.poster_path ? `https://image.tmdb.org/t/p/w342${item.poster_path}` : placeholder}
          srcSet={srcSet(item.poster_path)}
          sizes="(min-width: 1024px) 240px, 170px"
          alt={title}
        />
      </div>

      <div className="td-info">
        <div className="td-top">
          <div className="td-head">
            <p className="td-kicker">
              <span className="td-type">{isMovie ? "Movie" : "TV Series"}</span>
              {genres.length > 0 && <span className="td-genres">{genres.join(" · ")}</span>}
            </p>

            <h1 className="td-title">{title}</h1>
            {item.tagline && <p className="td-tagline">{item.tagline}</p>}

            <div className="td-meta">
              {score != null && (
                <span className={`td-score ${tone}`} title={votes ? `TMDB rating from ${votes} votes` : "TMDB rating"}>
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z" clipRule="evenodd" />
                  </svg>
                  {score.toFixed(1)}
                  {votes && <span className="td-votes">({votes})</span>}
                </span>
              )}
              {meta.filter(Boolean).map((m) => (
                <span className="td-meta-item" key={m}>{m}</span>
              ))}
            </div>
          </div>

          <div className="td-side">
            <div className="td-links">
              <TrailerButton id={item.id} mediaType={type} label="Trailer" className="td-link td-link-trailer" />
              <ImdbButton id={item.id} mediaType={type} className="td-link td-link-imdb" />
            </div>
            <div className="td-icons">
              <button
                onClick={actions.toggleFavorite}
                className={`ui-icon-btn ${actions.isFavorite ? "is-fav" : ""}`}
                aria-label={isMovie ? "Favorite Movie" : "Favorite TV Show"}
                title={actions.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
              >
                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill={actions.isFavorite ? "currentColor" : "none"} stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
                </svg>
              </button>

              <div className="relative flex items-center justify-center">
                <button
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

              <RemindButton item={{ id: item.id, type, title, poster_path: item.poster_path }} />

              <ShareButton className="ui-icon-btn" />
            </div>
          </div>
        </div>

        {onPlay && (
          // Stays mounted after Play so it can fold away smoothly (grid rows 1fr → 0fr); inert once gone.
          <div className={`td-play-row ${playing ? "is-gone" : ""}`} inert={playing}>
            <div className="td-actions">
              <button type="button" className="td-play" onClick={onPlay}>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path fillRule="evenodd" d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" />
                </svg>
                {playLabel}
              </button>
            </div>
          </div>
        )}

        {overview && (
          <div className="td-overview-wrap">
            <p ref={overviewRef} className={`td-overview ${overviewOpen ? "" : playing ? "line-clamp-5" : "line-clamp-3"}`}>{overview}</p>
            {longOverview && (
              <button type="button" className="td-more" onClick={() => setOverviewOpen((v) => !v)}>
                {overviewOpen ? "Less" : "More"}
              </button>
            )}
          </div>
        )}

        {shownFacts.length > 0 && (
          <dl className="td-facts">
            {shownFacts.map((fact) => (
              <div className="td-fact" key={fact.key}>
                <dt>{fact.key}</dt>
                <dd title={String(fact.value)}>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
};

export default TitleDetails;
