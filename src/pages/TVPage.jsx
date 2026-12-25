import { useParams, useNavigate, useSearchParams, useLocation, Navigate } from "react-router-dom";
import { idFromSlug } from "../utils/slug";
import { savedServerLabel, saveServerLabel, serverIndex } from "../constants/servers";
import { useSiteConfig } from "../context/SiteConfigContext";
import { usePageReady } from "../hooks/usePageReady";
import { useMediaActions } from "../hooks/useMediaActions";
import { CreatePlaylistModal } from "../components/AddToPlaylist";
import TitleDetails from "../components/TitleDetails";
import TitleUnavailable from "../components/TitleUnavailable";
import ReportProblem from "../components/ReportProblem";
import { useEffect, useMemo, useRef, useState } from "react";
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
import SeasonsOverview from "../components/SeasonsOverview";
import ShortcutsHelp from "../components/ShortcutsHelp";
import TitleLogo from "../components/TitleLogo";
import NextEpisode from "../components/NextEpisode";
import RailTabs from "../components/RailTabs";
import { usePageMeta } from "../hooks/usePageMeta";
import { srcSet } from "../utils/tmdbImage";
import { useKeyboardShortcuts } from "../hooks/useKeyboardShortcuts";
import { useWatchedEpisodes } from "../hooks/useWatchedEpisodes";
import { useReminders } from "../context/RemindersContext";
import { useToast } from "../context/ToastContext";
import { episodeCode, isoDay, parseEpisodeCode } from "../utils/releases";


