import { useState, useRef, useEffect } from "react";
import { isAdmin } from "../constants/admin";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { useDebounce } from "../hooks/useDebounce";
import { useAuth } from "../context/AuthContext"; 
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";
import { useRecentSearches } from "../hooks/useRecentSearches";
import SearchResultRow from "./SearchResultRow";
import PersonResultRow from "./PersonResultRow";
import RecentSearches from "./RecentSearches";
import NotificationBell from "./NotificationBell";
import AdminBell from "./AdminBell";
import DefaultAvatar from "./DefaultAvatar";

// Round profile picture for the navbar: the Google photo, else the default silhouette (B11)
const NavAvatar = ({ user, large = false }) => {
  const [failed, setFailed] = useState(false);
  return (
    <span className={`nav-avatar ${large ? "is-large" : ""}`}>
      {user.photoURL && !failed ? (
        <img src={user.photoURL} alt="" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      ) : (
        <DefaultAvatar />
      )}
    </span>
  );
};

const Navbar = () => {
  const navigate = useNavigate();
  const { currentUser, logout } = useAuth(); 
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  
  // New State & Ref for the Profile Dropdown Menu
  // One menu at a time in the right corner: "bell" | "account" | null (owner). Opening one closes
  // the other; a click outside the corner group (or Esc) closes it.
  const [openMenu, setOpenMenu] = useState(null);
  const profileMenuOpen = openMenu === "account";
  const setProfileMenuOpen = (open) => setOpenMenu(open ? "account" : null);
  const menusRef = useRef(null);
  
  const inputRef = useRef(null);
  const debouncedSearchTerm = useDebounce(searchTerm, 700);
  // Recent searches (F24): a clicked term is searched at once, without the typing delay
  const { terms: recentTerms, addTerm, removeTerm, clearTerms } = useRecentSearches();
  const [pickedTerm, setPickedTerm] = useState("");
  const query = !searchTerm.trim() ? "" : pickedTerm === searchTerm ? searchTerm : debouncedSearchTerm;

  // --- Theme State & Logic ---
  const [darkMode, setDarkMode] = useState(() => {
    return (
      localStorage.getItem("theme") === "dark" ||
      (!("theme" in localStorage) && window.matchMedia("(prefers-color-scheme: dark)").matches)
    );
  });

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
    // Keep the mobile browser chrome matched to the theme (set initially by the
    // boot script in index.html).
    const themeColor = document.querySelector('meta[name="theme-color"]');
    if (themeColor) themeColor.setAttribute("content", darkMode ? "#030014" : "#f8fafc");
  }, [darkMode]);
  // ----------------------------

  // Helper to extract ONLY the first word/name safely
  const getFirstName = () => {
    if (!currentUser) return "";
    const rawName = currentUser.displayName || currentUser.email.split("@")[0];
    return rawName.trim().split(/[\s._-]+/)[0];
  };

  // One request per term (`query`). The cleanup aborts the previous request, so a
  // slow response for an older term can never replace the results for the newer one.
  useEffect(() => {
    if (!query) {
      setSearchResults([]);
      setErrorMessage("");
      return;
    }

    const controller = new AbortController();
    const fetchSearch = async () => {
      setIsLoading(true);
      setErrorMessage("");
      try {
        const data = await tmdbJson(
          `${API_BASE_URL}/search/multi?query=${encodeURIComponent(query)}&language=en-US`,
          { signal: controller.signal }
        );
        if (controller.signal.aborted) return;
        const filtered = (data.results || []).filter(
          (item) =>
            item.media_type === "movie" ||
            item.media_type === "tv" ||
            // People without a photo or any known title are noise
            (item.media_type === "person" && (item.profile_path || item.known_for?.length))
        );
        setSearchResults(filtered);
        if (!filtered.length) setErrorMessage("No results found");
      } catch {
        if (controller.signal.aborted) return;
        setSearchResults([]);
        setErrorMessage("Error fetching results");
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    };

    fetchSearch();
    return () => controller.abort();
  }, [query]);

  // Outside click or Esc closes the bell / account menu (the search closes from its own blurred backdrop)
  useEffect(() => {
    if (!openMenu) return;
    const handleClickOutside = (e) => {
      if (menusRef.current && !menusRef.current.contains(e.target)) setOpenMenu(null);
    };
    const handleKey = (e) => e.key === "Escape" && setOpenMenu(null);
    // pointerdown, not mousedown: Swiper (hero, sliders) cancels pointerdown, and then the browser
    // never sends mousedown, so a click on the hero wouldn't close the menu
    document.addEventListener("pointerdown", handleClickOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("pointerdown", handleClickOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [openMenu]);

  // Genre id -> name for the result rows; loaded the first time the search opens (cached by tmdbJson)
  const [genreNames, setGenreNames] = useState({});
  const genresWanted = searchOpen || Object.keys(genreNames).length > 0;
  useEffect(() => {
    if (!genresWanted || Object.keys(genreNames).length) return;
    const controller = new AbortController();
    Promise.all(
      ["movie", "tv"].map((t) =>
        tmdbJson(`${API_BASE_URL}/genre/${t}/list?language=en-US`, { signal: controller.signal }).catch(() => ({ genres: [] }))
      )
    ).then((lists) => {
      if (controller.signal.aborted) return;
      setGenreNames(Object.fromEntries(lists.flatMap((l) => l.genres || []).map((g) => [g.id, g.name])));
    });
    return () => controller.abort();
  }, [genresWanted, genreNames]);

  useEffect(() => {
    if (!searchOpen) return;
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e) => e.key === "Escape" && closeSearchRef.current();
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("keydown", onKey);
    };
  }, [searchOpen]);

  // Every way out of the search saves the term: the one passed in (Enter, Show all), else the typed
  // one if its results are showing. Half-typed words and terms without results aren't saved (F24).
  const closeSearch = (term) => {
    if (typeof term === "string") addTerm(term);
    else if (searchResults.length && query === searchTerm) addTerm(searchTerm);
    setSearchOpen(false);
    setSearchTerm("");
    setPickedTerm("");
    setSearchResults([]);
    setErrorMessage("");
  };

  // Everything for a term. If the best match is a person, the Search page opens on People (F26)
  const searchPath = (term) => {
    const people = query === term.trim() && searchResults[0]?.media_type === "person";
    return `/search?q=${encodeURIComponent(term.trim())}${people ? "&type=person" : ""}`;
  };

  // The Esc listener is added once per opening; this gives it the current closeSearch
  const closeSearchRef = useRef(closeSearch);
  useEffect(() => {
    closeSearchRef.current = closeSearch;
  });

  const pickRecent = (term) => {
    setPickedTerm(term);
    setSearchTerm(term);
    inputRef.current?.focus();
  };

  const handleToggleTheme = () => {
    // 1. Check if the browser supports View Transitions
    if (!document.startViewTransition) {
      setDarkMode(!darkMode);
      return;
    }

    // 2. Wrap the state update in a View Transition
    document.startViewTransition(() => {
      setDarkMode(!darkMode);
    });
  };

  return (
    <nav className="main-navbar">
      <div className="main-navbar-inner">

        {/* LEFT — Logo */}
        <div
          className="navbar-logo"
          onClick={() => { navigate("/"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
        >
          <span className="navbar-logo-text">EZ Movies</span>
          <span className="navbar-logo-sub">Discover Your Favourite Movies &amp; Tv Shows Online</span>
        </div>

        {/* CENTER — theme, links, search */}
        <div className="navbar-links flex items-center gap-4">
          {/* THEME TOGGLE BUTTON */}
          <button
            onClick={handleToggleTheme}
            className="p-2 rounded-full transition-all duration-300 hover:bg-white/10 dark:hover:bg-black/20 text-gray-300 hover:text-white shrink-0"
            aria-label="Toggle theme"
          >
            {darkMode ? (
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v2.25m0 13.5V21M4.22 4.22l1.56 1.56m12.72 12.72l1.56 1.56M3 12h2.25m13.5 0H21M4.22 19.78l1.56-1.56m12.72-12.72l1.56-1.56M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9Z" />
              </svg>
            ) : (
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 text-indigo-500">
                <path strokeLinecap="round" strokeLinejoin="round" d="M21.752 15.002A9.72 9.72 0 0 1 18 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 0 0 3 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 0 0 9.002-5.998Z" />
              </svg>
            )}
          </button>

          <button className="navbar-link" onClick={() => { navigate("/"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            Home
          </button>
          <button className="navbar-link" onClick={() => { navigate("/movies"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            Movies
          </button>
          <button className="navbar-link" onClick={() => { navigate("/tv-shows"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            TV Shows
          </button>
          <button className="navbar-link" onClick={() => { navigate("/search"); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            Browse
          </button>


          <button
            className={`navbar-search-btn ${searchOpen ? "is-active" : ""}`}
            onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
            aria-expanded={searchOpen}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 shrink-0">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0Z" />
              </svg>
            <span>Search</span>
          </button>
        </div>

        {/* RIGHT — bell + account (or Login) */}
        <div className="navbar-right" ref={menusRef}>
          {/* Phones: the middle row is hidden, so search lives here */}
          <button className="navbar-search-btn navbar-search-btn-phone" onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))} aria-label="Search">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4 shrink-0">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0Z" />
              </svg>
          </button>
          {currentUser && (
            // One tray for the round icons (not relative: their panels hang from .navbar-right)
            <div className="nav-icons">
              <NotificationBell open={openMenu === "bell"} onOpenChange={(open) => setOpenMenu(open ? "bell" : null)} />
              {/* Admins only: open problem reports (renders nothing for everyone else) */}
              <AdminBell open={openMenu === "admin"} onOpenChange={(open) => setOpenMenu(open ? "admin" : null)} />
            </div>
          )}
          {/* Conditional Auth Layout */}
          {!currentUser ? (
            <button className="navbar-link hidden sm:block" onClick={() => navigate("/login")}>
              Login
            </button>
          ) : (
            <div className="hidden sm:block">
              {/* Signed-in account pill: avatar + first name, so it's obvious you're logged in */}
              <button
                onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                className={`nav-account ${profileMenuOpen ? "is-open" : ""}`}
                aria-haspopup="menu"
                aria-expanded={profileMenuOpen}
                title={`Signed in as ${currentUser.displayName || currentUser.email}`}
              >
                <NavAvatar user={currentUser} />
                <span className="nav-account-name">{getFirstName()}</span>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className={`nav-account-chev ${profileMenuOpen ? "rotate-180" : ""}`} aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
                </svg>
              </button>

              {profileMenuOpen && (
                <div className="nav-account-menu ui-menu" role="menu">
                  <div className="nav-account-head">
                    <NavAvatar user={currentUser} large />
                    <div className="min-w-0">
                      <p className="nav-account-kicker">Signed in as</p>
                      <p className="nav-account-full">{currentUser.displayName || getFirstName()}</p>
                      <p className="nav-account-email">{currentUser.email}</p>
                    </div>
                  </div>
                  <div className="ui-menu-divider" />
                  <button role="menuitem" onClick={() => { navigate("/account"); setProfileMenuOpen(false); }} className="nav-account-item">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                    </svg>
                    My account
                  </button>
                  {isAdmin(currentUser) && (
                    <button role="menuitem" onClick={() => { navigate("/admin"); setProfileMenuOpen(false); }} className="nav-account-item">
                      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
                      </svg>
                      Admin
                    </button>
                  )}
                  <button role="menuitem" onClick={() => { logout(); setProfileMenuOpen(false); }} className="nav-account-item is-danger">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15M12 9l-3 3m0 0l3 3m-3-3h12.75" />
                    </svg>
                    Log out
                  </button>
                </div>
              )}
            </div>
          )}


          {/* Mobile hamburger */}
          <button
            className="sm:hidden text-brand-text ml-2 cursor-pointer"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-6 h-6">
              {mobileMenuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {/* Search box under the navbar; the page behind blurs. Portalled to <body>: the navbar's
          backdrop-filter would otherwise make this fixed overlay relative to the navbar. */}
      {createPortal(
        <div className={`nav-search-layer ${searchOpen ? "is-open" : ""}`} aria-hidden={!searchOpen}>
          <div className="nav-search-backdrop" onClick={closeSearch} />
          <div className="nav-search-panel" role="search">
            <div className="navbar-search-input-row">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5 shrink-0 text-muted">
                <path strokeLinecap="round" strokeLinejoin="round" d="m21 21-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0Z" />
              </svg>
              <input
                ref={inputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && searchTerm.trim()) {
                    navigate(searchPath(searchTerm));
                    closeSearch(searchTerm);
                  }
                }}
                placeholder="Search movies, shows & people..."
                className="navbar-search-input"
                tabIndex={searchOpen ? 0 : -1}
              />
              <button onClick={closeSearch} className="navbar-search-close" aria-label="Close search" tabIndex={searchOpen ? 0 : -1}>
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-5 h-5">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {searchOpen && !searchTerm.trim() && (
              <RecentSearches terms={recentTerms} onPick={pickRecent} onRemove={removeTerm} onClear={clearTerms} />
            )}

            {searchOpen && query && (
              <div className="navbar-search-dropdown">
                {isLoading ? (
                  <p className="text-center py-5 text-gray-400 text-sm">Searching...</p>
                ) : errorMessage ? (
                  <p className="text-center py-5 text-red-400 text-sm">{errorMessage}</p>
                ) : (
                    <div className="relative">
                      <ul className="max-h-[calc(100vh-230px)] overflow-y-auto">
                        {searchResults.map((item) => (
                          <li key={`${item.media_type}-${item.id}`}>
                            {item.media_type === "person" ? (
                              <PersonResultRow person={item} onOpen={closeSearch} />
                            ) : (
                              <SearchResultRow item={item} genreNames={genreNames} onOpen={closeSearch} />
                            )}
                          </li>
                        ))}
                      </ul>
                      <button
                        type="button"
                        className="nav-search-showall"
                        onClick={() => {
                          navigate(searchPath(searchTerm));
                          closeSearch(searchTerm);
                        }}
                      >
                        Show All Results →
                      </button>
                    </div>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* Mobile dropdown menu */}
      {mobileMenuOpen && (
        <div className="mobile-menu fade-in sm:hidden">
          {currentUser && (
            <>
              <div className="lg:px-6 px-3 py-3 border-b border-white/5 text-xs font-bold text-indigo-400 uppercase tracking-wider">
                Logged in as: {getFirstName()}
              </div>
              <button className="mobile-menu-link" onClick={() => { navigate("/account"); setMobileMenuOpen(false); }}>Account</button>
            </>
          )}
          <button className="mobile-menu-link" onClick={() => { navigate("/"); window.scrollTo({ top: 0, behavior: "smooth" }); setMobileMenuOpen(false); }}>Home</button>
          <button className="mobile-menu-link" onClick={() => { navigate("/movies"); window.scrollTo({ top: 0, behavior: "smooth" }); setMobileMenuOpen(false); }}>Movies</button>
          <button className="mobile-menu-link" onClick={() => { navigate("/tv-shows"); window.scrollTo({ top: 0, behavior: "smooth" }); setMobileMenuOpen(false); }}>TV Shows</button>
          <button className="mobile-menu-link" onClick={() => { navigate("/search"); window.scrollTo({ top: 0, behavior: "smooth" }); setMobileMenuOpen(false); }}>Browse</button>
          
          <button 
            className={`mobile-menu-link ${currentUser ? "text-red-400 font-semibold" : ""}`} 
            onClick={() => {
              if (currentUser) {
                logout();
              } else {
                navigate("/login");
              }
              setMobileMenuOpen(false);
            }}
          >
            {currentUser ? "Logout" : "Login"}
          </button>
        </div>
      )}
    </nav>
  );
};

export default Navbar;