import { useNavigate } from "react-router-dom";
import { useSiteConfig } from "../context/SiteConfigContext";
import DefaultAvatar from "./DefaultAvatar";
import { knownForTitles, personRole } from "../utils/people";
import { personPath } from "../utils/slug";

/** An actor, director… in the navbar search box (F26). Opens their page. Same layout as SearchResultRow. */
const PersonResultRow = ({ person, onOpen }) => {
  const navigate = useNavigate();
  const { isHidden } = useSiteConfig();
  const knownFor = knownForTitles(person, isHidden);

  const open = () => {
    onOpen?.();
    navigate(personPath(person.name, person.id));
  };

  return (
    <div
      className="sr-row sr-person"
      role="link"
      tabIndex={0}
      onClick={open}
      onKeyDown={(e) => e.key === "Enter" && open()}
    >
      {person.profile_path ? (
        <img className="sr-photo" src={`https://image.tmdb.org/t/p/w185${person.profile_path}`} alt={person.name} loading="lazy" />
      ) : (
        <DefaultAvatar className="sr-photo" />
      )}
      <div className="sr-body justify-center">
        <div className="sr-meta">
          <span className="sr-type is-person">{personRole(person.known_for_department)}</span>
        </div>
        <p className="sr-title">{person.name}</p>
        {knownFor && <p className="sr-overview">Known for {knownFor}</p>}
      </div>
    </div>
  );
};

export default PersonResultRow;
