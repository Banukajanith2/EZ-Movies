import MediaCard from "./MediaCard";

/** Movie poster card. Thin wrapper over MediaCard (D5). */
const MovieCard = ({ movie, ...rest }) => <MediaCard type="movie" item={movie} {...rest} />;

export default MovieCard;
