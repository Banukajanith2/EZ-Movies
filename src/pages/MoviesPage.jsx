import { useState, useEffect } from "react";
import { usePageReady } from "../hooks/usePageReady";
import { API_BASE_URL, API_OPTIONS } from "../constants/tmdbapicall";
import { parseYearRange, WATCH_REGION } from "../constants/filters";
import Navbar from "../components/Navbar";
import MovieCard from "../components/MovieCard";
import { MovieCardSkeletonGrid } from "../components/MovieCardSkeleton";
import Footer from "../components/Footer";
import Pagination from "../components/Pagination";
import FilterSidebar from "../components/FilterSidebar";
import { usePageMeta } from "../hooks/usePageMeta";
import { useBrowseParams } from "../hooks/useBrowseParams";

const CATEGORIES = [
  { value: "popular",     label: "Popular",     icon: "🔥" },
  { value: "top_rated",   label: "Top Rated",   icon: "⭐" },
  { value: "now_playing", label: "Now Playing", icon: "🎬" },
  { value: "upcoming",    label: "Upcoming",    icon: "📅" },
];

const isoDate = (d) => d.toISOString().split("T")[0];

const buildDiscoverUrl = ({ category, page, selectedGenres, selectedProviders, language, rating, yearRange }) => {
  const url = new URL(`${API_BASE_URL}/discover/movie`);
  url.searchParams.set("page", page);
  url.searchParams.set("language", "en-US");
  url.searchParams.set("include_adult", "false");

  if (category === "top_rated") {
    url.searchParams.set("sort_by", "vote_average.desc");
    url.searchParams.set("vote_count.gte", "200");
  } else {
    url.searchParams.set("sort_by", "popularity.desc");
    url.searchParams.set("vote_count.gte", "10");
  }

  const today = new Date();
  if (category === "now_playing") {
    const past = new Date(today);
    past.setDate(past.getDate() - 45);
    url.searchParams.set("primary_release_date.gte", isoDate(past));
    url.searchParams.set("primary_release_date.lte", isoDate(today));
  } else if (category === "upcoming") {
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    url.searchParams.set("primary_release_date.gte", isoDate(tomorrow));
  }

  if (selectedGenres.length) url.searchParams.set("with_genres", selectedGenres.join(","));
  if (selectedProviders.length) {
    url.searchParams.set("with_watch_providers", selectedProviders.join("|"));
    url.searchParams.set("watch_region", WATCH_REGION);
  }
  if (language) url.searchParams.set("with_original_language", language);
  if (rating) url.searchParams.set("vote_average.gte", rating);

  // A manual year range overrides the category's implicit date window.
  const yearObj = parseYearRange(yearRange);
  if (yearObj.gte) {
    url.searchParams.set("primary_release_date.gte", `${yearObj.gte}-01-01`);
    url.searchParams.set("primary_release_date.lte", `${yearObj.lte}-12-31`);
  }

  return url;
};

const MoviesPage = () => {
  usePageMeta({
    title: "Movies",
    description:
      "Browse movies by genre, year, rating and language. Filter thousands of titles and stream them in HD on EZ Movies.",
  });
  // Filters and page live in the URL so Back from a title restores them
  const {
    category, setCategory,
    selectedGenres, toggleGenre,
    selectedProviders, toggleProvider,
    language, setLanguage,
    rating, setRating,
    yearRange, setYearRange,
    page, setPage,
    reset: handleReset,
  } = useBrowseParams();
  const [genres, setGenres] = useState([]);

  const [movies, setMovies] = useState([]);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  // The intro splash waits for this (P1)
  usePageReady(!loading);
  const [error, setError] = useState("");
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    const fetchGenres = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/genre/movie/list?language=en-US`, API_OPTIONS);
        const data = await res.json();
        setGenres(data.genres || []);
      } catch { /* silent */ }
    };
    fetchGenres();
  }, []);

  useEffect(() => {
    let cancelled = false; // ignore a slow response once newer filters are in

    const fetchMovies = async () => {
      setLoading(true);
      setError("");
      window.scrollTo({ top: 0, behavior: "smooth" });
      try {
        const url = buildDiscoverUrl({ category, page, selectedGenres, selectedProviders, language, rating, yearRange });
        const response = await fetch(url.toString(), API_OPTIONS);
        if (!response.ok) throw new Error("Failed to fetch movies");
        const data = await response.json();
        if (cancelled) return;
        setMovies(data.results || []);
        setTotalPages(data.total_pages || 1);
        if (!(data.results || []).length) setError("No movies match these filters.");
      } catch (err) {
        if (cancelled) return;
        setError("Something went wrong. Please try again.");
        console.error("Error fetching movies:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    fetchMovies();
    return () => { cancelled = true; };
  }, [category, page, selectedGenres, selectedProviders, language, rating, yearRange]);

  const activeFilterCount =
    selectedGenres.length + selectedProviders.length +
    (language ? 1 : 0) + (rating ? 1 : 0) + (yearRange ? 1 : 0);

  return (
    <div className="relative min-h-screen bg-brand-bg text-brand-text transition-colors duration-300">
      <div className="pattern" />
      <div className="footer-img" />

      <Navbar />

      <div className="browse-page-wrapper">
        <div className="flex justify-end mb-4 lg:hidden">
          <button
            onClick={() => setMobileFiltersOpen(true)}
            className="flex items-center gap-2 text-sm font-medium bg-surface border border-brand-text/10 text-brand-text px-3 py-2 rounded-lg cursor-pointer"
          >
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-4 h-4">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 1 1-3 0m3 0a1.5 1.5 0 1 0-3 0M3.75 6H7.5m9 12h3.75m-3.75 0a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m-9.75 0H10.5M3.75 12H15m0 0a1.5 1.5 0 1 0 3 0m-3 0a1.5 1.5 0 1 1 3 0m3.75 0h-3.75" />
            </svg>
            Filters
            {activeFilterCount > 0 && (
              <span className="bg-accent text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Row stretches to the taller of the filter rail and the results, so the
            pagination (mt-auto) sits level with the bottom of the rail on short pages */}
        <div className="flex gap-6 items-stretch mb-10">
          <FilterSidebar
            categories={CATEGORIES}
            category={category}
            onCategoryChange={setCategory}
            genres={genres}
            selectedGenres={selectedGenres}
            onToggleGenre={toggleGenre}
            selectedProviders={selectedProviders}
            onToggleProvider={toggleProvider}
            language={language}
            onLanguageChange={setLanguage}
            rating={rating}
            onRatingChange={setRating}
            yearRange={yearRange}
            onYearRangeChange={setYearRange}
            onReset={handleReset}
            isOpen={mobileFiltersOpen}
            onClose={() => setMobileFiltersOpen(false)}
          />

          <div className="flex-1 min-w-0 flex flex-col">

            <section className="search-results-grid browse-results-grid">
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
                movies.map((movie) => (
                  <MovieCard key={movie.id} movie={movie} className="movie-card" />
                ))
              )}
            </section>

            {!loading && movies.length > 0 && (
              <div className="flex justify-center mt-auto pt-6">
                <Pagination page={page} setPage={setPage} totalPages={totalPages} />
              </div>
            )}
          </div>
        </div>

        <Footer />
      </div>
    </div>
  );
};

export default MoviesPage;
