import { Link } from "react-router-dom";
import { useSiteConfig } from "../context/SiteConfigContext";
import DefaultAvatar from "./DefaultAvatar";
import { knownForTitles, personRole } from "../utils/people";
import { profileSrcSet } from "../utils/tmdbImage";
import { personPath } from "../utils/slug";

/** Photo card for a person on the Search page (F26). Uses the poster card's look (mcn-). */
const PersonCard = ({ person }) => {
  const { isHidden } = useSiteConfig();
  const knownFor = knownForTitles(person, isHidden);

  return (
    <Link to={personPath(person.name, person.id)} className="movie-card-new relative block">
      <div className="mcn-img-wrap relative">
        {person.profile_path ? (
          <img
            src={`https://image.tmdb.org/t/p/h632${person.profile_path}`}
            srcSet={profileSrcSet(person.profile_path)}
            sizes="(min-width: 1024px) 210px, (min-width: 480px) 30vw, 45vw"
            alt={person.name}
            loading="lazy"
          />
        ) : (
          <DefaultAvatar className="person-card-fallback" />
        )}
      </div>
      <div className="mcn-info">
        <p className="mcn-title">{person.name}</p>
        <div className="mcn-meta">
          <span>{personRole(person.known_for_department)}</span>
        </div>
        {knownFor && <p className="mcn-note" title={knownFor}>{knownFor}</p>}
      </div>
    </Link>
  );
};

export default PersonCard;
