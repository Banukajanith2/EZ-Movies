import { useState, useEffect, useCallback } from "react";
import { useSiteConfig } from "../context/SiteConfigContext";
import { useAutoplayInView } from "../hooks/useAutoplayInView";
import { titlePath } from "../utils/slug";
import { useMediaActions } from "../hooks/useMediaActions";
import { PlaylistMenu, CreatePlaylistModal } from "./AddToPlaylist";
import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Autoplay } from "swiper/modules";
import { useNavigate } from "react-router-dom";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";
import { isNewsOrTalk } from "../utils/newsTalk";
import { srcSet } from "../utils/tmdbImage";
import { formatDay, isoDay } from "../utils/releases";
import RemindButton from "./RemindButton";
import "swiper/css";
import "swiper/css/navigation";

// Firebase Context & Firestore Modules
import { useAuth } from "../context/AuthContext";

// comingSoon (F13): shows the release date instead of the year, plus a 🔔 reminder chip
const SliderCard = ({ item, comingSoon = false }) => {
  const navigate = useNavigate();


  // media_type is set for every item when the row is fetched (B25)
  const isMovie = item.media_type === "movie";
  const title = item.title || item.name;
  const year = (item.release_date || item.first_air_date || "").split("-")[0];
  const isTV = !item.title && item.name;
  const rating = item.vote_average;
  const episodeInfo = item.episode_count ? `${item.episode_count} eps` : null;
  const releaseDay = item.release_date || item.first_air_date;



  const handleClick = () => {
    navigate(titlePath(isMovie ? "movie" : "tv", title, item.id));
  };



  const currentItemPayload = {
    id: Number(item.id),
    type: isMovie ? "movie" : "tv",
    title: title,
    poster_path: item.poster_path,
    year: year,                        // already derived above
    rating: Number(rating) || 0,       // already derived above
    language: item.original_language === "en" ? "EN" : item.original_language?.toUpperCase() || null,
  };
  const actions = useMediaActions(currentItemPayload);




  return (
    <>
      <div className="media-slider-card" onClick={handleClick}>
        <div className="media-slider-card-img-wrap relative">
          <img
            src={
              item.poster_path
                ? `https://image.tmdb.org/t/p/w342${item.poster_path}`
                : `${import.meta.env.BASE_URL}no-movie.png`
            }
            srcSet={srcSet(item.poster_path)}
            sizes="(min-width: 1024px) 230px, (min-width: 768px) 22vw, 45vw"
            alt={title}
            loading="lazy"
          />
          <div className="media-slider-card-overlay">
            <div className="media-slider-card-overlay-inner">
              {rating > 0 && (
                <span className="media-card-rating">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="#facc15" className="w-5 h-5">
                    <path fillRule="evenodd" d="M10.788 3.21c.448-1.077 1.976-1.077 2.424 0l2.082 5.006 5.404.434c1.164.093 1.636 1.545.749 2.305l-4.117 3.527 1.257 5.273c.271 1.136-.964 2.033-1.96 1.425L12 18.354 7.373 21.18c-.996.608-2.231-.29-1.96-1.425l1.257-5.273-4.117-3.527c-.887-.76-.415-2.212.749-2.305l5.404-.434 2.082-5.005Z" clipRule="evenodd" />
                  </svg>
                  {rating.toFixed(1)}
                </span>
              )}
              
              <div className="flex items-center gap-1.5 matches-card-action-cluster">
                <button 
                  onClick={actions.toggleMenu}
                  className="media-chip-btn"
                  aria-label="Add to Playlist"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                  </svg>
                </button>

                <button 
                  onClick={actions.toggleFavorite}
                  className={`media-chip-btn ${actions.isFavorite ? "is-fav" : ""}`}
                  aria-label="Favorite Media Item"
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
                  <RemindButton
                    variant="chip"
                    knownUpcoming
                    item={{ id: item.id, type: isMovie ? "movie" : "tv", title, poster_path: item.poster_path }}
                  />
                )}

                <button className="media-card-play-btn" aria-label="Watch Details">
                  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                    <path fillRule="evenodd" d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          <PlaylistMenu actions={actions} className="left-1/2 -translate-x-1/2 bottom-14 w-48" />

          <div className={`media-type-tag ${isTV ? "media-type-tag-tv" : "media-type-tag-movie"}`}>
            {isTV ? "TV Show" : "Movie"}
          </div>
        </div>

        <div className="media-slider-card-info">
          <p className="media-slider-card-title">{title}</p>
          <div className="media-slider-card-meta">
            {comingSoon && releaseDay ? (
              <span className="media-slider-card-date">
                {isMovie ? "Out" : "Premieres"} {formatDay(releaseDay)}
              </span>
            ) : (
              year && <span>{year}</span>
            )}
            {episodeInfo && <><span className="text-gray-600">•</span><span>{episodeInfo}</span></>}
          </div>
        </div>
      </div>

      {/* ── 2. Wrapped the Modal Markup inside createPortal to escape Swiper's layout constraints ── */}
      <CreatePlaylistModal actions={actions} itemLabel="item" placeholder="e.g., Marathon List" />
    </>
  );
};

