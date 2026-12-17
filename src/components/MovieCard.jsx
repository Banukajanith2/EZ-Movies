import MediaCard from "./MediaCard";

/** Movie poster card. Thin wrapper over MediaCard (D5). */
const MovieCard = ({ movie, className }) => <MediaCard type="movie" item={movie} className={className} />;

export default MovieCard;
