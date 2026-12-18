import { createContext, useContext } from "react";

export const SiteConfigContext = createContext(null);

/**
 * Admin-controlled site settings (F18), read by everyone, logged out included:
 * -> { ready, servers (enabled, built), serverTemplates (all, as stored), banner, seasonal, hidden, isHidden(type, id), reload() }
 */
export const useSiteConfig = () => useContext(SiteConfigContext);
