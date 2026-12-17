import { useState } from "react";
import { srcSet } from "../utils/tmdbImage";

// Owner: show at most 5 seasons; the rest behind "Show all"
const COLLAPSED_COUNT = 5;

/**
 * Season-by-season overview for a series. Selecting a card drives the player's
 * season, so this doubles as navigation rather than being a dead info panel.
 */
const SeasonsOverview = ({ seasons = [], selectedSeason, onSelectSeason }) => {
  const [expanded, setExpanded] = useState(false);
  const real = seasons.filter((s) => s.season_number > 0);
  if (real.length === 0) return null;
  const canCollapse = real.length > COLLAPSED_COUNT;
  const shown = expanded || !canCollapse ? real : real.slice(0, COLLAPSED_COUNT);

  return (
    <section className="mt-10">
      <div className="flex items-baseline gap-3 flex-wrap">
        <h2 className="section-heading">Seasons</h2>
        <span className="section-count">{real.length}</span>
      </div>

      <div className="season-grid">
        {shown.map((season) => {
          const year = season.air_date ? season.air_date.split("-")[0] : null;
          const isActive = season.season_number === selectedSeason;

          return (
            <button
              key={season.id}
              onClick={() => onSelectSeason?.(season.season_number)}
              className={`season-card ${isActive ? "is-active" : ""}`}
              aria-pressed={isActive}
            >
              <span className="season-poster">
                {season.poster_path ? (
                  <img
                    src={`https://image.tmdb.org/t/p/w154${season.poster_path}`}
                    srcSet={srcSet(season.poster_path)}
                    sizes="60px"
                    alt={season.name}
                    loading="lazy"
                  />
                ) : (
                  <span className="season-poster-fallback">S{season.season_number}</span>
                )}
              </span>

              <span className="season-info">
                {isActive && <span className="season-badge">Watching</span>}
                <span className="season-name">{season.name}</span>
                <span className="season-meta">
                  {[year, season.episode_count ? `${season.episode_count} eps` : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
            </button>
          );
        })}
      </div>

      {canCollapse && (
        <div className="flex justify-center mt-4">
          <button className="wp-ghost-btn" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded}>
            {expanded ? "Show fewer seasons" : `Show all ${real.length} seasons`}
          </button>
        </div>
      )}
    </section>
  );
};

export default SeasonsOverview;
