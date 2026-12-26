/** Placeholder with the shape of a grid card (MediaCard "frame"). */
const MovieCardSkeleton = () => <div className="mc-skel animate-pulse" />;

/** `count` skeleton cards for a grid while data loads. */
export const MovieCardSkeletonGrid = ({ count = 20 }) => (
  <>
    {Array.from({ length: count }).map((_, i) => (
      <MovieCardSkeleton key={i} />
    ))}
  </>
);

export default MovieCardSkeleton;
