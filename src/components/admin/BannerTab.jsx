import { useState } from "react";
import { useToast } from "../../context/ToastContext";
import { useSiteConfig } from "../../context/SiteConfigContext";
import { saveSiteConfig } from "../../firebase/useFirestore";
import { linkProblem, normaliseLink } from "./adminUtils";

/**
 * Admin panel › Banner (F18): a pill under the navbar for EVERY visitor (logged out too).
 * Saving gives the banner a new id, so people who dismissed the old one see the new one.
 */
const LEVELS = [
  ["info", "📢 Info"],
  ["warning", "⚠️ Warning"],
  ["danger", "🚨 Urgent"],
];
const TEXT_MAX = 200;
const ICON = { info: "📢", warning: "⚠️", danger: "🚨" };

const newId = () => Math.random().toString(36).slice(2, 10);

const BannerTab = () => {
  const { banner, reload } = useSiteConfig();
  const { showToast } = useToast();
  const [text, setText] = useState(banner?.text || "");
  const [level, setLevel] = useState(banner?.level || "info");
  const [link, setLink] = useState(banner?.link || "");
  const [linkLabel, setLinkLabel] = useState(banner?.linkLabel || "");
  const [saving, setSaving] = useState(false);

  const live = !!(banner?.enabled && banner.text);
  const cleanLink = normaliseLink(link);
  const problem = linkProblem(cleanLink);

  const save = async (enabled) => {
    setSaving(true);
    try {
      await saveSiteConfig({
        banner: enabled
          ? { id: newId(), enabled: true, text: text.trim().slice(0, TEXT_MAX), level, link: cleanLink || null, linkLabel: linkLabel.trim().slice(0, 30) || null }
          : { ...(banner || {}), enabled: false },
      });
      await reload();
      showToast(enabled ? "Banner is live for everyone" : "Banner turned off");
    } catch (error) {
      console.error("Couldn't save the banner:", error);
      showToast("Couldn't save the banner. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="adm-grid">
      <section className="adm-card">
        <div className="adm-card-head">
          <h2 className="adm-card-title">Site banner</h2>
          <span className={`adm-badge ${live ? "is-live" : ""}`}>{live ? "Live" : "Off"}</span>
        </div>

        <label className="adm-field">
          <span className="adm-label">Text <i>{text.length}/{TEXT_MAX}</i></span>
          <textarea className="adm-input adm-textarea" rows={3} maxLength={TEXT_MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Some servers are slow today. Try another source if a video won't load." />
        </label>

        <div className="adm-field">
          <span className="adm-label">Style</span>
          <div className="adm-seg" role="radiogroup" aria-label="Style">
            {LEVELS.map(([id, label]) => (
              <button key={id} type="button" role="radio" aria-checked={level === id} className={`adm-seg-btn ${level === id ? "is-on" : ""} ${id !== "info" ? `is-${id}` : ""}`} onClick={() => setLevel(id)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="adm-row adm-row-even">
          <label className="adm-field">
            <span className="adm-label">Link <i>optional</i></span>
            <input className="adm-input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="/tv-shows or https://…" />
            {problem && <span className="adm-error">{problem}</span>}
          </label>
          <label className="adm-field">
            <span className="adm-label">Button text <i>optional</i></span>
            <input className="adm-input" value={linkLabel} maxLength={30} onChange={(e) => setLinkLabel(e.target.value)} placeholder="Learn more" />
          </label>
        </div>

        <div className="adm-actions">
          <button type="button" className="adm-send" disabled={saving || !text.trim() || !!problem} onClick={() => save(true)}>
            {saving ? "Saving…" : live ? "Update banner" : "Show banner"}
          </button>
          {live && (
            <button type="button" className="adm-chip-btn" disabled={saving} onClick={() => save(false)}>Turn off</button>
          )}
        </div>
      </section>

      <section className="adm-card">
        <h2 className="adm-card-title">Preview</h2>
        <p className="adm-hint">Shown under the navbar on every page until the visitor dismisses it. Updating it shows it again to everyone.</p>
        <div className="adm-banner-stage">
          <div className={`site-banner is-${level} adm-banner-preview`}>
            <span className="site-banner-icon" aria-hidden="true">{ICON[level]}</span>
            <span className="site-banner-text">{text.trim() || "Your banner text"}</span>
            {cleanLink && !problem && <span className="site-banner-link">{linkLabel.trim() || "Learn more"} →</span>}
            <span className="site-banner-close" aria-hidden="true">
              <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" /></svg>
            </span>
          </div>
        </div>
      </section>
    </div>
  );
};

export default BannerTab;
