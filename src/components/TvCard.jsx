import MediaCard from "./MediaCard";

/** TV show poster card. Thin wrapper over MediaCard (D5). `resume` = { season, episode }. */
const TvCard = ({ tvShow, ...rest }) => (
  <MediaCard type="tv" item={tvShow} {...rest} />
);

export default TvCard;
