import { useState, useEffect } from "react";
import { usePageReady } from "../hooks/usePageReady";
import { useSearchParams } from "react-router-dom";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";
import { excludeNewsAndTalk } from "../utils/newsTalk";
import { useRecentSearches } from "../hooks/useRecentSearches";
import Navbar from "../components/Navbar";
import MovieCard from "../components/MovieCard";
import TvCard from "../components/TvCard";
import PersonCard from "../components/PersonCard";
import { MovieCardSkeletonGrid } from "../components/MovieCardSkeleton";
import Footer from "../components/Footer";
import Pagination from "../components/Pagination";
import { LANGUAGES, RATINGS, YEAR_RANGES, parseYearRange } from "../constants/filters";
import { usePageMeta } from "../hooks/usePageMeta";

/* ── Static filter data ────────────────────────────────────── */
const SORT_OPTIONS = [
  { value: "popularity.desc",          label: "Featured"      },
  { value: "primary_release_date.desc", label: "Latest"        },
  { value: "primary_release_date.asc",  label: "Oldest"        },
  { value: "vote_average.desc",         label: "Top Rated"     }, // TMDB vote average (B27)
  { value: "original_title.asc",        label: "Alphabetical"  },
];

const tvSortMap = {
  "primary_release_date.desc": "first_air_date.desc",
  "primary_release_date.asc":  "first_air_date.asc",
  "original_title.asc":        "name.asc",
};

/* ── Select helper (Updated for Dark/Light Adaptive UI) ────── */
const FilterSelect = ({ label, value, onChange, children, disabled = false }) => (
  <div className={`flex flex-col gap-1 min-w-[110px] ${disabled ? "opacity-45" : ""}`}>
    <label className="text-[10px] font-semibold uppercase tracking-wider text-muted">
      {label}
    </label>
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      disabled={disabled}
      className="disabled:cursor-not-allowed bg-brand-bg text-brand-text text-sm rounded-lg px-2 py-1.5 border border-brand-text/10
                 focus:outline-none focus:border-accent cursor-pointer transition3s"
    >
      {children}
    </select>
  </div>
);

/* ── URL <-> search state ─────────────────────────────────────
   The committed search (query, filters, page) lives in the URL, so:
   - a new navbar search (/search?q=…) re-runs it even when already on this page
   - Back from a movie restores the exact results and page
   - a search can be shared as a link */
const DEFAULT_SORT = "popularity.desc";

const TYPES = ["movie", "tv", "person"];

const parseParams = (sp) => ({
  query:         sp.get("q") || "",
  mediaType:     TYPES.includes(sp.get("type")) ? sp.get("type") : "movie",
  selectedGenre: sp.get("genre") || "",
  rating:        sp.get("rating") || "",
  yearRange:     sp.get("year") || "",
  language:      sp.get("lang") || "",
  sortBy:        sp.get("sort") || DEFAULT_SORT,
  page:          Math.max(1, Number(sp.get("page")) || 1),
});

const buildParams = ({ query, mediaType, selectedGenre, rating, yearRange, language, sortBy, page }) => {
  const sp = new URLSearchParams();
  if (query.trim())            sp.set("q", query.trim());
  if (mediaType !== "movie")   sp.set("type", mediaType);
  if (selectedGenre)           sp.set("genre", selectedGenre);
  if (rating)                  sp.set("rating", rating);
  if (yearRange)               sp.set("year", yearRange);
  if (language)                sp.set("lang", language);
  if (sortBy !== DEFAULT_SORT) sp.set("sort", sortBy);
  if (page > 1)                sp.set("page", String(page));
  // A bare "Search" click with default filters still needs a marker so it runs
  if (![...sp.keys()].length)  sp.set("type", mediaType);
  return sp;
};

