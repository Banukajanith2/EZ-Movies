import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSiteConfig } from "../context/SiteConfigContext";

/**
 * Site-wide banner (F18), set in the admin panel (Banner tab). Shown to everyone, logged out too,
 * as a pill under the navbar. Dismissing hides that banner in this browser (by its id); saving a
 * banner in the panel gives it a new id, so it shows again.
 */
const DISMISS_KEY = "ezm.bannerDismissed";
const ICON = { info: "📢", warning: "⚠️", danger: "🚨" };

const dismissedId = () => {
  try {
    return localStorage.getItem(DISMISS_KEY);
  } catch {
    return null;
  }
};

const SiteBanner = () => {
  const { banner } = useSiteConfig();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useState(dismissedId);

  if (!banner?.enabled || !banner.text || dismissed === banner.id) return null;
  const level = ICON[banner.level] ? banner.level : "info";

  const dismiss = () => {
    setDismissed(banner.id);
    try {
      localStorage.setItem(DISMISS_KEY, banner.id);
    } catch {
      /* dismissed for this page view only */
    }
  };

  const open = () => {
    if (!banner.link) return;
    if (/^https?:\/\//i.test(banner.link)) window.open(banner.link, "_blank", "noopener,noreferrer");
    else navigate(banner.link.startsWith("/") ? banner.link : `/${banner.link}`);
  };

  return (
    <div className={`site-banner is-${level}`} role="status">
      <span className="site-banner-icon" aria-hidden="true">{ICON[level]}</span>
      <span className="site-banner-text">{banner.text}</span>
      {banner.link && (
        <button type="button" className="site-banner-link" onClick={open}>
          {banner.linkLabel || "Learn more"} →
        </button>
      )}
      <button type="button" className="site-banner-close" onClick={dismiss} aria-label="Dismiss" title="Dismiss">
        <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
        </svg>
      </button>
    </div>
  );
};

export default SiteBanner;
