import { useState, useEffect, useRef } from "react";
import { usePageReady } from "../hooks/usePageReady";
import { useNavigate, useLocation, Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Navbar from "../components/Navbar";

// Component imports
import MovieCard from "../components/MovieCard";
import TvCard from "../components/TvCard";
import PlaylistCard from "../components/PlaylistCard";
import PlaylistPage from "../components/PlaylistPage";
import { MovieCardSkeletonGrid } from "../components/MovieCardSkeleton";
import DefaultAvatar from "../components/DefaultAvatar";
import { authErrorMessage } from "../utils/authErrors";

// Firebase Modules
import { auth } from "../firebase/config";
import { updateProfile, updatePassword, EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson, isAbort } from "../utils/tmdbFetch";
import { useFavorites } from "../context/FavoritesContext";

// Import playlist retrieval service
import { getUserPlaylists } from "../firebase/useFirestore";
import { usePageMeta } from "../hooks/usePageMeta";

const Account = () => {
  usePageMeta({ title: "My Account" });
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser, logout, refreshUser } = useAuth();

  // --- Real-time Dynamic Storage Arrays ---
  const [favoriteMovies, setFavoriteMovies] = useState([]);
  const [favoriteTvShows, setFavoriteTvShows] = useState([]);
  const [playlists, setPlaylists] = useState([]); 

  // --- Playlist Detail Panel Selection State ---
  // Stored by id and looked up in `playlists`, so edits made inside the open
  // playlist (removing items) show up on the cards when you go back.
  const [selectedPlaylistId, setSelectedPlaylistId] = useState(null);
  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) || null;

  // --- Accordion / Expansion States ---
  const [moviesExpanded, setMoviesExpanded] = useState(false);
  const [tvExpanded, setTvExpanded] = useState(false);
  const [playlistsExpanded, setPlaylistsExpanded] = useState(false);

  // --- Form States for Settings ---
  const [username, setUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  
  // --- Status & UX Feedback States ---
  const [isUpdating, setIsUpdating] = useState(false);
  const [statusMsg, setStatusMsg] = useState({ type: "", text: "" });
  const [photoFailed, setPhotoFailed] = useState(false);

  // --- Refs for Sidebar Section Scrolling ---
  const moviesRef = useRef(null);
  const tvRef = useRef(null);
  const playlistsRef = useRef(null);
  const settingsRef = useRef(null);

  // ── FAVORITES + PLAYLISTS ─────────────────────────────────────────────────
  // Favorite ids come from the app-wide listener (P2). Each title's details go through
  // tmdbJson's cache (P5), so a ♥ change only fetches titles not seen yet (P8).
  const { ready: favoritesReady, movieIds, tvIds } = useFavorites();
  const [favoritesLoaded, setFavoritesLoaded] = useState(false);
  const [playlistsLoaded, setPlaylistsLoaded] = useState(false);
  const loadingMedia = !currentUser ? false : !(favoritesLoaded && playlistsLoaded);
  // The intro splash waits for this (P1)
  usePageReady(!loadingMedia);

  useEffect(() => {
    if (!currentUser || !favoritesReady) return;
    const controller = new AbortController();
    const details = (type, id) =>
      tmdbJson(`${API_BASE_URL}/${type}/${id}?language=en-US`, { signal: controller.signal })
        .catch((error) => {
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

  // Sync username input state field with Auth value on mount
  useEffect(() => {
    if (currentUser?.displayName) {
      setUsername(currentUser.displayName);
    }
  }, [currentUser]);

  const scrollToSection = (elementRef) => {
    if (selectedPlaylist) {
      setSelectedPlaylistId(null);
    }
    
    if (elementRef?.current) {
      const offsetTop = elementRef.current.getBoundingClientRect().top + window.scrollY - 110;
      window.scrollTo({ top: offsetTop, behavior: "smooth" });
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login");
    } catch (error) {
      console.error("Failed to log out", error);
    }
  };

  // ── USERNAME & PASSWORD FORM SUBMIT HANDLER ──────────────────────────────
  const handleSaveChanges = async (e) => {
    e.preventDefault();
    if (!currentUser) return;

    setIsUpdating(true);
    setStatusMsg({ type: "", text: "" });

    try {
      let profileUpdated = false;

      // 1. Handle Username Update if altered
      if (username.trim() && username !== currentUser.displayName) {
        await updateProfile(auth.currentUser, { displayName: username.trim() });
        profileUpdated = true;
      }

      // 2. Handle Sensitive Password Security Chain Update if populated
      if (newPassword && isPasswordUser) {
        if (!currentPassword) {
          throw new Error("Current password is required to change to a new password.");
        }

        const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(auth.currentUser, credential);
        await updatePassword(auth.currentUser, newPassword);
        
        setCurrentPassword("");
        setNewPassword("");
        profileUpdated = true;
      }

      if (profileUpdated) {
        refreshUser(); 
      }

      setStatusMsg({ type: "success", text: "Account profile changes saved successfully!" });
    } catch (error) {
      console.error("Error updating account credentials details:", error);
      // Firebase errors have a code; our own validation errors (thrown above) only a message
      const isWrongPassword = ["auth/invalid-credential", "auth/wrong-password"].includes(error.code);
      const text = isWrongPassword
        ? "Your current password is incorrect."
        : error.code
          ? authErrorMessage(error, "Couldn't save your changes. Please try again.")
          : error.message || "Couldn't save your changes. Please try again.";
      setStatusMsg({ type: "error", text });
    } finally {
      setIsUpdating(false);
    }
  };

  // "password" = email/password sign-up; "google.com" etc. = social sign-in
  const providerIds = currentUser?.providerData?.map((p) => p.providerId) || [];
  const isPasswordUser = providerIds.includes("password");
  const providerName = providerIds.includes("google.com") ? "Google" : "sign-in provider";

  const displayUsername = currentUser?.displayName || currentUser?.email?.split("@")[0] || "User";

  // Logged-out visitors (or anyone who logs out while here) go to the login page,
  // which sends them back to /account afterwards. AuthProvider renders nothing until
  // the auth state is known, so this never fires for a user who is still loading.
  if (!currentUser) return <Navigate to="/login" replace state={{ from: location }} />;

  return (
    <div className="min-h-screen bg-brand-bg text-brand-text transition-colors duration-300 pt-28 pb-16 px-4 md:px-8 lg:px-12 max-w-[1600px] mx-auto">
      <Navbar />
      <div className="grid grid-cols-1 md:grid-cols-[260px_1fr] lg:grid-cols-[300px_1fr] gap-8 lg:gap-12 items-start">
        
        {/* ==========================================================================
            LEFT SIDEBAR (User Summary + Navigation Control)
            ========================================================================== */}
        <aside className="flex flex-col items-center sticky top-28">
          <div className="w-32 h-32 rounded-full bg-brand-bg border-2 border-brand-text/10 shadow-inner flex items-center justify-center overflow-hidden mb-4">
            {currentUser?.photoURL && !photoFailed ? (
              // Google profile photos can 403 when a referrer is sent
              <img
                src={currentUser.photoURL}
                alt="Profile"
                referrerPolicy="no-referrer"
                onError={() => setPhotoFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <DefaultAvatar className="w-full h-full" />
            )}
          </div>

          <h2 className="text-2xl font-bold tracking-wide text-center break-all px-2 text-brand-text">{displayUsername}</h2>
          
          <button 
            onClick={handleLogout}
            className="mt-1 text-sm font-semibold text-muted hover:text-red-400 transition-colors cursor-pointer"
          >
            Logout
          </button>

          <div className="mt-8 w-full bg-surface border border-brand-text/10 rounded-2xl p-4 flex flex-col gap-1 shadow-xl">
            <button onClick={() => scrollToSection(moviesRef)} className="w-full text-left px-4 py-3 text-sm font-medium text-brand-text rounded-xl hover:bg-brand-text/5 transition-all cursor-pointer">
              Favourite Movies
            </button>
            <button onClick={() => scrollToSection(tvRef)} className="w-full text-left px-4 py-3 text-sm font-medium text-brand-text rounded-xl hover:bg-brand-text/5 transition-all cursor-pointer">
              Favourite TV
            </button>
            <button onClick={() => scrollToSection(playlistsRef)} className="w-full text-left px-4 py-3 text-sm font-medium text-brand-text rounded-xl hover:bg-brand-text/5 transition-all cursor-pointer">
              Playlists
            </button>
            <button onClick={() => scrollToSection(settingsRef)} className="w-full text-left px-4 py-3 text-sm font-medium text-brand-text rounded-xl hover:bg-brand-text/5 transition-all cursor-pointer">
              Settings
            </button>
          </div>
        </aside>

        {/* ==========================================================================
            RIGHT CONTENT AREA (Main Panels)
            ========================================================================== */}
        <main className="md:border-l border-brand-text/10 md:pl-8 lg:pl-12 flex flex-col gap-12">
          
          {selectedPlaylist ? (
            <PlaylistPage 
              playlist={selectedPlaylist} 
              userId={currentUser?.uid} 
              onBack={() => setSelectedPlaylistId(null)}
              onItemsChange={(updater) =>
                setPlaylists((prev) =>
                  prev.map((p) => (p.id === selectedPlaylistId ? { ...p, items: updater(p.items || []) } : p))
                )
              }
              onReload={async () => setPlaylists(await getUserPlaylists(currentUser.uid))}
              onPlaylistDeleted={(deletedId) => {
                setPlaylists(prev => prev.filter(p => p.id !== deletedId));
                setSelectedPlaylistId(null);
              }}
            />
          ) : loadingMedia ? (
            <div className="flex flex-col gap-12">
              {["Favourite Movies", "Favourite TV Shows", "Playlists"].map((label) => (
                <div key={label}>
                  <div className="h-6 w-48 rounded bg-brand-text/10 animate-pulse mb-6" />
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    <MovieCardSkeletonGrid count={5} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <>
              {/* 1. Favourite Movies Section */}
              <section ref={moviesRef} className="scroll-mt-32 transition-all">
                <button 
                  onClick={() => setMoviesExpanded(!moviesExpanded)}
                  disabled={favoriteMovies.length <= 5}
                  className={`flex items-center gap-2 group text-xl lg:text-2xl font-semibold mb-6 text-left transition-colors ${
                    favoriteMovies.length > 5 ? "hover:text-accent cursor-pointer" : "cursor-default"
                  }`}
                >
                  <span className="text-brand-text">Favourite Movies</span>
                  {favoriteMovies.length > 5 && (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className={`w-5 h-5 text-muted group-hover:text-accent transition-transform duration-300 ${moviesExpanded ? "rotate-90" : ""}`}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                  )}
                </button>

                {favoriteMovies.length === 0 ? (
                  <div className="w-full border border-dashed border-brand-text/10 rounded-2xl py-12 flex flex-col items-center justify-center text-muted gap-2">
                    <span className="text-sm font-medium tracking-wide">No Movies in Favorites</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {(moviesExpanded ? favoriteMovies : favoriteMovies.slice(0, 5)).map((movie) => (
                      <MovieCard key={`${currentUser?.uid}-${movie.id}`} movie={movie} />
                    ))}
                  </div>
                )}
              </section>

              {/* 2. Favourite TV Shows Section */}
              <section ref={tvRef} className="scroll-mt-32 transition-all">
                <button 
                  onClick={() => setTvExpanded(!tvExpanded)}
                  disabled={favoriteTvShows.length <= 5}
                  className={`flex items-center gap-2 group text-xl lg:text-2xl font-semibold mb-6 text-left transition-colors ${
                    favoriteTvShows.length > 5 ? "hover:text-accent cursor-pointer" : "cursor-default"
                  }`}
                >
                  <span className="text-brand-text">Favourite TV Shows</span>
                  {favoriteTvShows.length > 5 && (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className={`w-5 h-5 text-muted group-hover:text-accent transition-transform duration-300 ${tvExpanded ? "rotate-90" : ""}`}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                  )}
                </button>

                {favoriteTvShows.length === 0 ? (
                  <div className="w-full border border-dashed border-brand-text/10 rounded-2xl py-12 flex flex-col items-center justify-center text-muted gap-2">
                    <span className="text-sm font-medium tracking-wide">No TV Shows in Favorites</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {(tvExpanded ? favoriteTvShows : favoriteTvShows.slice(0, 5)).map((tvShow) => (
                      <TvCard key={`${currentUser?.uid}-${tvShow.id}`} tvShow={tvShow} />
                    ))}
                  </div>
                )}
              </section>

              {/* 3. Playlists Section */}
              <section ref={playlistsRef} className="scroll-mt-32 transition-all">
                <button 
                  onClick={() => setPlaylistsExpanded(!playlistsExpanded)}
                  disabled={playlists.length <= 5}
                  className={`flex items-center gap-2 group text-xl lg:text-2xl font-semibold mb-6 text-left transition-colors ${
                    playlists.length > 5 ? "hover:text-accent cursor-pointer" : "cursor-default"
                  }`}
                >
                  <span className="text-brand-text">Playlists</span>
                  {playlists.length > 5 && (
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className={`w-5 h-5 text-muted group-hover:text-accent transition-transform duration-300 ${playlistsExpanded ? "rotate-90" : ""}`}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
                    </svg>
                  )}
                </button>

                {playlists.length === 0 ? (
                  <div className="w-full border border-dashed border-brand-text/10 rounded-2xl py-12 flex flex-col items-center justify-center text-muted gap-2">
                    <span className="text-sm font-medium tracking-wide">No Playlists Found</span>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                    {(playlistsExpanded ? playlists : playlists.slice(0, 5)).map((playlist, idx) => (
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
                )}
              </section>

              {/* 4. Settings Section */}
              <section ref={settingsRef} className="scroll-mt-32 pt-4">
                <h3 className="text-xl lg:text-2xl font-semibold mb-6 text-brand-text">Settings</h3>
                
                <div className="bg-surface border border-brand-text/10 rounded-2xl p-6 lg:p-8 shadow-2xl w-full">
                    
                  {/* Form Entry Area Container */}
                  <form onSubmit={handleSaveChanges} className="flex flex-col gap-6">
                    
                    {/* Change Username */}
                    <div className="w-full max-w-2xl mx-auto flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-6">
                      <label className="text-sm font-medium text-brand-text sm:w-44 shrink-0">Change Username:</label>
                      <input 
                        type="text" 
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder={displayUsername}
                        disabled={isUpdating}
                        className="flex-1 bg-brand-bg border border-brand-text/10 rounded-xl px-4 py-2 text-sm text-brand-text placeholder:text-muted focus:outline-none focus:border-accent transition-colors disabled:opacity-50"
                      />
                    </div>

                    <hr className="border-brand-text/10 my-2 max-w-2xl w-full mx-auto" />

                    {/* Password Management: only accounts that sign in with email + password have a
                        password here; Google accounts manage theirs at Google */}
                    {isPasswordUser ? (
                      <div className="w-full max-w-2xl mx-auto flex flex-col gap-4">
                        <h4 className="text-sm font-medium text-muted tracking-wide uppercase">Change account password</h4>
                      
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                          <div className="flex flex-col gap-2">
                            <label className="text-xs font-medium text-muted">Current Password:</label>
                            <input 
                              type="password" 
                              value={currentPassword}
                              onChange={(e) => setCurrentPassword(e.target.value)}
                              disabled={isUpdating}
                              className="bg-brand-bg border border-brand-text/10 rounded-xl px-4 py-2 text-sm text-brand-text focus:outline-none focus:border-accent transition-colors disabled:opacity-50"
                            />
                          </div>
                          <div className="flex flex-col gap-2">
                            <label className="text-xs font-medium text-muted">New Password:</label>
                            <input 
                              type="password" 
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              disabled={isUpdating}
                              className="bg-brand-bg border border-brand-text/10 rounded-xl px-4 py-2 text-sm text-brand-text focus:outline-none focus:border-accent transition-colors disabled:opacity-50"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="w-full max-w-2xl mx-auto text-sm text-muted">
                        You sign in with {providerName}, so there's no password to change here. Manage it in your {providerName} account.
                      </p>
                    )}

                    {/* Feedback Message Block Banner */}
                    {statusMsg.text && (
                      <div className={`w-full max-w-2xl mx-auto text-center text-sm p-3 rounded-xl border ${
                        statusMsg.type === "success" 
                          ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400" 
                          : "bg-rose-500/10 border-rose-500/20 text-rose-400"
                      }`}>
                        {statusMsg.text}
                      </div>
                    )}

                    {/* Save Button Row */}
                    <div className="mt-2 flex justify-center">
                      <button 
                        type="submit"
                        disabled={isUpdating}
                        className="bg-accent hover:bg-accent-hover text-white font-medium text-sm px-10 py-3 rounded-xl transition-all duration-200 shadow-md shadow-accent/20 active:scale-[0.98] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {isUpdating ? "Saving Changes..." : "Save Changes"}
                      </button>
                    </div>

                  </form>
                </div>
              </section>
            </>
          )}

        </main>
      </div>
    </div>
  );
};

export default Account;