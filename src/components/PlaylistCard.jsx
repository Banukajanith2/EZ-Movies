const PlaylistCard = ({
  playlist: {
    name,
    items = [],
    shareId,
  },
  className = "",
  onClick,
}) => {
  const firstItem = items.length > 0 ? items[0] : null;
  const posterPath = firstItem?.poster_path;
  const itemCount = items.length;

  // There is no playlist route: the Account page opens playlists inline via onClick (B23)
  const handleClick = (e) => onClick?.(e);

  return (
    <div className={`movie-card-new cursor-pointer ${className}`} onClick={handleClick}>

      {/* ── Poster image wrap ── */}
      <div className="mcn-img-wrap relative">
        <img
          src={posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : `${import.meta.env.BASE_URL}no-movie.png`}
          alt={name}
          loading="lazy"
        />

        {/* Updated: Uses theme-aware brand colors */}
        <span className="mcn-type-badge bg-brand-primary/90 text-white border-none">
          {shareId ? "Shared" : "Playlist"}
        </span>
      </div>

      {/* ── Info below poster ── */}
      <div className="mcn-info">
        {/* Updated: Uses theme-aware brand-text */}
        <p className="mcn-title truncate text-brand-text font-medium">{name}</p>
        
        {/* Updated: Uses theme-aware muted text */}
        <div className="mcn-meta text-muted text-xs mt-1">
          <span>
            {itemCount} {itemCount === 1 ? "item" : "items"}
          </span>
        </div>
      </div>

    </div>
  );
};

export default PlaylistCard;