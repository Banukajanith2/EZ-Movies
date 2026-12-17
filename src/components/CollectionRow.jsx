import { useEffect, useState } from "react";
import { titlePath } from "../utils/slug";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";
import { srcSet } from "../utils/tmdbImage";


/**
 * Franchise navigation for films that belong to a TMDB collection.
 *
 * `belongs_to_collection` is already on the movie payload; this fetches
 * /collection/{id} for the sibling films. Renders nothing when a film isn't
 * part of a collection, which is the common case.
 */
const CollectionRow = ({ collection, currentMovieId }) => {
  const navigate = useNavigate();
  const [parts, setParts] = useState([]);
  const [loading, setLoading] = useState(true);

  const collectionId = collection?.id;

  useEffect(() => {
    if (!collectionId) return;
    setLoading(true);
    setParts([]);

    const controller = new AbortController();
    const fetchCollection = async () => {
      try {
        const data = await tmdbJson(`${API_BASE_URL}/collection/${collectionId}?language=en-US`, {
          signal: controller.signal,
        });

        // Oldest first; undated entries (unreleased sequels) sort to the end.
        // Copy first: the cached response is shared (P5).
        const ordered = [...(data.parts || [])].sort((a, b) =>
          (a.release_date || "9999").localeCompare(b.release_date || "9999")
        );
        setParts(ordered);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Error fetching collection:", error);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchCollection();
    return () => controller.abort();
  }, [collectionId]);

  if (!collectionId) return null;
  if (!loading && parts.length < 2) return null;

  return (
    <section className="mt-10">
      <div className="flex items-baseline gap-3 flex-wrap">
        <h2 className="section-heading">{collection.name}</h2>
        {!loading && <span className="section-count">{parts.length}</span>}
      </div>

      <div className="season-grid">
        {loading
          ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="season-card animate-pulse">
                <div className="season-poster" />
                <div className="season-info">
                  <div className="h-3 w-4/5 rounded bg-brand-text/10" />
                  <div className="h-2.5 w-2/5 rounded bg-brand-text/10 mt-2" />
                </div>
              </div>
            ))
          : parts.map((part) => {
              const isCurrent = Number(part.id) === Number(currentMovieId);
              const year = part.release_date ? part.release_date.split("-")[0] : "TBA";

              return (
                <button
                  key={part.id}
                  onClick={() => navigate(titlePath("movie", part.title, part.id))}
                  className={`season-card ${isCurrent ? "is-active" : ""}`}
                  aria-current={isCurrent ? "true" : undefined}
                >
                  <span className="season-poster">
                    {part.poster_path ? (
                      <img
                        src={`https://image.tmdb.org/t/p/w342${part.poster_path}`}
                        srcSet={srcSet(part.poster_path)}
                        sizes="(min-width: 1024px) 230px, (min-width: 640px) 30vw, 45vw"
                        alt={part.title}
                        loading="lazy"
                      />
                    ) : (
                      <span className="season-poster-fallback">{year}</span>
                    )}
                    {isCurrent && <span className="season-badge">You're here</span>}
                  </span>

                  <span className="season-info">
                    <span className="season-name">{part.title}</span>
                    <span className="season-meta">
                      {[year, part.vote_average > 0 ? `★ ${part.vote_average.toFixed(1)}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                </button>
              );
            })}
      </div>
    </section>
  );
};

export default CollectionRow;
