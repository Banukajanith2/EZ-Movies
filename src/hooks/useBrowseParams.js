import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

/** "28,35" → [28, 35] */
const parseIds = (value) =>
  value ? value.split(",").map(Number).filter((n) => Number.isFinite(n)) : [];

/**
 * Filter + page state for the Movies / TV Shows browse pages, stored in the URL
 * (?cat=top_rated&genres=28,35&providers=8&lang=ja&rating=7&year=2020-2025&page=3).
 *
 * Keeping it in the URL means opening a title and pressing Back returns to the
 * same filters and page, and a filtered view can be shared as a link.
 *
 * Every change uses `replace`, so tweaking filters doesn't pile up history entries:
 * Back always leaves the browse page rather than undoing filters one at a time.
 * Any filter change drops `page`, i.e. goes back to page 1, in the same update,
 * so there's one fetch, not a fetch for the old page followed by one for page 1.
 */
export const useBrowseParams = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const category = searchParams.get("cat") || "popular";
  const genresParam = searchParams.get("genres") || "";
  const providersParam = searchParams.get("providers") || "";
  const language = searchParams.get("lang") || "";
  const rating = searchParams.get("rating") || "";
  const yearRange = searchParams.get("year") || ""; // e.g. "2026", "2020-2025", "before-1990"
  const page = Math.max(1, Number(searchParams.get("page")) || 1);

  // Memoised on the raw string so effects depending on them only re-run on real changes
  const selectedGenres = useMemo(() => parseIds(genresParam), [genresParam]);
  const selectedProviders = useMemo(() => parseIds(providersParam), [providersParam]);

  /** Set (or clear, when empty/default) one param; filter changes reset to page 1. */
  const update = useCallback(
    (key, value, { keepPage = false } = {}) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value === "" || value === null || value === undefined) next.delete(key);
          else next.set(key, String(value));
          if (!keepPage) next.delete("page");
          return next;
        },
        { replace: true }
      );
    },
    [setSearchParams]
  );

  const toggleIn = (list, id) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  return {
    category,
    selectedGenres,
    selectedProviders,
    language,
    rating,
    yearRange,
    page,
    setCategory: (value) => update("cat", value === "popular" ? "" : value),
    toggleGenre: (id) => update("genres", toggleIn(selectedGenres, id).join(",")),
    toggleProvider: (id) => update("providers", toggleIn(selectedProviders, id).join(",")),
    setLanguage: (value) => update("lang", value),
    setRating: (value) => update("rating", value),
    setYearRange: (value) => update("year", value),
    // Pagination passes either a number or an updater function
    setPage: (value) => {
      const next = typeof value === "function" ? value(page) : value;
      update("page", next > 1 ? next : "", { keepPage: true });
    },
    reset: () => setSearchParams({}, { replace: true }),
  };
};

export default useBrowseParams;
