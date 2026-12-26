import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { LANGUAGES, RATINGS, YEAR_RANGES, PROVIDERS, WATCH_REGION, parseYearRange, providerIds } from "../constants/filters";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";

/* ── Small building blocks ─────────────────────────────────── */

const Chevron = ({ open }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"
    className={`fs-chevron ${open ? "is-open" : ""}`} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="m19.5 8.25-7.5 7.5-7.5-7.5" />
  </svg>
);

/**
 * Collapsible section. The body animates its height with the grid-rows trick
 * (0fr ↔ 1fr), so no fixed max-height or inner scrolling is needed.
 */
const Section = ({ title, count = 0, defaultOpen = true, children, filterKey }) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="fs-section" data-filter={filterKey}>
      <button type="button" className="fs-section-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <span className="fs-section-title">{title}</span>
        {count > 0 && <span className="fs-section-count">{count}</span>}
        <Chevron open={open} />
      </button>
      <div className={`fs-collapse ${open ? "is-open" : ""}`}>
        <div className="fs-collapse-inner">{children}</div>
      </div>
    </section>
  );
};

const Chip = ({ active, onClick, children }) => (
  <button type="button" className={`fs-chip ${active ? "is-active" : ""}`} onClick={onClick} aria-pressed={active}>
    {children}
  </button>
);

/** Streaming services as logo tiles. The logos come from TMDB, so a rebrand shows up by itself; until then (or on error) an initial. */
const ProviderTiles = ({ selected, onToggle }) => {
  const [logos, setLogos] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    tmdbJson(`${API_BASE_URL}/watch/providers/tv?watch_region=${WATCH_REGION}&language=en-US`, { signal: controller.signal })
      .then((data) => setLogos(Object.fromEntries((data.results || []).map((p) => [p.provider_id, p.logo_path]))))
      .catch(() => { /* silent: the names are enough */ });
    return () => controller.abort();
  }, []);

  return (
    <div className="fs-providers">
      {PROVIDERS.map((p) => {
        const logo = providerIds(p.id).map((id) => logos[id]).find(Boolean);
        const active = selected.includes(p.id);
        return (
          <button type="button" key={p.id} className={`fs-provider ${active ? "is-active" : ""}`} onClick={() => onToggle(p.id)} aria-pressed={active}>
            <span className="fs-provider-logo">
              {logo ? <img src={`https://image.tmdb.org/t/p/w92${logo}`} alt="" /> : p.name[0]}
            </span>
            <span className="fs-provider-name">{p.name}</span>
          </button>
        );
      })}
    </div>
  );
};

const CloseIcon = ({ className = "w-3 h-3" }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={3} stroke="currentColor" className={className} aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
  </svg>
);

/** Ratings below 5 are rarely useful as a minimum, so only show them if one is already selected */
const visibleRatings = (current) =>
  RATINGS.filter((r) => r.value === "" || Number(r.value) >= 5 || r.value === current);

const NAVBAR_OFFSET = 96; // matches the fixed navbar height (top-24)
const BOTTOM_GAP = 16;

/**
 * The rail never scrolls internally, so when it's taller than the window it uses
 * the "sticky bottom" pattern: `top` becomes negative by the overflow, so the
 * panel scrolls with the page until its bottom edge reaches the bottom of the
 * window, then sticks there. When it fits, it simply sticks under the navbar.
 * Re-measured whenever the panel resizes (sections opening/closing, chips wrapping).
 */
const useStickyFit = () => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const top = Math.min(NAVBAR_OFFSET, window.innerHeight - el.offsetHeight - BOTTOM_GAP);
      el.style.top = `${top}px`;
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);
  return ref;
};

const yearLabel = (value) => {
  const known = YEAR_RANGES.find((y) => y.value === value);
  if (known) return known.label;
  const { gte, lte } = parseYearRange(value);
  return gte === lte ? gte : `${gte}–${lte}`;
};

/**
 * Movie/TV discovery filter panel: a sticky rail on desktop, a slide-in drawer below lg.
 * `categories` is caller-defined so movie and TV pages can offer different presets
 * (e.g. "Upcoming" doesn't map cleanly to a TV concept).
 * `tone="tv"` switches the panel's accent to the amber used on TV show cards.
 */
