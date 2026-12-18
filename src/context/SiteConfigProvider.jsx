import { useCallback, useEffect, useMemo, useState } from "react";
import { SiteConfigContext } from "./SiteConfigContext";
import { fetchSiteConfig } from "../utils/siteConfig";
import { activeServers } from "../constants/servers";

/**
 * Loads config/site (F18: servers, banner, hidden titles) once per page load, again when the tab
 * comes back after REFRESH_MS, and on reload() (the admin panel calls it after saving).
 * The last copy is kept in localStorage, so hidden titles and the banner apply at once next visit.
 */
const CACHE_KEY = "ezm.siteConfig";
const REFRESH_MS = 10 * 60 * 1000;

const readCache = () => {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY)) || {};
  } catch {
    return {};
  }
};

export const SiteConfigProvider = ({ children }) => {
  const [config, setConfig] = useState(readCache);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false); // last fetch failed (offline, or rules not published)

  const reload = useCallback(async () => {
    try {
      const fresh = await fetchSiteConfig();
      setConfig(fresh);
      setLoadError(false);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(fresh));
      } catch {
        /* storage full or blocked */
      }
    } catch (error) {
      console.error("Couldn't load the site config:", error);
      setLoadError(true);
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    reload();
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < REFRESH_MS) return;
      last = Date.now();
      reload();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [reload]);

  const value = useMemo(() => {
    const hidden = Array.isArray(config.hidden) ? config.hidden : [];
    const hiddenKeys = new Set(hidden.map((h) => `${h.type}-${Number(h.id)}`));
    const serverTemplates = Array.isArray(config.servers) ? config.servers : [];
    return {
      ready,
      loadError,
      servers: activeServers(serverTemplates),
      serverTemplates,
      banner: config.banner || null,
      seasonal: config.seasonal || null, // { snow: "auto" | "on" | "off" } (constants/seasonal.js)
      hidden,
      isHidden: (type, id) => hiddenKeys.has(`${type}-${Number(id)}`),
      reload,
    };
  }, [config, ready, loadError, reload]);

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
};
