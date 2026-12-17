import MediaCard from "./MediaCard";

/** TV show poster card. Thin wrapper over MediaCard (D5). `resume` = { season, episode }. */
const TvCard = ({ tvShow, className, resume = null }) => (
  <MediaCard type="tv" item={tvShow} className={className} resume={resume} />
);

export default TvCard;
