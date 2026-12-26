import { useState, useEffect, useMemo } from "react";
import { usePageReady } from "../hooks/usePageReady";
import { useNavigate, useLocation, Navigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useReminders } from "../context/RemindersContext";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";

import MovieCard from "../components/MovieCard";
import TvCard from "../components/TvCard";
import PlaylistCard from "../components/PlaylistCard";
import PlaylistPage from "../components/PlaylistPage";
import { MovieCardSkeletonGrid } from "../components/MovieCardSkeleton";
import DefaultAvatar from "../components/DefaultAvatar";
import { authErrorMessage } from "../utils/authErrors";
import { imageUrl } from "../utils/tmdbImage";

import { auth } from "../firebase/config";
import { updateProfile, updatePassword, EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson, isAbort } from "../utils/tmdbFetch";
import { useFavorites } from "../context/FavoritesContext";
import { getUserPlaylists } from "../firebase/useFirestore";
import { usePageMeta } from "../hooks/usePageMeta";

/**
 * /account (redesigned 2026-12-18, owner: "modern and polished"). A profile banner (blurred backdrop
 * of a favourite title), section tiles that double as tabs (section in ?tab=, survives Back), and the
 * section below: favourite movies / TV shows (sortable grids), playlists (open inline), settings cards.
 * Styles: the `acc-` section of index.css.
 */
const TABS = [
  { id: "movies", label: "Movies", hint: "Favourite movies", icon: "🎬" },
  { id: "tv", label: "TV Shows", hint: "Favourite shows", icon: "📺" },
  { id: "playlists", label: "Playlists", hint: "Your collections", icon: "🎞️" },
  { id: "settings", label: "Settings", hint: "Profile & security", icon: "⚙️" },
];

const SORTS = [
  ["recent", "Recently added"],
  ["title", "Title A–Z"],
  ["rating", "Top rated"],
];

function sortTitles(list, sort) {
  const copy = [...list]; // tmdbJson objects are shared: never sort in place
  if (sort === "recent") return copy.reverse(); // ids are stored oldest first
  if (sort === "rating") return copy.sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0));
  return copy.sort((a, b) => (a.title || a.name || "").localeCompare(b.title || b.name || ""));
}

const memberSince = (user) => {
  const t = user?.metadata?.creationTime;
  return t ? new Date(t).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : null;
};

const EmptyState = ({ icon, title, text, action, onAction }) => (
  <div className="acc-empty">
    <span className="acc-empty-icon" aria-hidden="true">{icon}</span>
    <p className="acc-empty-title">{title}</p>
    <p className="acc-empty-text">{text}</p>
    {action && (
      <button type="button" className="acc-btn acc-btn-primary" onClick={onAction}>
        {action}
      </button>
    )}
  </div>
);

