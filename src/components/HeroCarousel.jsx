import { useState, useEffect, useRef } from "react";
import { usePageReady } from "../hooks/usePageReady";
import { useMediaActions } from "../hooks/useMediaActions";
import { PlaylistMenu, CreatePlaylistModal } from "./AddToPlaylist";
import { useNavigate } from "react-router-dom";
import { Swiper, SwiperSlide } from "swiper/react";
import { Navigation, Pagination, Autoplay } from "swiper/modules";
import { API_BASE_URL, API_OPTIONS } from "../constants/tmdbapicall";
import TrailerButton from "./TrailerButton";
import ImdbButton from "./ImdbButton";
import TitleLogo from "./TitleLogo";
import { srcSet } from "../utils/tmdbImage";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

// Firebase Context & Firestore Modules
import { useAuth } from "../context/AuthContext";

// ── SELF-CONTAINED SLIDE ITEM COMPONENT ──────────────────────────────────────
// `warm`: this slide is (or has been) next to the visible one. Cold slides skip their
// backdrop, logo, trailer and IMDb requests until the carousel gets near them (P6).
const HeroSlideItem = ({ item, handleWatch, onPause, onResume, warm, priority }) => {
  const isMovie = item.media_type === "movie";
  const title = item.title || item.name;
  const year = (item.release_date || item.first_air_date || "").split("-")[0];
  const overview = item.overview || "";
  const truncatedOverview = overview.length > 200 ? overview.slice(0, 200) + "…" : overview;



  // ── PLAYLIST HANDLERS ─────────────────────────────────────────────────────

  const currentItemPayload = {
    id: Number(item.id),
    type: isMovie ? "movie" : "tv",
    title: title,
    poster_path: item.poster_path,
    year: year,
    rating: Number(item.vote_average) || 0,   // ← fix: item.vote_average not rating
    language: item.original_language === "en" ? "EN" : item.original_language?.toUpperCase() || null,
  };
  const actions = useMediaActions(currentItemPayload, { onOpen: onPause, onClose: onResume });





  return (
    <div className="hero-slide">
      {/* Backdrop image */}
      {warm && (
        <img
          className="hero-backdrop"
          src={`https://image.tmdb.org/t/p/w1280${item.backdrop_path}`}
          srcSet={srcSet(item.backdrop_path, "backdrop")}
          sizes="100vw"
          alt={title}
          loading="eager"
          fetchPriority={priority ? "high" : "auto"}
        />
      )}

      {/* Gradient overlays */}
      <div className="hero-overlay-bottom" />
      <div className="hero-overlay-left" />

      {/* Content */}
      <div className="hero-content animate-slide-up">
        {/* Badges */}
        <div className="hero-badges">
          {year && <span className="hero-badge-year">{year}</span>}
          <span className={`hero-badge-type ${item.media_type === "tv" ? "hero-badge-tv" : "hero-badge-movie"}`}>
            {item.media_type === "tv" ? "TV Show" : "Movie"}
          </span>
        </div>

        {/* Title */}
        <h2 className="hero-title">
          {warm ? (
            <TitleLogo
              id={item.id}
              mediaType={item.media_type}
              title={title}
              logoClassName="title-logo-hero"
            />
          ) : (
            <span>{title}</span>
          )}
        </h2>

        {/* Overview */}
        <p className="hero-overview">{truncatedOverview}</p>

        {/* Action Buttons Wrap */}
        <div className="hero-actions flex flex-col gap-4">

          {/* Row 1: Primary Actions */}
          <div className="flex items-center gap-3 w-full">
            <button className="hero-watch-btn" onClick={() => handleWatch(item)}>
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5">
                <path fillRule="evenodd" d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" />
              </svg>
              Watch Now
            </button>
            {warm && <TrailerButton id={item.id} mediaType={item.media_type} />}
            {warm && <ImdbButton id={item.id} mediaType={item.media_type} />}
          </div>

          {/* Row 2: Secondary Utilities */}
          <div className="flex items-center gap-3 w-full">

            {/* Playlist Button + Dropdown anchor */}
            <div className="relative">
              <button
                onClick={actions.toggleMenu}
                className="media-chip-btn media-chip-btn-lg"
                title="Add to Playlist"
                aria-label="Add to Playlist"
              >
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
                </svg>
              </button>

              {/* Playlist Dropdown */}
              <PlaylistMenu actions={actions} className="left-0 bottom-12 w-52" />
            </div>

            {/* Heart Favorite Toggle Button */}
            <button
              onClick={actions.toggleFavorite}
              className={`media-chip-btn media-chip-btn-lg ${actions.isFavorite ? "is-fav" : ""}`}
              title={actions.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
              aria-label="Favorite Toggle Button"
            >
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill={actions.isFavorite ? "currentColor" : "none"}
                stroke="currentColor"
                strokeWidth={2}
                className="w-5 h-5"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12Z" />
              </svg>
            </button>

          </div>
        </div>
      </div>

      {/* Create Playlist Modal — portaled to body to escape Swiper stacking context */}
      <CreatePlaylistModal actions={actions} itemLabel="item" placeholder="e.g., Marathon List" />
    </div>
  );
};


// ── MAIN CAROUSEL CONTAINER COMPONENT ────────────────────────────────────────
const HeroCarousel = () => {
  const [items, setItems] = useState([]);
  const [failed, setFailed] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  // Home's main content: the intro splash waits for the hero (P1)
  usePageReady(items.length > 0 || failed);
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const swiperRef = useRef(null);

  // Slides allowed to load their heavy parts: the visible one and its neighbours,
  // and every slide that has been near before (so nothing refetches) (P6)
  const [warm, setWarm] = useState(() => new Set());
  const warmAround = (index, count) => {
    if (!count) return;
    const near = [index - 1, index, index + 1].map((i) => (i + count) % count);
    setWarm((prev) => (near.every((i) => prev.has(i)) ? prev : new Set([...prev, ...near])));
  };

  const pauseAutoplay = () => swiperRef.current?.autoplay.stop();
  const resumeAutoplay = () => swiperRef.current?.autoplay.start();

  const createSlug = (title, id) => {
    const slug = (title || "unknown")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "");
    return `${slug}-${id}`;
  };

  const handleWatch = (item) => {
    const title = item.title || item.name;
    const slug = createSlug(title, item.id);
    if (item.media_type === "movie") {
      navigate(`/movie/${slug}`);
    } else {
      navigate(`/tv/${slug}`);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    const fetchHero = async () => {
      setFailed(false);
      try {
        const response = await fetch(
          `${API_BASE_URL}/trending/all/week?language=en-US`,
          { ...API_OPTIONS, signal: controller.signal }
        );
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = await response.json();
        if (controller.signal.aborted) return;
        const withBackdrop = (data.results || [])
          .filter(
            (item) =>
              item.backdrop_path &&
              (item.media_type === "movie" || item.media_type === "tv")
          )
          .slice(0, 20);
        setItems(withBackdrop);
        setWarm(new Set([0, 1, withBackdrop.length - 1].filter((i) => i >= 0)));
        if (!withBackdrop.length) setFailed(true);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Hero carousel fetch error:", error);
        setFailed(true);
      }
    };
    fetchHero();
    return () => controller.abort();
  }, [retryKey]);

  if (!items.length && failed) {
    return (
      <section className="hero-section">
        <div className="hero-swiper relative overflow-hidden bg-surface flex items-center justify-center">
          <div className="load-error" role="alert">
            <p>Couldn&apos;t load trending titles.</p>
            <button type="button" className="load-error-retry" onClick={() => setRetryKey((k) => k + 1)}>
              Try again
            </button>
          </div>
        </div>
      </section>
    );
  }

  if (!items.length) {
    return (
      <section className="hero-section">
        <div className="hero-swiper relative overflow-hidden bg-surface animate-pulse">
          <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/10 to-transparent" />
          <div className="absolute bottom-0 left-0 right-0 px-5 sm:px-10 pb-12 sm:pb-16 max-w-2xl">
            <div className="flex gap-2 mb-4">
              <div className="h-5 w-14 rounded-full bg-brand-text/15" />
              <div className="h-5 w-20 rounded-full bg-brand-text/15" />
            </div>
            <div className="h-8 sm:h-10 w-3/4 rounded bg-brand-text/15 mb-3" />
            <div className="h-8 sm:h-10 w-1/2 rounded bg-brand-text/15 mb-6" />
            <div className="h-3 w-full rounded bg-brand-text/10 mb-2" />
            <div className="h-3 w-5/6 rounded bg-brand-text/10 mb-6" />
            <div className="flex gap-3">
              <div className="h-10 w-32 rounded-2xl bg-brand-text/15" />
              <div className="h-10 w-28 rounded-2xl bg-brand-text/10" />
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="hero-section">
      <div className="relative">
        <Swiper
          modules={[Navigation, Pagination, Autoplay]}
          slidesPerView={1}
          loop={true}
          speed={900}
          autoplay={{
            delay: 2500,
            disableOnInteraction: false,
            pauseOnMouseEnter: false,
          }}
          navigation={{
            nextEl: ".hero-nav-next",
            prevEl: ".hero-nav-prev",
          }}
          onSwiper={(swiper) => { swiperRef.current = swiper; }}
          onRealIndexChange={(swiper) => warmAround(swiper.realIndex, items.length)}
          style={{
            "--swiper-pagination-color": "#6366f1",
            "--swiper-pagination-bullet-inactive-color": "rgba(255,255,255,0.25)",
            "--swiper-pagination-bullet-size": "8px",
          }}
          className="hero-swiper"
        >
          {items.map((item, index) => (
            <SwiperSlide key={`${currentUser?.uid || "guest"}-${item.media_type}-${item.id}`}>
              <HeroSlideItem
                item={item}
                handleWatch={handleWatch}
                onPause={pauseAutoplay}
                onResume={resumeAutoplay}
                warm={warm.has(index)}
                priority={index === 0}
              />
            </SwiperSlide>
          ))}
        </Swiper>

        {/* Navigation Arrows */}
        <button className="hero-nav-prev">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
        </button>
        <button className="hero-nav-next">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-5 h-5">
            <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
          </svg>
        </button>
      </div>
    </section>
  );
};

export default HeroCarousel;
