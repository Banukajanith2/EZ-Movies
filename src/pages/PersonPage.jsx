import { useParams, useNavigate, useSearchParams, Navigate } from "react-router-dom";
import { idFromSlug } from "../utils/slug";
import { usePageReady } from "../hooks/usePageReady";
import { useEffect, useState } from "react";
import { API_BASE_URL } from "../constants/tmdbapicall";
import { tmdbJson } from "../utils/tmdbFetch";
import { CREDIT_SORTS, personRole, sortCredits, splitCredits } from "../utils/people";
import { useSiteConfig } from "../context/SiteConfigContext";
import { profileSrcSet } from "../utils/tmdbImage";
import { usePageMeta } from "../hooks/usePageMeta";

import Spinner from "../components/Spinner";
import Navbar from "../components/Navbar";
import MediaCard from "../components/MediaCard";
import ShareButton from "../components/ShareButton";
import Footer from "../components/Footer";
import BackToTop from "../components/BackToTop";


const formatDate = (iso) => {
  if (!iso) return null;
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
};

/** Whole years between two dates, or between a birth date and today. */
const yearsBetween = (fromIso, toIso) => {
  if (!fromIso) return null;
  const from = new Date(`${fromIso}T00:00:00`);
  const to = toIso ? new Date(`${toIso}T00:00:00`) : new Date();
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) return null;
  let age = to.getFullYear() - from.getFullYear();
  const m = to.getMonth() - from.getMonth();
  if (m < 0 || (m === 0 && to.getDate() < from.getDate())) age -= 1;
  return age;
};

const TABS = [
  { id: "movie", label: "Movies" },
  { id: "tv", label: "TV Shows" },
  { id: "directing", label: "Directing" },
  { id: "created", label: "Created" }, // TV shows they created
];
const PAGE_SIZE = 30; // cards shown per "Show more"

