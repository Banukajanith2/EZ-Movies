import { useParams, useNavigate, Navigate } from "react-router-dom";
import { idFromSlug } from "../utils/slug";
import { savedServerLabel, saveServerLabel, serverIndex } from "../constants/servers";
import { useSiteConfig } from "../context/SiteConfigContext";
import { usePageReady } from "../hooks/usePageReady";
import { useMediaActions } from "../hooks/useMediaActions";
import { CreatePlaylistModal } from "../components/AddToPlaylist";
import TitleDetails from "../components/TitleDetails";
import TitleUnavailable from "../components/TitleUnavailable";
import ReportProblem from "../components/ReportProblem";
import RailTabs from "../components/RailTabs";
import { useEffect, useRef, useState } from "react";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { APPEND_QUERY, seedAppended, tmdbJson } from "../utils/tmdbFetch";
import { useAuth } from "../context/AuthContext";

import { recordContinueWatching } from "../firebase/useFirestore";

import Spinner from "../components/Spinner";
import Navbar from "../components/Navbar";
import CastCrew from "../components/CastCrew";
import MediaSlider from "../components/MediaSlider.jsx";
import Footer from "../components/Footer";
import BackToTop from "../components/BackToTop";
import WatchProviders from "../components/WatchProviders";
import Reviews from "../components/Reviews";
import ShortcutsHelp from "../components/ShortcutsHelp";
import TitleLogo from "../components/TitleLogo";
import CollectionRow from "../components/CollectionRow";
import { usePageMeta } from "../hooks/usePageMeta";
import { srcSet } from "../utils/tmdbImage";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";


/** 143 → "2h 23m" */
const formatRuntime = (minutes) => {
  if (!minutes) return null;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return hours ? `${hours}h ${rest}m` : `${rest}m`;
};

/** 165000000 → "$165M" */
const formatMoney = (amount) =>
  amount > 0
    ? new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        notation: "compact",
        maximumFractionDigits: 1,
      }).format(amount)
    : null;