/* ── Main SearchPage ────────────────────────────────────────── */
const SearchPage = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const paramsKey = searchParams.toString();
  const committed = parseParams(searchParams);

  // Draft values: what the form shows. They only take effect on "Search".
  const [inputValue,    setInputValue]    = useState(committed.query);
  const [mediaType,     setMediaType]     = useState(committed.mediaType);
  const [selectedGenre, setSelectedGenre] = useState(committed.selectedGenre);
  const [rating,        setRating]        = useState(committed.rating);
  const [yearRange,     setYearRange]     = useState(committed.yearRange);
  const [language,      setLanguage]      = useState(committed.language);
  const [sortBy,        setSortBy]        = useState(committed.sortBy);

  usePageMeta({
    title: inputValue.trim() ? `Search: ${inputValue.trim()}` : "Search",
    description:
      "Search movies, TV shows and people on EZ Movies — filter by genre, year, rating and language to find something to watch.",
  });

  const [genres,        setGenres]        = useState([]);
  const [results,       setResults]       = useState([]);
  const [totalPages,    setTotalPages]    = useState(1);
  const [totalResults,  setTotalResults]  = useState(0);
  const [loading,       setLoading]       = useState(false);
  const [error,         setError]         = useState("");
  // The intro splash waits for the first results (P1). `loading` starts false, so also
  // wait while a search in the URL has neither results nor an error yet.
  usePageReady(!loading && (!searchParams.get("q") || results.length > 0 || error !== ""));

  /* When the URL changes (navbar search, Back/Forward), sync the form to it */
  useEffect(() => {
    const c = parseParams(new URLSearchParams(paramsKey));
    setInputValue(c.query);
    setMediaType(c.mediaType);
    setSelectedGenre(c.selectedGenre);
    setRating(c.rating);
    setYearRange(c.yearRange);
    setLanguage(c.language);
    setSortBy(c.sortBy);
  }, [paramsKey]);

  /* Genre list for the selected media type */
  useEffect(() => {
    if (mediaType === "person") return; // people have no genres
    const controller = new AbortController();
    tmdbJson(`${API_BASE_URL}/genre/${mediaType}/list?language=en-US`, { signal: controller.signal })
      .then((data) => setGenres(data.genres || []))
      .catch(() => { /* silent */ });
    return () => controller.abort();
  }, [mediaType]);

  /* Single fetch effect, driven by the URL */
  useEffect(() => {
    if (!paramsKey) {
      setResults([]); setTotalResults(0); setTotalPages(1); setError("");
      return;
    }

    const { query: q, mediaType: mt, selectedGenre: sg, rating: rt,
            yearRange: yr, language: lg, sortBy: sb, page: pg } = parseParams(new URLSearchParams(paramsKey));
    // Abort the older search: a slow response can't replace newer results
    const controller = new AbortController();
    const cancelled = () => controller.signal.aborted;

    const run = async () => {
      setLoading(true);
      setError("");
      window.scrollTo({ top: 0, behavior: "smooth" });
      try {
        const resolvedSort = mt === "tv" ? (tvSortMap[sb] || sb) : sb;
        const yearObj = parseYearRange(yr);
        let url;

        if (q.trim()) {
          url = new URL(`${API_BASE_URL}/search/${mt}`);
          url.searchParams.set("query",    q.trim());
          url.searchParams.set("page",     pg);
          url.searchParams.set("language", "en-US");
          // /search only takes the text: genre, rating, year range, language and sort
          // are discover-only, so the form disables them while there's a search term (B12)
        } else if (mt === "person") {
          // People can't be discovered with filters: without a name, show the popular ones
          url = new URL(`${API_BASE_URL}/person/popular`);
          url.searchParams.set("page",     pg);
          url.searchParams.set("language", "en-US");
        } else {
          url = new URL(`${API_BASE_URL}/discover/${mt}`);
          url.searchParams.set("page",          pg);
          url.searchParams.set("language",      "en-US");
          url.searchParams.set("sort_by",        resolvedSort);
          url.searchParams.set("include_adult",  "false");
          url.searchParams.set("vote_count.gte", sb === "vote_average.desc" ? "100" : "10");
          if (mt === "tv") excludeNewsAndTalk(url, [sg]);
          if (sg) url.searchParams.set("with_genres",            sg);
          if (rt) url.searchParams.set("vote_average.gte",       rt);
          if (lg) url.searchParams.set("with_original_language", lg);
          if (yearObj.gte) {
            const dateField = mt === "tv" ? "first_air_date" : "primary_release_date";
            url.searchParams.set(`${dateField}.gte`, `${yearObj.gte}-01-01`);
            url.searchParams.set(`${dateField}.lte`, `${yearObj.lte}-12-31`);
          }
        }

        const data = await tmdbJson(url.toString(), { signal: controller.signal });
        if (cancelled()) return;

        const tagged = (data.results || []).map(item => ({ ...item, media_type: mt }));
        setResults(tagged);
        setTotalPages(data.total_pages   || 1);
        setTotalResults(data.total_results || 0);
        if (!tagged.length) setError(mt === "person" ? "No people found with that name." : "No results found. Try adjusting your filters.");
      } catch (err) {
        if (cancelled()) return;
        setError("Something went wrong. Please try again.");
        console.error(err);
      } finally {
        if (!cancelled()) setLoading(false);
      }
    };

    run();
    return () => controller.abort();
  }, [paramsKey]);

  // A new search is its own history entry, so Back returns to the previous search
  const { addTerm } = useRecentSearches();
  const handleSearch = () => {
    addTerm(inputValue); // recent searches in the navbar search box (F24)
    setSearchParams(buildParams({
      query: inputValue, mediaType, selectedGenre, rating, yearRange, language, sortBy, page: 1,
    }));
  };

  // Paging replaces the entry, so Back from page 5 leaves search instead of stepping through pages
  const handlePageChange = (newPage) => {
    const next = typeof newPage === "function" ? newPage(committed.page) : newPage;
    setSearchParams(buildParams({ ...committed, page: next }), { replace: true });
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter") handleSearch();
  };

  // TMDB's /search endpoint can't filter or sort, so those controls only work without a title (B12)
  const peopleSearch = mediaType === "person";
  const titleSearch = inputValue.trim() !== "";
  const noFilters = titleSearch || peopleSearch;

  const handleReset = () => {
    setInputValue(""); setMediaType("movie"); setSelectedGenre("");
    setRating(""); setYearRange(""); setLanguage(""); setSortBy(DEFAULT_SORT);
    setSearchParams({});
  };

  return (
    <div className="relative min-h-screen bg-brand-bg text-brand-text transition-colors duration-300">
      <div className="pattern" />
      <div className="footer-img" />

      <Navbar />

      <div className="search-page-wrapper page-body">

        {/* ── Search & Filter card (Updated with bg-surface) ── */}
        <section className="search-filter-card bg-surface border border-brand-text/10 rounded-2xl p-6 shadow-xs">
          <h2 className="search-filter-title text-brand-text">Search</h2>

          {/* Text input row */}
          <div className="search-filter-input-row">
            <div className="search-filter-input-wrap bg-brand-bg border border-brand-text/10 rounded-xl focus-within:border-accent transition-colors duration-200">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"
                strokeWidth={2} stroke="currentColor" className="w-4 h-4 text-muted shrink-0">
                <path strokeLinecap="round" strokeLinejoin="round"
                  d="m21 21-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0Z" />
              </svg>
              <input
                type="text"
                value={inputValue}
                onChange={e => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={peopleSearch ? "Enter an actor or director's name…" : "Enter a movie or TV show title…"}
                className="search-filter-input text-brand-text placeholder:text-muted"
              />
              {inputValue && (
                <button onClick={() => setInputValue("")}
                  className="text-muted hover:text-brand-text transition-colors shrink-0 cursor-pointer">
                  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24"
                    strokeWidth={2} stroke="currentColor" className="w-4 h-4">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
            <button onClick={handleSearch} className="search-filter-btn bg-accent hover:bg-accent-hover text-white transition-colors cursor-pointer">
              Search
            </button>
          </div>

          {/* Divider */}
          <div className="border-t border-brand-text/10 my-4" />

          {/* Filter row */}
          <div className="search-filter-row">

            <FilterSelect label="Type" value={mediaType} onChange={(v) => { setMediaType(v); setSelectedGenre(""); }}>
              <option value="movie">Movies</option>
              <option value="tv">TV Shows</option>
              <option value="person">People</option>
            </FilterSelect>

            <FilterSelect disabled={noFilters} label="Genre" value={selectedGenre} onChange={setSelectedGenre}>
              <option value="">All</option>
              {genres.map(g => (
                <option key={g.id} value={g.id}>{g.name}</option>
              ))}
            </FilterSelect>

            <FilterSelect disabled={noFilters} label="Rating" value={rating} onChange={setRating}>
              {RATINGS.map(r => (
                <option key={r.value} value={r.value}>{r.label}</option>
              ))}
            </FilterSelect>

            <FilterSelect disabled={noFilters} label="Year" value={yearRange} onChange={setYearRange}>
              {YEAR_RANGES.map((yr) => (
                <option key={yr.value} value={yr.value}>{yr.label}</option>
              ))}
            </FilterSelect>

            <FilterSelect disabled={noFilters} label="Language" value={language} onChange={setLanguage}>
              <option value="">All</option>
              {LANGUAGES.map(l => (
                <option key={l.code} value={l.code}>{l.label}</option>
              ))}
            </FilterSelect>

            <FilterSelect disabled={noFilters} label="Order By" value={sortBy} onChange={setSortBy}>
              {SORT_OPTIONS.map(s => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </FilterSelect>

            <button
              onClick={handleReset}
              className="self-end mb-0.5 text-xs text-brand-text border border-brand-text/10 hover:bg-brand-text/5
                         px-3 py-1.5 rounded-lg transition3s cursor-pointer whitespace-nowrap"
            >
              Reset
            </button>
          </div>

          {peopleSearch ? (
            <p className="text-muted text-xs mt-3">
              Leave the search box empty to see popular people. Genre, rating, year, language and order are only for movies and TV shows.
            </p>
          ) : titleSearch && (
            <p className="text-muted text-xs mt-3" data-filters-note="">
              Searching by title only matches names, so genre, rating, year, language and order don&apos;t apply.
              Clear the search box to browse with filters.
            </p>
          )}

          {!loading && totalResults > 0 && (
            <p className="text-muted text-xs mt-3">
              {totalResults.toLocaleString()} results
              {committed.query && (
                <span> for <span className="text-brand-text font-medium">"{committed.query}"</span></span>
              )}
            </p>
          )}
        </section>

        {/* ── Pagination top ───────────────────────────────── */}
        {!loading && results.length > 0 && (
          <div className="flex justify-center mt-4">
            <Pagination page={committed.page} setPage={handlePageChange} totalPages={totalPages} />
          </div>
        )}

        {/* ── Results grid ─────────────────────────────────── */}
        <section className="search-results-grid grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-10">
          {loading ? (
            <MovieCardSkeletonGrid />
          ) : error ? (
            <div className="col-span-full flex flex-col items-center py-20 gap-3">
              <p className="text-muted text-sm">{error}</p>
              <button onClick={handleReset} className="text-accent hover:underline text-sm cursor-pointer">
                Clear filters
              </button>
            </div>
          ) : (
            results.map(item =>
              item.media_type === "person" ? (
                <PersonCard key={item.id} person={item} />
              ) : item.media_type === "tv" ? (
                <TvCard key={item.id} tvShow={item} className="tv-card" />
              ) : (
                <MovieCard key={item.id} movie={item} className="movie-card" />
              )
            )
          )}
        </section>

        {/* ── Pagination bottom ────────────────────────────── */}
        {!loading && results.length > 0 && (
          <div className="flex justify-center mt-4 mb-10">
            <Pagination page={committed.page} setPage={handlePageChange} totalPages={totalPages} />
          </div>
        )}

        <Footer />
      </div>
    </div>
  );
};

export default SearchPage;