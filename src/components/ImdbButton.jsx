import { useEffect, useState } from "react";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";

const ImdbButton = ({ id, mediaType = "movie", label = "Ratings", className = "" }) => {
  const [imdbId, setImdbId] = useState("");

  useEffect(() => {
    if (!id) return;

    // Clear old state instantly on ID/route changes
    setImdbId("");

    const formattedMediaType = 
      mediaType?.toLowerCase() === "tv" || mediaType?.toLowerCase() === "tvshow" 
        ? "tv" 
        : "movie";

    const controller = new AbortController();
    const fetchExternalIds = async () => {
      try {
        const endpoint = `${API_BASE_URL}/${formattedMediaType}/${id}/external_ids`;
        const data = await tmdbJson(endpoint, { signal: controller.signal }); // prefetched on watch pages (P3)
        if (data.imdb_id) {
          setImdbId(data.imdb_id);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Error fetching IMDb ID:", error);
      }
    };

    fetchExternalIds();
    return () => controller.abort();
  }, [id, mediaType]);

  if (!imdbId) return null;

  return (
    <a 
      href={`https://www.imdb.com/title/${imdbId}`}
      target="_blank"
      rel="noopener noreferrer"
      className={`ui-pill-btn ${className}`}
    >
      {/* Pure CSS IMDb Yellow Badge */}
      <span className="bg-[#f5c518] text-black font-black text-[11px] px-1.5 py-0.5 rounded-md tracking-tighter select-none">
        IMDb
      </span>
      <span>{label}</span>
    </a>
  );
};

export default ImdbButton;