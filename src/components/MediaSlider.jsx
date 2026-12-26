import { useState, useEffect, useCallback } from "react";
import { useSiteConfig } from "../context/SiteConfigContext";
import { useAutoplayInView } from "../hooks/useAutoplayInView";
import MediaCard from "./MediaCard";
import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Autoplay } from "swiper/modules";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";
import { isNewsOrTalk } from "../utils/newsTalk";
import { isoDay } from "../utils/releases";
import "swiper/css";
import "swiper/css/navigation";

// Firebase Context & Firestore Modules
import { useAuth } from "../context/AuthContext";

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
              <div className="mcn-img-wrap bg-brand-text/10" />
              <div className="mcn-info">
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
                <MediaCard type={item.media_type} item={item} comingSoon={comingSoon} design="classic" />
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