const ENDPOINTS = {
  popularMovies: `${API_BASE_URL}/movie/popular?language=en-US&vote_count.gte=500&page=1`,
  upcoming: `${API_BASE_URL}/movie/upcoming?language=en-US&page=1`,
};

/**
 * `endpoint`: one URL or a list. Lists are merged alternately, or one after the other with `inOrder` (pages of one ranking).
 * `keep`: optional filter(item); pass a module-level function, a new one per render would refetch.
 */
const MediaSlider = ({ title, endpoint, accentColor = "indigo", sectionRef, comingSoon = false, inOrder = false, keep }) => {
  const [allItems, setItems] = useState([]);
  // Titles hidden in the admin panel (F18) never show
  const { isHidden } = useSiteConfig();
  const items = allItems.filter((it) => !isHidden(it.media_type, it.id));
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const { currentUser } = useAuth();
  
  const safeId = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const nextId = `slider-next-${safeId}`;
  const prevId = `slider-prev-${safeId}`;

  const accentMap = {
    indigo: { title: "text-indigo-400", btn: "hover:bg-indigo-600", border: "border-indigo-500", dot: "bg-indigo-500" },
    amber: { title: "text-amber-400", btn: "hover:bg-amber-700", border: "border-amber-600", dot: "bg-amber-500" },
    cyan: { title: "text-cyan-500", btn: "hover:bg-cyan-700", border: "border-cyan-600", dot: "bg-cyan-500" },
    rose: { title: "text-rose-500", btn: "hover:bg-rose-600", border: "border-rose-500", dot: "bg-rose-500" },
  };

  const accent = accentMap[accentColor] || accentMap.indigo;

  // Autoplay only while the row is on screen (P7). App also passes a sectionRef of its own.
  const { viewRef, onSwiper } = useAutoplayInView();
  const setSectionEl = useCallback(
    (el) => {
      viewRef(el);
      if (sectionRef) sectionRef.current = el;
    },
    [viewRef, sectionRef]
  );

  // A string, so a list passed inline doesn't refetch on every render
  const endpointKey = Array.isArray(endpoint) ? endpoint.join("|") : endpoint;

  useEffect(() => {
    const controller = new AbortController();
    const fetchItems = async () => {
      setLoading(true);
      setFailed(false);
      try {
        // Throws on TMDB error payloads (401, 429…) instead of treating them as an empty
        // list. Recommendations are prefetched on watch pages (P3).
        // `endpoint` may be a list (Coming soon: movies + TV); the lists are merged alternately
        const urls = endpointKey.split("|");
        const pages = await Promise.all(urls.map((url) => tmdbJson(url, { signal: controller.signal })));
        if (controller.signal.aborted) return;
        const today = isoDay();
        const lists = pages.map((data, i) => {
          // Endpoints like /tv/popular don't tag items with media_type; take it from the URL (B25)
          const typeFromUrl = /\/tv(\/|\?)/.test(urls[i]) ? "tv" : /\/movie(\/|\?)/.test(urls[i]) ? "movie" : null;
          return (data.results || [])
            .filter((it) => !isNewsOrTalk(it) && (!keep || keep(it))) // recommendations can hold them (F27)
            // Coming soon: never show a title that's already out (TMDB dates can shift); skip ones without a poster
            .filter((it) => {
              if (!comingSoon) return true;
              const day = it.release_date || it.first_air_date;
              return day && day > today && it.poster_path;
            })
            .map((it) => ({ ...it, media_type: it.media_type || typeFromUrl || (it.title ? "movie" : "tv") }));
        });
        let merged = [];
        if (inOrder) {
          // A title can move from one page to the next between the two requests
          const all = lists.flat();
          merged = all.filter((it, i) => all.findIndex((o) => o.id === it.id) === i);
        } else {
          for (let i = 0; merged.length < 25 && lists.some((l) => i < l.length); i++) {
            lists.forEach((l) => l[i] && merged.push(l[i]));
          }
        }
        setItems(merged.slice(0, 25));
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error(`Error fetching ${title}:`, error);
        setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    fetchItems();
    return () => controller.abort();
  }, [endpointKey, title, retryKey, comingSoon, inOrder, keep]);

  if (!loading && !failed && items.length === 0) return null;

  return (
    <section className="media-slider-section" ref={setSectionEl}>
      <div className="media-slider-header">
        <div className="media-slider-title-row">
          <span className={`media-slider-dot ${accent.dot}`} />
          <h2 className={`media-slider-title ${accent.title}`}>{title}</h2>
        </div>
      </div>

      {failed && !loading ? (
        <div className="load-error" role="alert">
          <p>Couldn&apos;t load {title.toLowerCase()}.</p>
          <button type="button" className="load-error-retry" onClick={() => setRetryKey((k) => k + 1)}>
            Try again
          </button>
        </div>
      ) : loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 py-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="animate-pulse">
              <div className="media-slider-card-img-wrap bg-brand-text/10" />
              <div className="media-slider-card-info">
                <div className="h-3 w-4/5 rounded bg-brand-text/10 mb-2" />
                <div className="h-2.5 w-2/5 rounded bg-brand-text/10" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="relative media-slider-wrap">
          <Swiper
            modules={[Navigation, Autoplay]}
            spaceBetween={12}
            slidesPerView={2}
            loop={items.length > 5}
            speed={700}
            autoplay={{
              delay: 3500,
              disableOnInteraction: false,
              pauseOnMouseEnter: true,
            }}
            navigation={{
              nextEl: `.${nextId}`,
              prevEl: `.${prevId}`,
            }}
            breakpoints={{
              480: { slidesPerView: 3, spaceBetween: 14 },
              768: { slidesPerView: 4, spaceBetween: 16 },
              1024: { slidesPerView: 5, spaceBetween: 18 },
            }}
            onSwiper={onSwiper}
            className="w-full py-3"
          >
            {items.map((item) => (
              <SwiperSlide key={`${currentUser?.uid || "guest"}-${item.id}`}>
                <SliderCard item={item} comingSoon={comingSoon} />
              </SwiperSlide>
            ))}
          </Swiper>

          {/* Nav Buttons */}
          <button className={`slider-nav-btn slider-nav-prev ${prevId} ${accent.btn}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
          </button>
          <button className={`slider-nav-btn slider-nav-next ${nextId} ${accent.btn}`}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
            </svg>
          </button>
        </div>
      )}
    </section>
  );
};

export { ENDPOINTS };
export default MediaSlider;