const Account = () => {
  usePageMeta({ title: "My Account" });
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const { currentUser, logout, refreshUser } = useAuth();
  const { showToast } = useToast();
  const reminders = useReminders();

  const tab = TABS.find((t) => t.id === params.get("tab"))?.id || "movies";
  const goTab = (id) => {
    setSelectedPlaylistId(null);
    setParams(id === "movies" ? {} : { tab: id }, { replace: true });
  };

  const [favoriteMovies, setFavoriteMovies] = useState([]);
  const [favoriteTvShows, setFavoriteTvShows] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [sort, setSort] = useState("recent");

  // Stored by id and looked up in `playlists`, so edits made inside the open playlist show on the cards (B6)
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || null;

  // Settings form
  const [username, setUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [isUpdating, setIsUpdating] = useState(false);
  const [formError, setFormError] = useState("");
  const [photoFailed, setPhotoFailed] = useState(false);

  // ── FAVORITES + PLAYLISTS ─────────────────────────────────────────────────
  // Favorite ids come from the app-wide listener (P2). Each title's details go through
  // tmdbJson's cache (P5), so a ♥ change only fetches titles not seen yet (P8).
  const { ready: favoritesReady, movieIds, tvIds } = useFavorites();
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [playlistsLoaded, setPlaylistsLoaded] = useState(false);
  const loadingMedia = !currentUser ? false : !(favoritesLoaded && playlistsLoaded);
  usePageReady(!loadingMedia); // the intro splash waits for this (P1)

  useEffect(() => {
    if (!currentUser || !favoritesReady) return;
    const controller = new AbortController();
    const details = (type, id) =>
      tmdbJson(`${API_BASE_URL}/${type}/${id}?language=en-US`, { signal: controller.signal }).catch((error) => {
        if (isAbort(error)) throw error;
        console.error(`Couldn't load ${type} ${id} for favorites:`, error);
        return null; // skip a title TMDB no longer has
      });

    Promise.all([
      Promise.all([...movieIds].map((id) => details("movie", id))),
      Promise.all([...tvIds].map((id) => details("tv", id))),
    ])
      .then(([movies, shows]) => {
        setFavoriteMovies(movies.filter(Boolean));
        setFavoriteTvShows(shows.filter(Boolean));
        setFavoritesLoaded(true);
      })
      .catch((error) => {
        if (!isAbort(error)) console.error("Error loading favorites:", error);
      });
    return () => controller.abort();
  }, [currentUser, favoritesReady, movieIds, tvIds]);

  // Playlists load once; edits made on this page update `playlists` directly
  useEffect(() => {
    if (!currentUser) return;
    let cancelled = false;
    getUserPlaylists(currentUser.uid)
      .then((list) => { if (!cancelled) setPlaylists(list); })
      .catch((error) => console.error("Error loading playlists:", error))
      .finally(() => { if (!cancelled) setPlaylistsLoaded(true); });
    return () => { cancelled = true; };
  }, [currentUser]);

  useEffect(() => {
    if (currentUser?.displayName) setUsername(currentUser.displayName);
  }, [currentUser]);

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login");
    } catch (error) {
      console.error("Failed to log out", error);
    }
  };

  // "password" = email/password sign-up; "google.com" etc. = social sign-in
  const providerIds = currentUser?.providerData?.map((p) => p.providerId) || [];
  const isPasswordUser = providerIds.includes("password");
  const providerName = providerIds.includes("google.com") ? "Google" : isPasswordUser ? "Email" : "sign-in provider";
  const displayUsername = currentUser?.displayName || currentUser?.email?.split("@")[0] || "User";
  const nameChanged = username.trim() && username.trim() !== (currentUser?.displayName || "");
  const canSave = !isUpdating && (nameChanged || (isPasswordUser && newPassword));

  const handleSaveChanges = async (e) => {
    e.preventDefault();
    if (!currentUser) return;
    setIsUpdating(true);
    setFormError("");
    try {
      let profileUpdated = false;
      if (nameChanged) {
        await updateProfile(auth.currentUser, { displayName: username.trim() });
        profileUpdated = true;
      }
      if (newPassword && isPasswordUser) {
        if (!currentPassword) throw new Error("Enter your current password to set a new one.");
        const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, credential);
        await updatePassword(auth.currentUser, newPassword);
        setCurrentPassword("");
        setNewPassword("");
        profileUpdated = true;
      }
      if (profileUpdated) refreshUser();
      showToast("Your changes are saved.");
    } catch (error) {
      console.error("Error updating account:", error);
      // Firebase errors have a code; our own validation errors (thrown above) only a message
      const isWrongPassword = ["auth/invalid-credential", "auth/wrong-password"].includes(error.code);
      const text = isWrongPassword
        ? "Your current password is incorrect."
        : error.code
          ? authErrorMessage(error, "Couldn't save your changes. Please try again.")
          : error.message || "Couldn't save your changes. Please try again.";
      setFormError(text);
    } finally {
      setIsUpdating(false);
    }
  };

  // Banner: the backdrop of the newest favourite that has one
  const backdrop = useMemo(() => {
    const pick = [...favoriteMovies, ...favoriteTvShows].reverse().find((t) => t.backdrop_path);
    return pick ? imageUrl(pick.backdrop_path, 780) : null; // blurred, so a small one is enough
  }, [favoriteMovies, favoriteTvShows]);

  const counts = {
    movies: favoriteMovies.length,
    tv: favoriteTvShows.length,
    playlists: playlists.length,
    settings: null,
  };
  const since = memberSince(currentUser);
  const following = reminders?.following?.length || 0;

  // Logged-out visitors (or anyone who logs out here) go to /login, which sends them back (B4)
  if (!currentUser) return <Navigate to="/login" replace state={{ from: location }} />;

  const avatar = currentUser.photoURL && !photoFailed ? (
    // Google profile photos can 403 when a referrer is sent
    <img src={currentUser.photoURL} alt="" referrerPolicy="no-referrer" onError={() => setPhotoFailed(true)} />
  ) : (
    <DefaultAvatar className="h-full w-full" />
  );

  const titleGrid = (type) => {
    const list = type === "movie" ? favoriteMovies : favoriteTvShows;
    const label = type === "movie" ? "movies" : "TV shows";
    if (!list.length)
      return (
        <EmptyState
          icon="♡"
          title={`No favourite ${label} yet`}
          text={`Tap the ♥ on any ${type === "movie" ? "movie" : "show"} to keep it here.`}
          action={type === "movie" ? "Browse movies" : "Browse TV shows"}
          onAction={() => navigate(type === "movie" ? "/movies" : "/tv-shows")}
        />
      );
    return (
      <div className="acc-grid">
        {sortTitles(list, sort).map((item) =>
          type === "movie" ? (
            <MovieCard key={`${currentUser.uid}-${item.id}`} movie={item} />
          ) : (
            <TvCard key={`${currentUser.uid}-${item.id}`} tvShow={item} />
          )
        )}
      </div>
    );
  };

  const current = TABS.find((t) => t.id === tab);

  return (
    <div className="bg-brand-bg text-brand-text min-h-screen transition-colors duration-300">
      <Navbar />
      <div className="acc-page page-body">
        {/* ── Profile banner ── */}
        <section className="acc-hero">
          <div className="acc-hero-bg" aria-hidden="true">
            {backdrop && <img src={backdrop} alt="" />}
          </div>
          <div className="acc-hero-body">
            <div className="acc-avatar">{avatar}</div>
            <div className="acc-hero-text">
              <p className="acc-kicker">My account</p>
              <h1 className="acc-name">{displayUsername}</h1>
              <p className="acc-email">{currentUser.email}</p>
              <div className="acc-chips">
                <span className="acc-chip">
                  {providerName === "Google" ? (
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.24 1.4-1.7 4.1-5.5 4.1-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12Z" /></svg>
                  ) : (
                    <span aria-hidden="true">✉️</span>
                  )}
                  Signed in with {providerName}
                </span>
                {since && <span className="acc-chip"><span aria-hidden="true">📅</span>Member since {since}</span>}
                {following > 0 && <span className="acc-chip"><span aria-hidden="true">🔔</span>Following {following}</span>}
              </div>
            </div>
            <button type="button" className="acc-btn acc-btn-ghost acc-logout" onClick={handleLogout}>
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m3 0 3-3m0 0-3-3m3 3H9" />
              </svg>
              Log out
            </button>
          </div>
        </section>

        {/* ── Section tiles (they are the tabs) ── */}
        <nav className="acc-tiles" aria-label="Account sections">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`acc-tile ${tab === t.id ? "is-active" : ""}`}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => goTab(t.id)}
            >
              <span className="acc-tile-icon" aria-hidden="true">{t.icon}</span>
              <span className="acc-tile-text">
                <span className="acc-tile-label">{t.label}</span>
                <span className="acc-tile-hint">{t.hint}</span>
              </span>
              {counts[t.id] != null && <span className="acc-tile-count">{loadingMedia ? "–" : counts[t.id]}</span>}
            </button>
          ))}
        </nav>

        {/* ── Section ── */}
        <section className="acc-panel" key={tab}>
          {!(tab === "playlists" && selectedPlaylist) && (
            <div className="acc-panel-head">
              <div>
                <h2 className="acc-panel-title">
                  {tab === "movies" ? "Favourite movies" : tab === "tv" ? "Favourite TV shows" : tab === "playlists" ? "Playlists" : "Settings"}
                  {counts[tab] > 0 && <span className="acc-panel-count">{counts[tab]}</span>}
                </h2>
                <p className="acc-panel-sub">
                  {tab === "settings" ? "Your name, password and sign-in." : tab === "playlists" ? "Open a playlist to watch or edit it." : current.hint + " you saved with ♥."}
                </p>
              </div>
              {(tab === "movies" || tab === "tv") && counts[tab] > 1 && (
                <div className="acc-seg" role="radiogroup" aria-label="Sort">
                  {SORTS.map(([id, label]) => (
                    <button key={id} type="button" role="radio" aria-checked={sort === id} className={`acc-seg-btn ${sort === id ? "is-on" : ""}`} onClick={() => setSort(id)}>
                      {label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab !== "settings" && loadingMedia ? (
            <div className="acc-grid"><MovieCardSkeletonGrid count={6} /></div>
          ) : tab === "movies" ? (
            titleGrid("movie")
          ) : tab === "tv" ? (
            titleGrid("tv")
          ) : tab === "playlists" ? (
            selectedPlaylist ? (
              <PlaylistPage
                playlist={selectedPlaylist}
                userId={currentUser.uid}
                onBack={() => setSelectedPlaylistId(null)}
                onItemsChange={(updater) =>
                  setPlaylists((prev) => prev.map((p) => (p.id === selectedPlaylistId ? { ...p, items: updater(p.items || []) } : p)))
                }
                onPatch={(fields) =>
                  setPlaylists((prev) => prev.map((p) => (p.id === selectedPlaylistId ? { ...p, ...fields } : p)))
                }
                onReload={async () => setPlaylists(await getUserPlaylists(currentUser.uid))}
                onPlaylistDeleted={(deletedId) => {
                  setPlaylists((prev) => prev.filter((p) => p.id !== deletedId));
                  setSelectedPlaylistId(null);
                }}
              />
            ) : playlists.length === 0 ? (
              <EmptyState
                icon="🎞️"
                title="No playlists yet"
                text="Use the + button on any movie or show to start a playlist."
                action="Find something to add"
                onAction={() => navigate("/")}
              />
            ) : (
              <div className="acc-grid">
                {playlists.map((playlist, idx) => (
                  <PlaylistCard
                    key={playlist.id || idx}
                    playlist={playlist}
                    onClick={() => {
                      setSelectedPlaylistId(playlist.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  />
                ))}
              </div>
            )
          ) : (
            /* ── Settings ── */
            <form onSubmit={handleSaveChanges} className="acc-settings">
              <div className="acc-card">
                <div className="acc-card-head">
                  <span className="acc-card-icon" aria-hidden="true">👤</span>
                  <div>
                    <h3 className="acc-card-title">Profile</h3>
                    <p className="acc-card-sub">How your name shows across EZ Movies.</p>
                  </div>
                </div>
                <label className="acc-field">
                  <span>Display name</span>
                  <input
                    type="text"
                    value={username}
                    maxLength={40}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={displayUsername}
                    disabled={isUpdating}
                    className="acc-input"
                  />
                </label>
                <label className="acc-field">
                  <span>Email</span>
                  <input type="email" value={currentUser.email || ""} disabled readOnly className="acc-input" />
                </label>
              </div>

              <div className="acc-card">
                <div className="acc-card-head">
                  <span className="acc-card-icon" aria-hidden="true">🔒</span>
                  <div>
                    <h3 className="acc-card-title">Password</h3>
                    <p className="acc-card-sub">{isPasswordUser ? "Change account password" : `Managed by ${providerName}`}</p>
                  </div>
                </div>
                {/* Only email/password accounts have a password here; Google accounts manage theirs at Google (B10) */}
                {isPasswordUser ? (
                  <>
                    <label className="acc-field">
                      <span>Current password</span>
                      <input type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} disabled={isUpdating} className="acc-input" autoComplete="current-password" />
                    </label>
                    <label className="acc-field">
                      <span>New password</span>
                      <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} disabled={isUpdating} className="acc-input" autoComplete="new-password" />
                    </label>
                  </>
                ) : (
                  <p className="acc-note">
                    You sign in with {providerName}, so there&apos;s no password to change here. Manage it in your {providerName} account.
                  </p>
                )}
              </div>

              <div className="acc-savebar">
                {formError ? <p className="acc-error">{formError}</p> : <p className="acc-hint">Changes apply right away on this device and your others.</p>}
                <button type="submit" disabled={!canSave} className="acc-btn acc-btn-primary">
                  {isUpdating ? "Saving…" : "Save Changes"}
                </button>
              </div>

              <div className="acc-card acc-card-row">
                <div className="acc-card-head">
                  <span className="acc-card-icon is-danger" aria-hidden="true">↪</span>
                  <div>
                    <h3 className="acc-card-title">Sign out</h3>
                    <p className="acc-card-sub">Sign out of EZ Movies on this browser.</p>
                  </div>
                </div>
                <button type="button" className="acc-btn acc-btn-danger" onClick={handleLogout}>Log out</button>
              </div>
            </form>
          )}
        </section>
      </div>
      <div className="acc-footer page-body"><Footer minimal /></div>
    </div>
  );
};

export default Account;