const MoviePage = () => {
  const { slug } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  // Movie Details States
  const [movie, setMovie] = useState(null);
  const [pageloading, setPageLoading] = useState(true);
  // The intro splash waits for this (P1)
  usePageReady(!pageloading);
  const [showPlayer, setShowPlayer] = useState(false);

  // Server Selection
  const [railTab, setRailTab] = useState("sources"); // right panel tab
  // Servers come from the admin-editable site config (F18); the active one is kept by label
  const { servers: liveServers, isHidden, ready: configReady } = useSiteConfig();
  // Once playing, the list is frozen for this page, so an admin turning a server off (or the
  // 10-minute config refresh) can't switch the player to another server mid-video (F18)
  const [playbackServers, setPlaybackServers] = useState(null);
  const SERVERS = playbackServers || liveServers;
  const [activeLabel, setActiveLabel] = useState(savedServerLabel); // last-used server
  const activeServer = serverIndex(SERVERS, activeLabel);
  // The list only comes from Firestore (owner, F18): empty on a first visit until it loads, or if it can't load
  const current = SERVERS[activeServer] || null;
  // Bumped to force-remount the iframe when the user asks for a reload
  const [reloadKey, setReloadKey] = useState(0);

  // Keyboard shortcuts. Handlers live behind a ref because the hook has to run
  // before this component's early returns, while the handlers are defined after.
  const playerRef = useRef(null);
  const actionsRef = useRef({});
  const [showShortcuts, setShowShortcuts] = useState(false);

  useKeyboardShortcuts({
    k: () => actionsRef.current.play?.(),
    f: () => actionsRef.current.fullscreen?.(),
    s: () => actionsRef.current.nextSource?.(),
    r: () => actionsRef.current.reload?.(),
    "?": () => setShowShortcuts((v) => !v),
    Escape: () => setShowShortcuts(false),
  });

  // Firestore Syncing & UI States

  const movieId = idFromSlug(slug);

  usePageMeta({
    title: movie?.title,
    description: movie?.overview,
    image: movie?.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`
      : movie?.poster_path
        ? `https://image.tmdb.org/t/p/w780${movie.poster_path}`
        : undefined,
    type: "video.movie",
    jsonLd: movie && {
      "@context": "https://schema.org",
      "@type": "Movie",
      name: movie.title,
      description: movie.overview,
      image: movie.poster_path ? `https://image.tmdb.org/t/p/w500${movie.poster_path}` : undefined,
      datePublished: movie.release_date || undefined,
      genre: movie.genres?.map((g) => g.name),
      duration: movie.runtime ? `PT${movie.runtime}M` : undefined,
      aggregateRating: movie.vote_count
        ? {
            "@type": "AggregateRating",
            ratingValue: movie.vote_average?.toFixed(1),
            ratingCount: movie.vote_count,
            bestRating: 10,
            worstRating: 0,
          }
        : undefined,
    },
  });

  // 1. Fetch Movie Details
  useEffect(() => {
    if (!movieId) return;
    const controller = new AbortController();
    const fetchMovieDetails = async () => {
      try {
        // One request for the details and everything the page's sections need (P3)
        const data = await tmdbJson(`${API_BASE_URL}/movie/${movieId}?${APPEND_QUERY}`, { signal: controller.signal });
        seedAppended("movie", data.id, data);
        setMovie(data);
      } catch (error) {
        if (controller.signal.aborted) return;
        // Rendering <Navigate replace> below handles the redirect, so the bad URL
        // is replaced in history and Back doesn't bounce into the 404 again.
        console.error("Error fetching movie details:", error);
      } finally {
        // An aborted request (unmount, StrictMode re-run) must not end loading: that would redirect to 404
        if (!controller.signal.aborted) setPageLoading(false);
      }
    };
    fetchMovieDetails();
    return () => controller.abort();
  }, [movieId]);


  // The route remounts this page per slug (see KeyedBySlug in main.jsx), so all
  // state starts fresh for each movie; only the scroll position needs resetting.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [movieId]);

  // Stored shape for favorites / playlists / continue-watching (null until loaded).
  // Built before the early returns because useMediaActions is a hook.
  const currentItemPayload = movie
    ? {
        id: Number(movie.id),
        type: "movie",
        title: movie.title,
        poster_path: movie.poster_path,
        year: movie.release_date?.split("-")[0] || null,
        rating: Number(movie.vote_average) || 0,
        language: movie.original_language === "en" ? "EN" : movie.original_language?.toUpperCase() || null,
      }
    : null;
  const actions = useMediaActions(currentItemPayload);

  if (pageloading)
    return (
      <div className="fixed inset-0 bg-brand-bg flex items-center justify-center z-[9999]">
        <Spinner />
      </div>
    );

  if (!movie) return <Navigate to="/404-Error" replace />;
  if (isHidden("movie", movie.id)) return <TitleUnavailable title={movie.title} />; // hidden in the admin panel (F18)

  // Data processing for standard uniform payload structure
  const year = movie.release_date ? movie.release_date.split("-")[0] : null;
  const runtime = formatRuntime(movie.runtime);
  const spokenLanguage =
    movie.original_language === "en"
      ? "English"
      : movie.spoken_languages?.[0]?.english_name || movie.original_language?.toUpperCase();

  const placeholder = `${import.meta.env.BASE_URL}no-movie.png`;
  const backdropUrl = movie.backdrop_path
    ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`
    : movie.poster_path
      ? `https://image.tmdb.org/t/p/w780${movie.poster_path}`
      : placeholder;

  // The ambient layer is blurred 48px, so a large source would be wasted bytes
  const ambientUrl = movie.backdrop_path
    ? `https://image.tmdb.org/t/p/w780${movie.backdrop_path}`
    : backdropUrl;


  // Fact list in the details block (year, runtime and language are in its metadata line;
  // the director is in Cast & Crew, so it isn't repeated here)
  const detailRows = [
    { key: "Released", value: movie.release_date },
    { key: "Status", value: movie.status },
    { key: "Budget", value: formatMoney(movie.budget) },
    { key: "Revenue", value: formatMoney(movie.revenue) },
  ].filter((row) => row.value);

  const handlePlayClick = () => {
    setPlaybackServers((list) => list || (liveServers.length ? liveServers : null));
    setShowPlayer(true);
    if (currentUser) {
      recordContinueWatching(currentUser.uid, currentItemPayload);
    }
  };

  // "Play" in the details block: start the player and bring it into view
  const startFromDetails = () => {
    handlePlayClick();
    playerRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const handleServerChange = (index) => {
    if (!SERVERS[index]) return;
    setActiveLabel(SERVERS[index].label);
    saveServerLabel(SERVERS[index].label);
    if (!showPlayer) handlePlayClick();
  };

  /* Fullscreens the player shell rather than the iframe, so our own chrome
     (and the browser's fullscreen affordances) stay attached to it. */
  const toggleFullscreen = () => {
    const el = playerRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else el.requestFullscreen?.().catch(() => {});
  };

  const SHORTCUTS = [
    { label: "Play", keys: ["K"] },
    { label: "Fullscreen player", keys: ["F"] },
    { label: "Next source", keys: ["S"] },
    { label: "Reload player", keys: ["R"] },
    { label: "Show this help", keys: ["?"] },
  ];

  // Published for the shortcut hook registered above
  actionsRef.current = {
    play: () => !showPlayer && handlePlayClick(),
    fullscreen: toggleFullscreen,
    nextSource: () => handleServerChange((activeServer + 1) % SERVERS.length),
    reload: () => showPlayer && setReloadKey((k) => k + 1),
  };

  return (
    <main className="watch-page is-movie fade-in">
      {/* Ambient blurred backdrop — fills the previously empty side gutters */}
      <div className="wp-ambient" aria-hidden="true">
        <img className="wp-ambient-img" src={ambientUrl} alt="" />
        <div className="wp-ambient-veil" />
      </div>

      <Navbar />

      <div className="wp-shell wp-shell-wide">

        {/* ── Top bar ── */}
        <div className="wp-topbar wp-rise" style={{ "--d": "0s" }}>
          <button className="wp-back" onClick={() => navigate(-1)}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
            Back
          </button>
          <div className="wp-crumbs">
            <button className="hover:text-brand-text transition-colors cursor-pointer" onClick={() => navigate("/movies")}>
              Movies
            </button>
            <span>/</span>
            <span className="wp-crumbs-current">{movie.title}</span>
          </div>
        </div>

        {/* ── Stage: player (left) + sources & details rail (right) ── */}
        <div className="wp-stage">

          <div className="wp-stage-main wp-rise" style={{ "--d": "0.06s" }}>
            <div className="wp-player" ref={playerRef}>
              {showPlayer && current ? (
                <iframe
                  key={`${activeServer}-${reloadKey}`} // remounts iframe on server change / reload
                  className="wp-frame"
                  src={current.movie(movie.id)}
                  title={`${movie.title} — ${(current?.label || "—")}`}
                  referrerPolicy="origin"
                  allowFullScreen
                />
              ) : showPlayer ? (
                <div className="wp-noserver" role="status">
                  {configReady ? (
                    <>
                      <b>No sources available right now</b>
                      <span>Please try again in a little while.</span>
                    </>
                  ) : (
                    <>
                      <span className="wp-noserver-spin" aria-hidden="true" />
                      <span>Loading sources…</span>
                    </>
                  )}
                </div>
              ) : (
                <div
                  className="wp-preview"
                  onClick={handlePlayClick}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      handlePlayClick();
                    }
                  }}
                >
                  <img
                    className="wp-preview-img"
                    src={backdropUrl}
                    srcSet={srcSet(movie.backdrop_path, "backdrop")}
                    sizes="(min-width: 1024px) 1050px, 100vw"
                    alt={movie.title}
                  />
                  <div className="wp-preview-scrim" />

                  <span className="wp-play">
                    <span className="wp-play-ring" />
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor">
                      <path fillRule="evenodd" d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" />
                    </svg>
                  </span>

                  <div className="wp-preview-caption">
                    <div className="min-w-0">
                      <p className="wp-preview-kicker">Ready to play</p>
                      <p className="wp-preview-title">
                        <TitleLogo
                          id={movie.id}
                          mediaType="movie"
                          title={movie.title}
                          logoClassName="title-logo-preview"
                        />
                      </p>
                    </div>
                    <span className="wp-preview-hint">
                      {runtime ? `${runtime} · ` : ""}{SERVERS.length} sources
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* Player status bar */}
            <div className="wp-playbar">
              <span className="wp-playbar-label">
                {showPlayer ? (
                  <>
                    <i className="wp-live-dot" />
                    Streaming from <b>{(current?.label || "—")}</b>
                  </>
                ) : (
                  <>Press play to start — pick a different source anytime.</>
                )}
              </span>

              <div className="wp-playbar-actions">
                <button
                  className="wp-ghost-btn"
                  onClick={() => setReloadKey((k) => k + 1)}
                  disabled={!showPlayer}
                  title="Reload the current source"
                  aria-label="Reload the current source"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992V4.356m-4.992 4.992-1.5-1.5A7.5 7.5 0 0 0 4.5 12m15-3.652V12a7.5 7.5 0 0 1-12.516 5.652l-1.5-1.5m0 0H2.985v4.992" />
                  </svg>
                  <span className="wp-btn-text">Reload</span>
                </button>
                <button
                  className="wp-ghost-btn"
                  onClick={() => handleServerChange((activeServer + 1) % SERVERS.length)}
                  title="Try the next source (S)"
                >
                  Next source
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                  </svg>
                </button>
                <button className="wp-ghost-btn" onClick={toggleFullscreen} title="Fullscreen (F)">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                  </svg>
                </button>
                <ReportProblem item={{ type: "movie", id: movie.id, title: movie.title }} server={(current?.label || "—")} />
                <button
                  className="wp-ghost-btn wp-keys-btn"
                  onClick={() => setShowShortcuts(true)}
                  title="Keyboard shortcuts (?)"
                  aria-label="Keyboard shortcuts"
                >
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 9h.008v.008H6V9Zm3 0h.008v.008H9V9Zm3 0h.008v.008H12V9Zm3 0h.008v.008H15V9Zm3 0h.008v.008H18V9ZM6 12h.008v.008H6V12Zm12 0h.008v.008H18V12ZM9 15h6M3.75 6h16.5a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5H3.75a1.5 1.5 0 0 1-1.5-1.5v-9a1.5 1.5 0 0 1 1.5-1.5Z" />
                  </svg>
                </button>
              </div>
            </div>
          </div>

          {/* ── Rail ── */}
          <aside className="wp-rail wp-rise" style={{ "--d": "0.12s" }}>

            {/* Sources · Where to watch, as tabs (same as the TV page) */}
            <div className="wp-card">
              <RailTabs
                label="Sources and where to watch"
                active={railTab}
                onChange={setRailTab}
                tabs={[
                  { id: "sources", label: "Sources", count: SERVERS.length },
                  { id: "watch", label: "Where to watch" },
                ]}
              />

              <div className="wp-card-body wp-rail-panel" role="tabpanel" id="rail-tab-panel" aria-labelledby={`rail-tab-${railTab}`}>
                {railTab === "sources" && (
                  <>
                    <div className={`wp-server-grid ${showPlayer ? "is-playing" : ""}`}>
                      {SERVERS.map((server, index) => (
                        <button
                          key={server.label}
                          onClick={() => handleServerChange(index)}
                          className={`wp-server ${activeServer === index ? "is-active" : ""}`}
                          aria-pressed={activeServer === index}
                        >
                          <span className="wp-server-num" aria-hidden="true">{index + 1}</span>
                          <span className="wp-server-label">{server.label}</span>
                          <span className="wp-server-dot" />
                        </button>
                      ))}
                    </div>
                    <p className="wp-hint">
                      Playback stuttering or blank? Switch to another source — availability varies by title.
                    </p>
                  </>
                )}

                {railTab === "watch" && <WatchProviders id={movie.id} mediaType="movie" bare />}
              </div>
            </div>

          </aside>

          {/* ── Poster + info — sits under the player so the tall rail has a partner column ── */}
        <TitleDetails
          type="movie"
          item={movie}
          title={movie.title}
          meta={[year, runtime, spokenLanguage]}
          facts={detailRows}
          actions={actions}
          onPlay={startFromDetails}
          playing={showPlayer}
        />
        </div>

        <div className="wp-rise" style={{ "--d": "0.24s" }}>
          <CastCrew id={movie.id} mediaType="movie" />

          <CollectionRow collection={movie.belongs_to_collection} currentMovieId={movie.id} />

          <Reviews id={movie.id} mediaType="movie" />

          <MediaSlider
            title="More Like This"
            endpoint={`${API_BASE_URL}/movie/${movie.id}/recommendations?language=en-US`}
            accentColor="indigo"
          />
        </div>

        <Footer />
      </div>

      <BackToTop />

      {showShortcuts && (
        <ShortcutsHelp items={SHORTCUTS} onClose={() => setShowShortcuts(false)} />
      )}

      {/* ── Playlist Creation Modal ── */}
      <CreatePlaylistModal actions={actions} itemLabel="movie" placeholder="e.g., Chill Weekend Watchlist" />
    </main>
  );
};

export default MoviePage;