const TVPage = () => {
  const { slug } = useParams();

  // Continue Watching links here with ?season=&episode= to resume that episode.
  // Read once for the initial state, then removed from the URL (effect below).
  const [searchParams, setSearchParams] = useSearchParams();
  const resumeRef = useRef({
    season: Number(searchParams.get("season")) || 1,
    episode: Number(searchParams.get("episode")) || 1,
  });
  const navigate = useNavigate();
  const { currentUser } = useAuth();

  // TV Show Core States
  const [tvShow, setTvShow] = useState(null);
  const [pageLoading, setPageLoading] = useState(true);
  // The intro splash waits for the show and its first episode list (P1)
  const [firstSeasonDone, setFirstSeasonDone] = useState(false);
  usePageReady(!pageLoading && (!tvShow || firstSeasonDone));
  const [showPlayer, setShowPlayer] = useState(false);

  // Video Streaming Track States
  const [selectedSeason, setSelectedSeason] = useState(() => resumeRef.current.season);
  const [selectedEpisode, setSelectedEpisode] = useState(() => resumeRef.current.episode);
  const [railTab, setRailTab] = useState("episodes"); // right panel tab
  const [episodesList, setEpisodesList] = useState([]);
  const [episodesLoading, setEpisodesLoading] = useState(false);

  // Server Selection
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

  // Watched ticks (F16) + reminders, so ticking the newest episode also clears its bell update
  const watchedApi = useWatchedEpisodes(idFromSlug(slug));
  const reminders = useReminders();
  const { showToast } = useToast();
  const location = useLocation();

  useKeyboardShortcuts({
    k: () => actionsRef.current.play?.(),
    f: () => actionsRef.current.fullscreen?.(),
    s: () => actionsRef.current.nextSource?.(),
    r: () => actionsRef.current.reload?.(),
    n: () => actionsRef.current.nextEpisode?.(),
    p: () => actionsRef.current.prevEpisode?.(),
    "?": () => setShowShortcuts((v) => !v),
    Escape: () => setShowShortcuts(false),
  });

  // Firestore Syncing & UI States

  const tvId = idFromSlug(slug);

  usePageMeta({
    title: tvShow?.name,
    description: tvShow?.overview,
    image: tvShow?.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${tvShow.backdrop_path}`
      : tvShow?.poster_path
        ? `https://image.tmdb.org/t/p/w780${tvShow.poster_path}`
        : undefined,
    type: "video.tv_show",
    jsonLd: tvShow && {
      "@context": "https://schema.org",
      "@type": "TVSeries",
      name: tvShow.name,
      description: tvShow.overview,
      image: tvShow.poster_path ? `https://image.tmdb.org/t/p/w500${tvShow.poster_path}` : undefined,
      startDate: tvShow.first_air_date || undefined,
      genre: tvShow.genres?.map((g) => g.name),
      numberOfSeasons: tvShow.number_of_seasons,
      numberOfEpisodes: tvShow.number_of_episodes,
      aggregateRating: tvShow.vote_count
        ? {
            "@type": "AggregateRating",
            ratingValue: tvShow.vote_average?.toFixed(1),
            ratingCount: tvShow.vote_count,
            bestRating: 10,
            worstRating: 0,
          }
        : undefined,
    },
  });

  // 1. Fetch Core TV Show details
  useEffect(() => {
    if (!tvId) return;

    const controller = new AbortController();
    const fetchTVDetails = async () => {
      try {
        // One request for the details and everything the page's sections need (P3)
        const data = await tmdbJson(`${API_BASE_URL}/tv/${tvId}?${APPEND_QUERY}`, { signal: controller.signal });
        seedAppended("tv", data.id, data);
        setTvShow(data);
        // Keep the starting season if the show has it; otherwise use its first real
        // season (some shows don't start at 1, and a resume link can be outdated).
        const seasonNumbers = (data.seasons || []).map((s) => s.season_number).filter((n) => n > 0);
        if (seasonNumbers.length && !seasonNumbers.includes(resumeRef.current.season)) {
          setSelectedSeason(seasonNumbers[0]);
          setSelectedEpisode(1);
        }
      } catch (error) {
        if (controller.signal.aborted) return;
        // Rendering <Navigate replace> below handles the redirect (see MoviePage)
        console.error("Error fetching TV details:", error);
      } finally {
        // An aborted request must not end loading: that would redirect to 404
        if (!controller.signal.aborted) setPageLoading(false);
      }
    };
    fetchTVDetails();
    return () => controller.abort();
  }, [tvId]);

  // 2. Fetch Episode lists when Season changes
  useEffect(() => {
    if (!tvId || !tvShow) return;

    // Switching seasons quickly: abort the previous season's request so a slow
    // response can't overwrite the list for the season now selected.
    const controller = new AbortController();

    const fetchSeasonDetails = async () => {
      setEpisodesLoading(true);
      try {
        const data = await tmdbJson(`${API_BASE_URL}/tv/${tvId}/season/${selectedSeason}`, {
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        setEpisodesList(data.episodes || []);
      } catch (error) {
        if (controller.signal.aborted) return;
        console.error("Error fetching season episodes:", error);
        // Don't keep showing the previous season's episodes; the numbered
        // fallback (episode_count) takes over.
        setEpisodesList([]);
      } finally {
        if (!controller.signal.aborted) {
          setEpisodesLoading(false);
          setFirstSeasonDone(true);
        }
      }
    };

    fetchSeasonDetails();
    return () => controller.abort();
  }, [selectedSeason, tvId, tvShow]);


  // The route remounts this page per slug (see KeyedBySlug in main.jsx), so all
  // state starts fresh for each show; only the scroll position needs resetting.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tvId]);

  // Stored shape for favorites / playlists / continue-watching (null until loaded).
  // Built before the early returns because useMediaActions is a hook.
  const currentItemPayload = useMemo(
    () =>
      tvShow
        ? {
            id: Number(tvShow.id),
            type: "tv",
            title: tvShow.name,
            poster_path: tvShow.poster_path,
            year: tvShow.first_air_date?.split("-")[0] || null,
            rating: Number(tvShow.vote_average) || 0,
            language: tvShow.original_language === "en" ? "EN" : tvShow.original_language?.toUpperCase() || null,
          }
        : null,
    [tvShow]
  );
  const actions = useMediaActions(currentItemPayload);

  useEffect(() => {
    if (searchParams.has("season") || searchParams.has("episode")) {
      // Also apply them: a bell update for the show already open links to the same slug, so the
      // page isn't remounted and the initial read above doesn't run again (F13)
      const season = Number(searchParams.get("season")) || 1;
      const episode = Number(searchParams.get("episode")) || 1;
      setSelectedSeason(season);
      setSelectedEpisode(episode);
      setSearchParams(
        (params) => {
          params.delete("season");
          params.delete("episode");
          return params;
        },
        { replace: true }
      );
    }
  }, [searchParams, setSearchParams]);

  // Continue Watching: save the episode being watched, also when it changes (next/prev,
  // episode list, season cards). Debounced so clicking through episodes writes once.
  const uid = currentUser?.uid;
  useEffect(() => {
    if (!showPlayer || !uid || !currentItemPayload) return;
    const timer = setTimeout(() => {
      recordContinueWatching(uid, { ...currentItemPayload, season: selectedSeason, episode: selectedEpisode });
    }, 1000);
    return () => clearTimeout(timer);
  }, [showPlayer, uid, currentItemPayload, selectedSeason, selectedEpisode]);

  if (pageLoading) {
    return (
      <div className="fixed inset-0 bg-brand-bg flex items-center justify-center z-[9999]">
        <Spinner />
      </div>
    );
  }

  if (!tvShow) return <Navigate to="/404-Error" replace />;
  if (isHidden("tv", tvShow.id)) return <TitleUnavailable title={tvShow.name} />; // hidden in the admin panel (F18)

  const standardSeasons = tvShow.seasons?.filter((s) => s.season_number > 0) || [];

  const year = tvShow.first_air_date ? tvShow.first_air_date.split("-")[0] : null;
  const spokenLanguage =
    tvShow.original_language === "en"
      ? "English"
      : tvShow.spoken_languages?.[0]?.english_name || tvShow.original_language?.toUpperCase();

  const placeholder = `${import.meta.env.BASE_URL}no-movie.png`;
  const backdropUrl = tvShow.backdrop_path
    ? `https://image.tmdb.org/t/p/w1280${tvShow.backdrop_path}`
    : tvShow.poster_path
      ? `https://image.tmdb.org/t/p/w780${tvShow.poster_path}`
      : placeholder;

  // The ambient layer is blurred 48px, so a large source would be wasted bytes
  const ambientUrl = tvShow.backdrop_path
    ? `https://image.tmdb.org/t/p/w780${tvShow.backdrop_path}`
    : backdropUrl;

  // Episode count fallback for shows whose season payload fails to load
  const seasonEpisodeCount =
    episodesList.length ||
    tvShow.seasons?.find((s) => s.season_number === selectedSeason)?.episode_count ||
    1;

  const activeEpisode = episodesList.find((ep) => ep.episode_number === selectedEpisode);

  /* ── Watched ticks (F16) ── */
  const today = isoDay();
  const isAired = (ep) => !!ep.air_date && ep.air_date <= today;
  const seasonCodes = episodesList.filter(isAired).map((ep) => episodeCode(selectedSeason, ep.episode_number));
  const seasonWatched = episodesList.filter((ep) => watchedApi.isWatched(selectedSeason, ep.episode_number)).length;
  const seasonAllWatched = seasonCodes.length > 0 && seasonCodes.every((c) => watchedApi.watched.has(c));
  const totalEpisodes = standardSeasons.reduce((n, s) => n + (s.episode_count || 0), 0);
  const totalWatched = Math.min(
    totalEpisodes,
    [...watchedApi.watched].filter((c) => {
      const p = parseEpisodeCode(c);
      return p && standardSeasons.some((s) => s.season_number === p.season);
    }).length
  );

  const changeWatched = async (codes, value) => {
    if (!watchedApi.enabled) {
      navigate("/login", { state: { from: location } });
      return;
    }
    try {
      await watchedApi.setWatched(codes, value);
      // Watching the newest episode means the "new episode" reminder is no longer news
      const update = value && reminders?.updates.find((u) => u.key === `tv-${tvShow.id}` && u.unread);
      if (update && codes.includes(update.seenValue)) reminders.markRead(update).catch(() => {});
    } catch (error) {
      console.error("Couldn't save watched episodes:", error);
      showToast("Couldn't save your watched episodes. Please try again.", "error");
    }
  };

  // Owner: moving on with Next / N / the Up next strip ticks the episode you leave, if it was playing
  const leaveEpisode = () => {
    if (showPlayer && watchedApi.enabled) changeWatched([episodeCode(selectedSeason, selectedEpisode)], true);
  };


  // Fact list in the details block (year, seasons and language are in its metadata line)
  const facts = [
    { key: "Status", value: tvShow.status },
    { key: "Network", value: tvShow.networks?.[0]?.name },
    { key: "Episodes", value: tvShow.number_of_episodes?.toLocaleString("en-US") },
    { key: "First aired", value: tvShow.first_air_date },
    { key: "Last aired", value: tvShow.last_air_date },
  ].filter((fact) => fact.value);

  // Recording to Continue Watching happens in the effect above
  const handlePlayClick = () => {
    setPlaybackServers((list) => list || (liveServers.length ? liveServers : null));
    setShowPlayer(true);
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

  const handleEpisodeSelect = (episodeNumber) => {
    setSelectedEpisode(episodeNumber);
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
    { label: "Next / previous episode", keys: ["N", "P"] },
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
    nextEpisode: () => {
      if (selectedEpisode >= seasonEpisodeCount) return;
      leaveEpisode();
      handleEpisodeSelect(selectedEpisode + 1);
    },
    prevEpisode: () => selectedEpisode > 1 && handleEpisodeSelect(selectedEpisode - 1),
  };

  return (
    <main className="watch-page is-tv fade-in">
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
            <button className="hover:text-brand-text transition-colors cursor-pointer" onClick={() => navigate("/tv-shows")}>
              TV Shows
            </button>
            <span>/</span>
            <span className="wp-crumbs-current">{tvShow.name}</span>
          </div>
        </div>

        {/* ── Stage: player (left) + sources & episodes rail (right) ── */}
        <div className="wp-stage">

          <div className="wp-stage-main wp-rise" style={{ "--d": "0.06s" }}>
            <div className="wp-player" ref={playerRef}>
              {showPlayer && current ? (
                <iframe
                  key={`${activeServer}-${selectedSeason}-${selectedEpisode}-${reloadKey}`}
                  className="wp-frame"
                  src={current.tv(tvShow.id, selectedSeason, selectedEpisode)}
                  title={`${tvShow.name} S${selectedSeason}E${selectedEpisode} — ${(current?.label || "—")}`}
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
                    srcSet={srcSet(tvShow.backdrop_path, "backdrop")}
                    sizes="(min-width: 1024px) 1050px, 100vw"
                    alt={tvShow.name}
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
                      <p className="wp-preview-kicker">
                        Season {selectedSeason} · Episode {selectedEpisode}
                      </p>
                      <p className="wp-preview-title">
                        <TitleLogo
                          id={tvShow.id}
                          mediaType="tv"
                          title={tvShow.name}
                          logoClassName="title-logo-preview"
                        />
                      </p>
                      {activeEpisode?.name && (
                        <p className="wp-preview-episode">{activeEpisode.name}</p>
                      )}
                    </div>
                    <span className="wp-preview-hint">{SERVERS.length} sources</span>
                  </div>
                </div>
              )}
            </div>

            {/* Player status bar + episode stepper */}
            {/* Now playing + (for returning series) the next episode, as one card (F9) */}
            <div className="wp-nowcard">
              <div className="wp-playbar">
                <span className="wp-playbar-label">
                  {showPlayer && <i className="wp-live-dot" />}
                  <span className="truncate">
                    <b>S{selectedSeason} · E{selectedEpisode}</b>
                    {activeEpisode?.name ? ` — ${activeEpisode.name}` : ""}
                  </span>
                </span>

                <div className="wp-playbar-actions">
                  <button
                    className="wp-ghost-btn"
                    onClick={() => setSelectedEpisode((n) => Math.max(1, n - 1))}
                    disabled={selectedEpisode <= 1}
                    title="Previous episode"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
                    </svg>
                    Prev
                  </button>
                  <button
                    className="wp-ghost-btn"
                    onClick={() => {
                      leaveEpisode();
                      handleEpisodeSelect(Math.min(seasonEpisodeCount, selectedEpisode + 1));
                    }}
                    disabled={selectedEpisode >= seasonEpisodeCount}
                    title="Next episode"
                  >
                    Next
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                  </button>
                  <button
                    className="wp-ghost-btn"
                    onClick={() => setReloadKey((k) => k + 1)}
                    disabled={!showPlayer}
                    title="Reload the current source (R)"
                    aria-label="Reload the current source"
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.023 9.348h4.992V4.356m-4.992 4.992-1.5-1.5A7.5 7.5 0 0 0 4.5 12m15-3.652V12a7.5 7.5 0 0 1-12.516 5.652l-1.5-1.5m0 0H2.985v4.992" />
                    </svg>
                    <span className="wp-btn-text">Reload</span>
                  </button>
                  <button className="wp-ghost-btn" onClick={toggleFullscreen} title="Fullscreen (F)">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3.75v4.5m0-4.5h4.5m-4.5 0L9 9M3.75 20.25v-4.5m0 4.5h4.5m-4.5 0L9 15M20.25 3.75h-4.5m4.5 0v4.5m0-4.5L15 9m5.25 11.25h-4.5m4.5 0v-4.5m0 4.5L15 15" />
                    </svg>
                  </button>
                  <ReportProblem item={{ type: "tv", id: tvShow.id, title: tvShow.name, season: selectedSeason, episode: selectedEpisode }} server={(current?.label || "—")} />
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

              <NextEpisode
                variant="strip"
                episode={tvShow.next_episode_to_air}
                onSelect={(season, episode) => {
                  leaveEpisode();
                  setSelectedSeason(season);
                  setSelectedEpisode(episode);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            </div>
          </div>

          {/* ── Rail ── */}
          <aside className="wp-rail wp-rise" style={{ "--d": "0.12s" }}>

            {/* Episodes · Sources · Where to watch, as tabs (owner: episodes were last in the rail) */}
            <div className="wp-card">
              <RailTabs
                label="Episodes, sources and where to watch"
                active={railTab}
                onChange={setRailTab}
                tabs={[
                  { id: "episodes", label: "Episodes", count: seasonEpisodeCount },
                  { id: "sources", label: "Sources", count: SERVERS.length },
                  { id: "watch", label: "Where to watch" },
                ]}
              />

              <div className="wp-card-body wp-rail-panel" role="tabpanel" id="rail-tab-panel" aria-labelledby={`rail-tab-${railTab}`}>
                {railTab === "episodes" && (
                  <>
                    <select
                      value={selectedSeason}
                      onChange={(e) => {
                        setSelectedSeason(Number(e.target.value));
                        setSelectedEpisode(1);
                      }}
                      className="wp-select"
                      aria-label="Select season"
                    >
                      {standardSeasons.length > 0 ? (
                        standardSeasons.map((s) => (
                          <option key={s.id} value={s.season_number}>
                            Season {s.season_number}
                            {s.episode_count ? ` · ${s.episode_count} episodes` : ""}
                          </option>
                        ))
                      ) : (
                        <option value={1}>Season 1</option>
                      )}
                    </select>

                    {watchedApi.enabled && totalEpisodes > 0 && (
                      <div className="wp-progress">
                        <div className="wp-progress-bar" aria-hidden="true">
                          <span style={{ width: `${Math.round((totalWatched / totalEpisodes) * 100)}%` }} />
                        </div>
                        <div className="wp-progress-row">
                          <span className="wp-progress-text">
                            <b>{totalWatched}/{totalEpisodes}</b> watched
                            <span className="wp-progress-season">
                              {" "}· Season {selectedSeason}: {seasonWatched}/{episodesList.length || seasonEpisodeCount}
                            </span>
                          </span>
                          {seasonCodes.length > 0 && (
                            <button type="button" className="wp-progress-btn" onClick={() => changeWatched(seasonCodes, !seasonAllWatched)}>
                              {seasonAllWatched ? "Unmark season" : "Mark season watched"}
                            </button>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="wp-eplist">
                      {episodesLoading ? (
                        Array.from({ length: 5 }).map((_, i) => (
                          <div key={i} className="wp-ep-skeleton" />
                        ))
                      ) : episodesList.length > 0 ? (
                        episodesList.map((ep) => {
                          const code = episodeCode(selectedSeason, ep.episode_number);
                          const watched = watchedApi.watched.has(code);
                          return (
                          <div key={ep.id} className={`wp-ep-row ${watched ? "is-watched" : ""}`}>
                          <button
                            onClick={() => handleEpisodeSelect(ep.episode_number)}
                            className={`wp-ep ${selectedEpisode === ep.episode_number ? "is-active" : ""} ${isAired(ep) ? "has-tick" : ""}`}
                          >
                            <span className="wp-ep-thumb">
                              {ep.still_path ? (
                                <img
                                  src={`https://image.tmdb.org/t/p/w185${ep.still_path}`}
                                  srcSet={srcSet(ep.still_path, "still")}
                                  sizes="86px"
                                  alt={ep.name || `Episode ${ep.episode_number}`}
                                  loading="lazy"
                                />
                              ) : (
                                <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 text-muted">
                                  <path fillRule="evenodd" d="M4.5 5.653c0-1.427 1.529-2.33 2.779-1.643l11.54 6.347c1.295.712 1.295 2.573 0 3.286L7.28 19.99c-1.25.687-2.779-.217-2.779-1.643V5.653Z" clipRule="evenodd" />
                                </svg>
                              )}
                              <span className="wp-ep-badge">E{ep.episode_number}</span>
                            </span>

                            <span className="wp-ep-body">
                              <span className="wp-ep-title">{ep.name || `Episode ${ep.episode_number}`}</span>
                              <span className="wp-ep-meta">
                                {[ep.runtime ? `${ep.runtime}m` : null, ep.air_date]
                                  .filter(Boolean)
                                  .join(" · ") || "—"}
                              </span>
                              {selectedEpisode === ep.episode_number && showPlayer && (
                                <span className="wp-ep-now">Now playing</span>
                              )}
                            </span>
                          </button>
                          {isAired(ep) && (
                            <button
                              type="button"
                              className={`wp-ep-tick ${watched ? "is-on" : ""}`}
                              onClick={() => changeWatched([code], !watched)}
                              aria-pressed={watched}
                              aria-label={watched ? `Mark episode ${ep.episode_number} as not watched` : `Mark episode ${ep.episode_number} as watched`}
                              title={watched ? "Watched (click to undo)" : "Mark as watched"}
                            >
                              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" />
                              </svg>
                            </button>
                          )}
                          </div>
                          );
                        })
                      ) : (
                        Array.from({ length: seasonEpisodeCount }, (_, i) => i + 1).map((num) => (
                          <button
                            key={num}
                            onClick={() => handleEpisodeSelect(num)}
                            className={`wp-ep ${selectedEpisode === num ? "is-active" : ""}`}
                          >
                            <span className="wp-ep-thumb">
                              <span className="wp-ep-badge">E{num}</span>
                            </span>
                            <span className="wp-ep-body">
                              <span className="wp-ep-title">Episode {num}</span>
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </>
                )}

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
                      Some sources lag behind on new episodes — switch if this one won't load.
                    </p>
                  </>
                )}

                {railTab === "watch" && <WatchProviders id={tvShow.id} mediaType="tv" bare />}
              </div>
            </div>


          </aside>

          {/* ── Poster + info — sits under the player so the tall rail has a partner column ── */}
        <TitleDetails
          type="tv"
          item={tvShow}
          title={tvShow.name}
          meta={[
            year,
            tvShow.number_of_seasons
              ? `${tvShow.number_of_seasons} season${tvShow.number_of_seasons > 1 ? "s" : ""}`
              : null,
            spokenLanguage,
          ]}
          facts={facts}
          actions={actions}
          onPlay={startFromDetails}
          playLabel={`Play S${selectedSeason} · E${selectedEpisode}`}
          playing={showPlayer}
        />
        </div>

        <div className="wp-rise" style={{ "--d": "0.24s" }}>
          <SeasonsOverview
            seasons={tvShow.seasons || []}
            selectedSeason={selectedSeason}
            onSelectSeason={(n) => {
              setSelectedSeason(n);
              setSelectedEpisode(1);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          />

          <CastCrew id={tvShow.id} mediaType="tv" creators={tvShow.created_by || []} />

          <Reviews id={tvShow.id} mediaType="tv" />

          <MediaSlider
            title="More Like This"
            endpoint={`${API_BASE_URL}/tv/${tvShow.id}/recommendations?language=en-US`}
            accentColor="amber"
          />
        </div>

        <Footer />
      </div>

      <BackToTop />

      {showShortcuts && (
        <ShortcutsHelp items={SHORTCUTS} onClose={() => setShowShortcuts(false)} />
      )}

      {/* ── Playlist Creation Modal ── */}
      <CreatePlaylistModal actions={actions} itemLabel="series" placeholder="e.g., Series Binge List" />
    </main>
  );
};

export default TVPage;
