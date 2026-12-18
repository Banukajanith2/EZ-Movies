import { useState } from "react";
import { useToast } from "../../context/ToastContext";
import { useSiteConfig } from "../../context/SiteConfigContext";
import { saveSiteConfig } from "../../firebase/useFirestore";
import { SEASONAL_MODES, SEASONAL_THEMES, seasonalActive, seasonalMode } from "../../constants/seasonal";

/**
 * Admin panel › Other settings: seasonal themes (config/site.seasonal). Each click saves at once;
 * visitors get the change on their next page load (or when the tab comes back after 10 min).
 */
const SettingsTab = () => {
  const { seasonal, reload } = useSiteConfig();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(null); // theme id being saved

  const setMode = async (theme, mode) => {
    if (seasonalMode(seasonal, theme.id) === mode) return;
    setSaving(theme.id);
    try {
      await saveSiteConfig({ seasonal: { ...(seasonal || {}), [theme.id]: mode } });
      await reload();
      showToast(`${theme.label}: ${mode === "auto" ? `only in ${theme.season}` : mode === "on" ? "on for everyone" : "off for everyone"}`);
    } catch (error) {
      console.error("Couldn't save the setting:", error);
      showToast("Couldn't save the setting. Please try again.", "error");
    } finally {
      setSaving(null);
    }
  };

  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <h2 className="adm-card-title">Seasonal themes</h2>
      </div>
      <p className="adm-hint">
        <b>Auto</b> shows a theme only in its season. <b>On</b> and <b>Off</b> override that for every visitor.
        People who turned on &quot;reduce motion&quot; on their device never see animated effects.
      </p>
      <ul className="adm-settings">
        {SEASONAL_THEMES.map((theme) => {
          const mode = seasonalMode(seasonal, theme.id);
          const live = seasonalActive(seasonal, theme.id);
          return (
            <li key={theme.id} className="adm-setting">
              <span className="adm-setting-icon" aria-hidden="true">{theme.icon}</span>
              <span className="adm-setting-text">
                <b>
                  {theme.label}
                  <span className={`adm-badge ${live ? "is-live" : ""}`}>{live ? "Showing now" : "Not showing"}</span>
                </b>
                <span className="adm-hint">Auto: every {theme.season}. Not shown on the admin panel.</span>
              </span>
              <div className="adm-seg" role="radiogroup" aria-label={theme.label}>
                {SEASONAL_MODES.map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={mode === id}
                    className={`adm-seg-btn ${mode === id ? "is-on" : ""}`}
                    disabled={saving === theme.id}
                    onClick={() => setMode(theme, id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

export default SettingsTab;
