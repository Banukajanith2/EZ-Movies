import { useState } from "react";
import { useTitleLogo } from "../hooks/useTitleLogo";

/**
 * Renders a title's logo treatment over artwork, falling back to plain text.
 *
 * Only use this where there's a dark backdrop behind it — logo art is nearly
 * always white with transparency, so it would vanish against the light theme's
 * page background. Text stays the right choice in the metadata blocks.
 *
 * The text renders immediately and is swapped for the image once it decodes, so
 * the title is never missing while the request is in flight.
 */
const TitleLogo = ({ id, mediaType, title, textClassName = "", logoClassName = "" }) => {
  const logo = useTitleLogo(id, mediaType);
  // Remember WHICH url finished loading, so a new logo (component reused for another
  // title) starts hidden again instead of inheriting "loaded" (B20)
  const [loadedUrl, setLoadedUrl] = useState(null);
  const loaded = !!logo && loadedUrl === logo.url;

  if (!logo) return <span className={textClassName}>{title}</span>;

  return (
    <>
      {!loaded && <span className={textClassName}>{title}</span>}
      <img
        src={logo.url}
        alt={title}
        className={`title-logo ${logoClassName} ${loaded ? "is-loaded" : "is-pending"}`}
        onLoad={() => setLoadedUrl(logo.url)}
        onError={() => setLoadedUrl(null)}
        loading="lazy"
        draggable="false"
      />
    </>
  );
};

export default TitleLogo;
