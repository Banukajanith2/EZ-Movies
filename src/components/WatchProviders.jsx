import { useEffect, useState } from "react";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";

/** TMDB groups providers by ISO country code; these are the buckets we surface. */
const GROUPS = [
  { key: "flatrate", label: "Stream" },
  { key: "rent", label: "Rent" },
  { key: "buy", label: "Buy" },
];

/**
 * Legal "where to watch" providers for a title, from TMDB's /watch/providers.
 * TMDB sources this from JustWatch. The written "by JustWatch via TMDB" line was removed
 * at the owner's request (2026-12-18); the region badge in the header still links to the
 * title's TMDB watch page, which credits JustWatch.
 *
 * `bare`: render only the card's contents (used inside the TV page's rail tabs), with an
 * empty-state line instead of rendering nothing.
 */
const WatchProviders = ({ id, mediaType = "movie", region, bare = false }) => {
  const [data, setData] = useState(null);
  const [shownRegion, setShownRegion] = useState(null); // the country the data is actually for
  const [loading, setLoading] = useState(true);

  // Best-effort region guess from the browser locale (e.g. "en-GB" → "GB")
  const country =
    region ||
    (typeof navigator !== "undefined" && navigator.language?.split("-")[1]?.toUpperCase()) ||
    "US";

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setData(null);

    const type = mediaType?.toLowerCase() === "tv" ? "tv" : "movie";

    const controller = new AbortController();
    const fetchProviders = async () => {
      try {
        // prefetched on watch pages (P3)
        const json = await tmdbJson(`${API_BASE_URL}/${type}/${id}/watch/providers`, { signal: controller.signal });
        // No listing for the visitor's country: fall back to the US, and label it as US (B18)
        const region = json.results?.[country] ? country : json.results?.US ? "US" : null;
        setShownRegion(region);
        setData(region ? json.results[region] : null);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Error fetching watch providers:", error);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchProviders();
    return () => controller.abort();
  }, [id, mediaType, country]);

  if (loading && bare) {
    return (
      <div className="flex gap-2">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="w-10 h-10 rounded-xl bg-brand-text/10 animate-pulse" />
        ))}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="wp-card">
        <div className="wp-card-head"><span className="wp-card-title">Where to watch</span></div>
        <div className="wp-card-body flex gap-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-10 h-10 rounded-xl bg-brand-text/10 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const groups = GROUPS.map((g) => ({ ...g, items: data?.[g.key] || [] })).filter(
    (g) => g.items.length > 0
  );

  const regionTitle =
    shownRegion === country
      ? "Full availability on TMDB"
      : `Not listed for your country (${country}), showing ${shownRegion}. Full availability on TMDB`;

  const groupList = groups.map((group) => (
    <div key={group.key}>
      <p className="provider-group-label">{group.label}</p>
      <div className="provider-row">
        {group.items.map((provider) => (
          <a
            key={provider.provider_id}
            href={data.link}
            target="_blank"
            rel="noopener noreferrer"
            className="provider-chip"
            title={provider.provider_name}
            aria-label={`${group.label} on ${provider.provider_name}`}
          >
            <img
              src={`https://image.tmdb.org/t/p/w92${provider.logo_path}`}
              alt={provider.provider_name}
              loading="lazy"
            />
          </a>
        ))}
      </div>
    </div>
  ));

  if (bare) {
    if (groups.length === 0) {
      return <p className="wp-hint mt-0">Not available to stream, rent or buy in your region yet.</p>;
    }
    return (
      <div className="flex flex-col gap-3">
        {groupList}
        {data.link && (
          <p className="wp-hint mt-0">
            Showing{" "}
            <a href={data.link} target="_blank" rel="noopener noreferrer" className="provider-region-link" title={regionTitle}>
              {shownRegion}
            </a>{" "}
            availability.
          </p>
        )}
      </div>
    );
  }

  if (groups.length === 0) return null;

  return (
    <div className="wp-card">
      <div className="wp-card-head">
        <span className="wp-card-title">Where to watch</span>
        {data.link && (
          <a
            href={data.link}
            target="_blank"
            rel="noopener noreferrer"
            className="wp-card-count hover:brightness-110"
            title={regionTitle}
          >
            {shownRegion}
          </a>
        )}
      </div>

      <div className="wp-card-body flex flex-col gap-3">
        {groupList}
      </div>
    </div>
  );
};

export default WatchProviders;
