import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { profileSrcSet } from "../utils/tmdbImage";
import { titlePath } from "../utils/slug";
import ShareButton from "./ShareButton";

const Portrait = ({ person, className, sizes }) => (
  <div className={className}>
    {person.profile_path ? (
      <img
        src={`https://image.tmdb.org/t/p/h632${person.profile_path}`}
        srcSet={profileSrcSet(person.profile_path)}
        sizes={sizes}
        alt={person.name}
        loading="lazy"
      />
    ) : (
      <span className="pd-fallback">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.2} stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.501 20.118a7.5 7.5 0 0 1 14.998 0A17.933 17.933 0 0 1 12 21.75c-2.676 0-5.216-.584-7.499-1.632Z" />
        </svg>
      </span>
    )}
  </div>
);

/**
 * The card at the top of a person page (F35). Same frame and parts as the title details card
 * (`td-` CSS), plus a faded scene from their best-known title (`pd-` CSS).
 *
 * Props: person (TMDB), role ("Actor"), knownFor (credits, best known first), facts [{ key, value }]
 */
const PersonDetails = ({ person, role, knownFor = [], facts = [] }) => {
  const bio = person.biography?.trim();
  const [open, setOpen] = useState(false);
  // "More" only when the clamp really cuts text (as in TitleDetails)
  const bioRef = useRef(null);
  const [cut, setCut] = useState(false);
  useEffect(() => {
    const el = bioRef.current;
    if (!el || open) return;
    const check = () => setCut(el.scrollHeight > el.clientHeight + 1);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [bio, open]);

  const scene = knownFor.find((c) => c.backdrop_path)?.backdrop_path;
  const shownFacts = facts.filter((f) => f.value);

  return (
    <section className="td pd wp-rise" style={{ "--d": "0.06s" }}>
      {scene && (
        <div className="pd-scene" aria-hidden="true">
          <img src={`https://image.tmdb.org/t/p/w780${scene}`} alt="" />
        </div>
      )}

      <Portrait person={person} className="td-poster" sizes="(min-width: 1024px) 240px, 170px" />

      <div className="td-info">
        <div className="td-top">
          <Portrait person={person} className="pd-mini" sizes="84px" />
          <div className="td-head">
            <p className="td-kicker"><span className="td-type">{role}</span></p>
            <h1 className="td-title">{person.name}</h1>
            {knownFor.length > 0 && (
              <p className="pd-known">
                Known for{" "}
                {knownFor.map((c, i) => (
                  <span key={`${c.media_type}-${c.id}`}>
                    {i > 0 && ", "}
                    <Link to={titlePath(c.media_type, c.title || c.name, c.id)}>{c.title || c.name}</Link>
                  </span>
                ))}
              </p>
            )}
          </div>
          <ShareButton className="ui-icon-btn" />
        </div>

        <div className="td-overview-wrap">
          <p ref={bioRef} className={`td-overview ${open ? "whitespace-pre-line" : "line-clamp-5"}`}>
            {bio || "No biography available."}
          </p>
          {(open || cut) && (
            <button type="button" className="td-more" onClick={() => setOpen((v) => !v)}>
              {open ? "Less" : "More"}
            </button>
          )}
        </div>

        {shownFacts.length > 0 && (
          <dl className="td-facts">
            {shownFacts.map((fact) => (
              <div className="td-fact" key={fact.key}>
                <dt>{fact.key}</dt>
                <dd title={String(fact.value)}>{fact.value}</dd>
              </div>
            ))}
          </dl>
        )}
      </div>
    </section>
  );
};

export default PersonDetails;