const PersonPage = () => {
  const { slug } = useParams();
  const navigate = useNavigate();

  const [person, setPerson] = useState(null);
  const [loading, setLoading] = useState(true);
  // The intro splash waits for this (P1)
  usePageReady(!loading);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [shown, setShown] = useState(PAGE_SIZE);
  const { isHidden } = useSiteConfig();
  // Tab and sort live in the URL, so Back from a movie returns to the same list
  const [searchParams, setSearchParams] = useSearchParams();

  const personId = idFromSlug(slug);

  usePageMeta({
    title: person?.name,
    description: person?.biography?.slice(0, 200) || undefined,
    image: person?.profile_path
      ? `https://image.tmdb.org/t/p/h632${person.profile_path}`
      : undefined,
    type: "profile",
    jsonLd: person && {
      "@context": "https://schema.org",
      "@type": "Person",
      name: person.name,
      description: person.biography || undefined,
      image: person.profile_path
        ? `https://image.tmdb.org/t/p/h632${person.profile_path}`
        : undefined,
      birthDate: person.birthday || undefined,
      deathDate: person.deathday || undefined,
      birthPlace: person.place_of_birth || undefined,
      jobTitle: person.known_for_department || undefined,
    },
  });

  useEffect(() => {
    if (!personId) return;
    setLoading(true);
    setBioExpanded(false);
    window.scrollTo({ top: 0 });

    const controller = new AbortController();
    const fetchPerson = async () => {
      try {
        const data = await tmdbJson(
          `${API_BASE_URL}/person/${personId}?append_to_response=combined_credits&language=en-US`,
          { signal: controller.signal }
        );
        setPerson(data);
      } catch (error) {
        if (controller.signal.aborted) return;
        // Rendering <Navigate replace> below handles the redirect (see MoviePage)
        console.error("Error fetching person:", error);
      } finally {
        // An aborted request (unmount, StrictMode re-run) must not end loading: that would redirect to 404
        if (!controller.signal.aborted) setLoading(false);
      }
    };

    fetchPerson();
    return () => controller.abort();
  }, [personId]);

  if (loading) {
    return (
      <div className="fixed inset-0 bg-brand-bg flex items-center justify-center z-[9999]">
        <Spinner />
      </div>
    );
  }

  if (!person) return <Navigate to="/404-Error" replace />;

  const age = yearsBetween(person.birthday, person.deathday);

  const credits = splitCredits(person.combined_credits, isHidden);
  const tabs = TABS.filter((t) => credits[t.id].length > 0);
  // Directors open on what they directed, writers/producers on the shows they created, everyone else
  // on the first tab that has something
  const department = person.known_for_department;
  const ownWork = department === "Directing" ? "directing" : department !== "Acting" ? "created" : null;
  const firstTab = credits[ownWork]?.length ? ownWork : tabs[0]?.id;
  const tab = tabs.some((t) => t.id === searchParams.get("tab")) ? searchParams.get("tab") : firstTab;
  const sort = CREDIT_SORTS.some((s) => s.value === searchParams.get("sort")) ? searchParams.get("sort") : "popular";
  const list = tab ? sortCredits(credits[tab], sort) : [];
  const titleCount = new Set(Object.values(credits).flat().map((c) => `${c.media_type}-${c.id}`)).size;

  const setParam = (key, value) => {
    setShown(PAGE_SIZE);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.set(key, value);
        return next;
      },
      { replace: true, preventScrollReset: true }
    );
  };

  const facts = [
    { key: "Known for", value: person.known_for_department && personRole(person.known_for_department) },
    { key: "Born", value: formatDate(person.birthday) },
    { key: "Died", value: formatDate(person.deathday) },
    { key: age != null && !person.deathday ? "Age" : null, value: age != null ? `${age}` : null },
    { key: "From", value: person.place_of_birth },
    { key: "Credits", value: titleCount || null },
  ].filter((f) => f.key && f.value);

  const bio = person.biography?.trim();
  const bioIsLong = bio && bio.length > 600;

  return (
    <main className="watch-page is-movie fade-in">
      <Navbar />

      <div className="wp-shell">
        <div className="wp-topbar wp-rise" style={{ "--d": "0s" }}>
          <button className="wp-back" onClick={() => navigate(-1)}>
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
            </svg>
            Back
          </button>
          <div className="wp-crumbs">
            <span>People</span>
            <span>/</span>
            <span className="wp-crumbs-current">{person.name}</span>
          </div>
        </div>

        <section className="person-header wp-rise" style={{ "--d": "0.06s" }}>
          <div className="person-portrait">
            {person.profile_path ? (
              <img
                src={`https://image.tmdb.org/t/p/h632${person.profile_path}`}
                srcSet={profileSrcSet(person.profile_path)}
                sizes="(min-width: 1024px) 260px, (min-width: 640px) 200px, 45vw"
                alt={person.name}
              />
            ) : (
              <span className="person-portrait-fallback">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.2} stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
                </svg>
              </span>
            )}
          </div>

          <div className="wp-info">
            <h1 className="wp-title">{person.name}</h1>

            {facts.length > 0 && (
              <div className="wp-facts">
                {facts.map((fact) => (
                  <div className="wp-fact" key={fact.key}>
                    <p className="wp-fact-k">{fact.key}</p>
                    <p className="wp-fact-v">{fact.value}</p>
                  </div>
                ))}
              </div>
            )}

            {bio ? (
              <>
                <p className={`wp-overview whitespace-pre-line ${bioIsLong && !bioExpanded ? "line-clamp-6" : ""}`}>
                  {bio}
                </p>
                {bioIsLong && (
                  <button className="review-toggle" onClick={() => setBioExpanded((v) => !v)}>
                    {bioExpanded ? "Show less" : "Read full biography"}
                  </button>
                )}
              </>
            ) : (
              <p className="wp-overview">No biography available.</p>
            )}

            <div className="wp-actions">
              <ShareButton className="ui-icon-btn" />
            </div>
          </div>
        </section>

        <section className="mt-10 wp-rise" style={{ "--d": "0.14s" }}>
          {tabs.length === 0 ? (
            <>
              <h2 className="section-heading">Known for</h2>
              <p className="wp-overview">No credits with artwork available.</p>
            </>
          ) : (
            <>
              <div className="pp-bar">
                <div className="pp-tabs" role="tablist" aria-label="Credits">
                  {tabs.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={t.id === tab}
                      className={`pp-tab ${t.id === "tv" ? "is-tv" : ""} ${t.id === tab ? "is-active" : ""}`}
                      onClick={() => setParam("tab", t.id)}
                    >
                      {t.label}
                      <span className="pp-count">{credits[t.id].length}</span>
                    </button>
                  ))}
                </div>
                <label className="pp-sort">
                  Sort by
                  <select value={sort} onChange={(e) => setParam("sort", e.target.value)}>
                    {CREDIT_SORTS.map((s) => (
                      <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="pp-grid">
                {list.slice(0, shown).map((credit) => (
                  <MediaCard
                    key={`${credit.media_type}-${credit.id}`}
                    type={credit.media_type}
                    item={credit}
                    note={credit.roles.join(" / ") || null}
                  />
                ))}
              </div>

              {list.length > shown && (
                <button type="button" className="wp-ghost-btn pp-more" onClick={() => setShown((n) => n + PAGE_SIZE)}>
                  Show more ({list.length - shown} left)
                </button>
              )}
            </>
          )}
        </section>

        <Footer />
      </div>

      <BackToTop />
    </main>
  );
};

export default PersonPage;
