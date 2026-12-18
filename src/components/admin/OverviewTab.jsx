import { useEffect, useState } from "react";
import { useSiteConfig } from "../../context/SiteConfigContext";
import { getAdminCounts } from "../../firebase/useFirestore";
import { problemLabel } from "../../constants/reports";
import { fmtAgo } from "./adminUtils";

/**
 * Admin panel › Overview (F18). User numbers are COUNTS of members/{uid} docs only (owner: keep
 * users' data private); accounts are counted from their first visit after F18 went live.
 */
const Stat = ({ icon, label, value, sub, tone = "", onClick }) => {
  const Tag = onClick ? "button" : "div";
  return (
  <Tag {...(onClick && { type: "button", onClick })} className={`adm-stat ${tone} ${onClick ? "is-link" : ""}`}>
    <span className="adm-stat-icon" aria-hidden="true">{icon}</span>
    <span className="adm-stat-label">{label}</span>
    <span className="adm-stat-value">{value ?? "…"}</span>
    {sub && <span className="adm-stat-sub">{sub}</span>}
  </Tag>
  );
};

const OverviewTab = ({ announcements, reports, onGo }) => {
  const { servers, serverTemplates, banner, hidden } = useSiteConfig();
  const [counts, setCounts] = useState(null);
  const [countError, setCountError] = useState(false);

  useEffect(() => {
    let alive = true;
    getAdminCounts()
      .then((c) => alive && setCounts(c))
      .catch((error) => {
        console.error("Couldn't load admin counts:", error);
        if (alive) setCountError(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const now = Date.now();
  const liveAnns = (announcements || []).filter((a) => !a.expiresAt || a.expiresAt.getTime() > now);
  const openReports = (reports || []).filter((r) => r.status === "open");
  const totalServers = serverTemplates.length || servers.length;
  const bannerLive = !!(banner?.enabled && banner.text);

  return (
    <>
      <div className="adm-stats">
        <Stat icon="👥" label="Users" value={countError ? "—" : counts?.members} sub={counts ? `+${counts.newMembers} in the last 30 days` : countError ? "Couldn't load" : null} tone="is-indigo" />
        <Stat icon="🚩" label="Open reports" value={reports ? openReports.length : null} sub={reports ? `${reports.length} total` : null} tone={openReports.length ? "is-rose" : ""} onClick={() => onGo("reports")} />
        <Stat icon="📣" label="Live announcements" value={announcements ? liveAnns.length : null} sub={announcements ? `${announcements.length} sent` : null} onClick={() => onGo("announcements")} />
        <Stat icon="🖥️" label="Servers on" value={`${servers.length}/${totalServers}`} sub="Shown on watch pages" tone="is-emerald" onClick={() => onGo("servers")} />
        <Stat icon="📢" label="Site banner" value={bannerLive ? "Live" : "Off"} sub={bannerLive ? banner.text : "Nothing shown"} tone={bannerLive ? "is-amber" : ""} onClick={() => onGo("banner")} />
        <Stat icon="🚫" label="Hidden titles" value={hidden.length} sub="Hidden site-wide" onClick={() => onGo("hidden")} />
      </div>

      <div className="adm-grid">
        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-card-title">Latest open reports</h2>
            <button type="button" className="adm-link-btn" onClick={() => onGo("reports")}>View all →</button>
          </div>
          {reports === null ? (
            <p className="adm-empty">Loading…</p>
          ) : openReports.length === 0 ? (
            <p className="adm-empty">No open reports. 🎉</p>
          ) : (
            <ul className="adm-mini-list">
              {openReports.slice(0, 5).map((r) => (
                <li key={r.id}>
                  <span className="adm-mini-main">
                    <b>{r.title}</b>
                    <span>{problemLabel(r.problem)} · {r.server}{r.type === "tv" ? ` · S${r.season}E${r.episode}` : ""}</span>
                  </span>
                  <span className="adm-mini-time">{fmtAgo(r.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="adm-card">
          <div className="adm-card-head">
            <h2 className="adm-card-title">Latest announcements</h2>
            <button type="button" className="adm-link-btn" onClick={() => onGo("announcements")}>New →</button>
          </div>
          {announcements === null ? (
            <p className="adm-empty">Loading…</p>
          ) : announcements.length === 0 ? (
            <p className="adm-empty">Nothing sent yet.</p>
          ) : (
            <ul className="adm-mini-list">
              {announcements.slice(0, 5).map((a) => {
                const expired = a.expiresAt && a.expiresAt.getTime() <= now;
                return (
                  <li key={a.id}>
                    <span className="adm-mini-main">
                      <b>{a.title}</b>
                      <span>{a.level === "important" ? "Important" : "Info"} · {expired ? "Expired" : "Live"}</span>
                    </span>
                    <span className="adm-mini-time">{fmtAgo(a.createdAt)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </>
  );
};

export default OverviewTab;
