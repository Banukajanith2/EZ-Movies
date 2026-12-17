/**
 * Placeholder profile picture for accounts without a photo (email/password sign-ups).
 * A head-and-shoulders silhouette; colours come from the theme tokens (see
 * `.default-avatar` in index.css), so it matches both light and dark mode.
 * Fills its container: size it with the parent (e.g. a rounded-full w-32 h-32 box).
 */
const DefaultAvatar = ({ className = "" }) => (
  <svg
    viewBox="0 0 100 100"
    className={`default-avatar ${className}`}
    role="img"
    aria-label="Default profile picture"
    data-default-avatar=""
    preserveAspectRatio="xMidYMid slice"
  >
    <rect className="default-avatar-bg" width="100" height="100" />
    <g className="default-avatar-figure">
      <ellipse cx="50" cy="39" rx="16" ry="19" />
      <path d="M18 100 V86 C18 71 30 61 45 61 H55 C70 61 82 71 82 86 V100 Z" />
    </g>
  </svg>
);

export default DefaultAvatar;
