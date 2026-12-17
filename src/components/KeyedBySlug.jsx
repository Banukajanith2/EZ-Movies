import { Fragment } from "react";
import { useParams } from "react-router-dom";

/**
 * React Router reuses a page component when only the :slug changes (e.g. clicking
 * "More Like This"), so the old title and its state would linger until the new
 * fetch lands. Keying by slug remounts the page with fresh state instead.
 */
const KeyedBySlug = ({ children }) => {
  const { slug } = useParams();
  return <Fragment key={slug}>{children}</Fragment>;
};

export default KeyedBySlug;
