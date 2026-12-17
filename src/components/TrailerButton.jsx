import { useEffect, useState } from "react";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";

const TrailerButton = ({ id, mediaType = "movie", label = "Watch Trailer", className = "" }) => {
  const [trailerKey, setTrailerKey] = useState("");

  useEffect(() => {
    if (!id) return;

    // 1. Clear old trailer keys immediately when the ID or media type changes
    setTrailerKey("");

    // 2. Sanitize mediaType strings defensively (e.g., handles "tv", "tvShow", "TV")
    const formattedMediaType = 
      mediaType?.toLowerCase() === "tv" || mediaType?.toLowerCase() === "tvshow" 
        ? "tv" 
        : "movie";

    const controller = new AbortController();
    const fetchTrailer = async () => {
      try {
        const endpoint = `${API_BASE_URL}/${formattedMediaType}/${id}/videos`;
        const data = await tmdbJson(endpoint, { signal: controller.signal }); // prefetched on watch pages (P3)
        
        if (data.results && data.results.length > 0) {
          // 3. Robust fallback chain tailored for TV Show tagging conventions
          const trailer = data.results.find(
            (vid) => vid.site === "YouTube" && vid.type === "Trailer" && vid.official === true
          ) || data.results.find(
            (vid) => vid.site === "YouTube" && vid.type === "Trailer"
          ) || data.results.find(
            (vid) => vid.site === "YouTube" && vid.type === "Teaser" && vid.official === true
          ) || data.results.find(
            (vid) => vid.site === "YouTube" && vid.type === "Teaser"
          ) || data.results.find(
            (vid) => vid.site === "YouTube"
          );

          if (trailer) {
            setTrailerKey(trailer.key);
          }
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Error fetching trailer:", error);
      }
    };

    fetchTrailer();
    return () => controller.abort();
  }, [id, mediaType]);

  if (!trailerKey) return null;

  return (
    <a 
      href={`https://www.youtube.com/watch?v=${trailerKey}`}
      target="_blank"
      rel="noopener noreferrer"
      className={`ui-pill-btn ${className}`}
    >
      <svg className="text-red-500 fill-current" viewBox="0 0 24 24">
        <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
      </svg>
      {label}
    </a>
  );
};

export default TrailerButton;