const FilterSidebar = ({
  tone = "movie",
  categories,
  category,
  onCategoryChange,
  genres,
  selectedGenres,
  onToggleGenre,
  selectedProviders,
  onToggleProvider,
  language,
  onLanguageChange,
  rating,
  onRatingChange,
  yearRange,
  onYearRangeChange,
  onReset,
  isOpen,
  onClose,
}) => {
  const railRef = useStickyFit();
  // Everything that narrows the results (the category is a preset, not a filter)
  const active = [
    ...selectedGenres.map((id) => ({
      key: `g${id}`,
      label: genres.find((g) => g.id === id)?.name || "Genre",
      remove: () => onToggleGenre(id),
    })),
    ...selectedProviders.map((id) => ({
      key: `p${id}`,
      label: PROVIDERS.find((p) => p.id === id)?.name || "Service",
      remove: () => onToggleProvider(id),
    })),
    yearRange && { key: "year", label: yearLabel(yearRange), remove: () => onYearRangeChange("") },
    rating && { key: "rating", label: `★ ${rating}+`, remove: () => onRatingChange("") },
    language && {
      key: "lang",
      label: LANGUAGES.find((l) => l.code === language)?.label || language.toUpperCase(),
      remove: () => onLanguageChange(""),
    },
  ].filter(Boolean);

  const renderPanel = (inDrawer) => (
    <div className={`fs-panel ${tone === "tv" ? "fs-tone-tv" : ""}`}>
      {/* Header */}
      <div className="fs-head">
        <h2 className="fs-heading">
          Filters
          {active.length > 0 && <span className="fs-head-count">{active.length}</span>}
        </h2>
        <div className="flex items-center gap-1">
          {active.length > 0 && (
            <button type="button" onClick={onReset} className="fs-clear">Clear all</button>
          )}
          {inDrawer && (
            <button type="button" onClick={onClose} className="fs-close" aria-label="Close filters">
              <CloseIcon className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Active filters, each removable */}
      {active.length > 0 && (
        <div className="fs-active">
          {active.map((f) => (
            <button type="button" key={f.key} className="fs-active-chip" onClick={f.remove} title={`Remove ${f.label}`}>
              {f.label}
              <CloseIcon />
            </button>
          ))}
        </div>
      )}

      {/* Category presets: a 2×2 grid instead of a tall list */}
      <div className="fs-cats">
        {categories.map((cat) => (
          <button
            type="button"
            key={cat.value}
            onClick={() => onCategoryChange(cat.value)}
            className={`fs-cat ${category === cat.value ? "is-active" : ""}`}
            aria-pressed={category === cat.value}
          >
            <span className="fs-cat-icon" aria-hidden="true">{cat.icon}</span>
            <span className="fs-cat-label">{cat.label}</span>
          </button>
        ))}
      </div>

      <Section title="Genres" count={selectedGenres.length} filterKey="genres">
        {genres.length === 0 ? (
          <p className="text-xs text-muted">Loading genres…</p>
        ) : (
          <div className="fs-chips">
            {genres.map((g) => (
              <Chip key={g.id} active={selectedGenres.includes(g.id)} onClick={() => onToggleGenre(g.id)}>
                {g.name}
              </Chip>
            ))}
          </div>
        )}
      </Section>

      <Section title="Streaming on" count={selectedProviders.length} filterKey="providers">
        <ProviderTiles selected={selectedProviders} onToggle={onToggleProvider} />
        <p className="fs-note">Availability in the US.</p>
      </Section>

      <Section title="Release year" count={yearRange ? 1 : 0} filterKey="year">
        <div className="fs-chips">
          {YEAR_RANGES.map((y) => (
            <Chip key={y.value || "all"} active={yearRange === y.value} onClick={() => onYearRangeChange(y.value)}>
              {y.label}
            </Chip>
          ))}
        </div>
      </Section>

      <Section title="Minimum rating" count={rating ? 1 : 0} filterKey="rating">
        <div className="fs-segment">
          {visibleRatings(rating).map((r) => (
            <button
              type="button"
              key={r.value || "any"}
              onClick={() => onRatingChange(r.value)}
              className={`fs-segment-btn ${rating === r.value ? "is-active" : ""}`}
              aria-pressed={rating === r.value}
            >
              {r.value ? `${r.value}+` : "Any"}
            </button>
          ))}
        </div>
      </Section>

      {/* Less used: starts collapsed unless it holds an active filter */}
      <Section title="Original language" count={language ? 1 : 0} defaultOpen={!!language} filterKey="language">
        <select value={language} onChange={(e) => onLanguageChange(e.target.value)} className="fs-select" aria-label="Original language">
          <option value="">Any language</option>
          {LANGUAGES.map((l) => (
            <option key={l.code} value={l.code}>{l.label}</option>
          ))}
        </select>
      </Section>
    </div>
  );

  return (
    <>
      {/* Desktop: sticky rail, always shown in full (no inner scrolling) */}
      <aside ref={railRef} className="fs-rail hidden lg:block" aria-label="Filters">
        {renderPanel(false)}
      </aside>

      {/* Mobile / tablet: slide-in drawer */}
      {isOpen && createPortal(
        <div className="fixed inset-0 z-[100] lg:hidden" role="dialog" aria-modal="true" aria-label="Filters">
          <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <div className="fs-drawer">
            {renderPanel(true)}
          </div>
        </div>,
        document.body
      )}
    </>
  );
};

export default FilterSidebar;
