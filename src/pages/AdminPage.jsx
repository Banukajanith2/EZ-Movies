import { Navigate, useLocation, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { usePageReady } from "../hooks/usePageReady";
import { usePageMeta } from "../hooks/usePageMeta";
import { isAdmin } from "../constants/admin";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { useLiveCollection } from "../components/admin/adminUtils";
import OverviewTab from "../components/admin/OverviewTab";
import AnnouncementsTab from "../components/admin/AnnouncementsTab";
import ReportsTab from "../components/admin/ReportsTab";
import ServersTab from "../components/admin/ServersTab";
import BannerTab from "../components/admin/BannerTab";
import HiddenTab from "../components/admin/HiddenTab";
import SettingsTab from "../components/admin/SettingsTab";

/**
 * /admin — the admin panel (F17, F18). Sidebar sections, the active one in ?tab= (survives Back
 * and reloads). Logged out -> /login (and back); signed in but not an admin -> 404.
 * The page is only a convenience: firestore.rules (isAdmin) is what stops anyone else.
 */
const SECTIONS = [
  { id: "overview", label: "Overview", icon: "📊", title: "Overview", sub: "How the site is doing at a glance." },
  { id: "announcements", label: "Announcements", icon: "📣", title: "Announcements", sub: "Messages in every signed-in user's 🔔 Updates tab." },
  { id: "reports", label: "Reports", icon: "🚩", title: "Problem reports", sub: "Problems users reported from the watch pages." },
  { id: "servers", label: "Servers", icon: "🖥️", title: "Streaming servers", sub: "The sources users can pick on watch pages. No redeploy needed." },
  { id: "banner", label: "Banner", icon: "📢", title: "Site banner", sub: "A message under the navbar for every visitor, logged out too." },
  { id: "hidden", label: "Hidden titles", icon: "🚫", title: "Hidden titles", sub: "Titles removed from the whole site." },
  { id: "settings", label: "Other settings", icon: "⚙️", title: "Other settings", sub: "Seasonal themes and other site-wide switches." },
];

const AdminPage = () => {
  usePageMeta({ title: "Admin panel" });
  usePageReady(true);
  const { currentUser } = useAuth();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const admin = isAdmin(currentUser);

  // One listener each, shared by the sidebar counts, Overview and the section itself
  const announcements = useLiveCollection("announcements", admin, 100);
  const reports = useLiveCollection("reports", admin, 300);

  if (!currentUser) return <Navigate to="/login" replace state={{ from: location }} />;
  if (!admin) return <Navigate to="/404-Error" replace />;

  const section = SECTIONS.find((s) => s.id === params.get("tab")) || SECTIONS[0];
  const go = (id) => setParams(id === "overview" ? {} : { tab: id });
  const openReports = (reports || []).filter((r) => r.status === "open").length;
  const badge = { reports: openReports || null };

  return (
    <div className="bg-brand-bg text-brand-text min-h-screen">
      <Navbar />
      <div className="adm-shell page-body">
        <aside className="adm-side" aria-label="Admin sections">
          <div className="adm-side-brand">
            <span className="adm-side-logo" aria-hidden="true">🛡️</span>
            <span>
              <b>Admin panel</b>
              <span>EZ Movies</span>
            </span>
          </div>
          <nav className="adm-nav">
            {SECTIONS.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`adm-nav-item ${section.id === s.id ? "is-active" : ""}`}
                aria-current={section.id === s.id ? "page" : undefined}
                onClick={() => go(s.id)}
              >
                <span className="adm-nav-icon" aria-hidden="true">{s.icon}</span>
                <span className="adm-nav-label">{s.label}</span>
                {badge[s.id] && <span className="adm-nav-badge">{badge[s.id]}</span>}
              </button>
            ))}
          </nav>
          <p className="adm-side-foot">Signed in as<br /><b>{currentUser.email}</b></p>
        </aside>

        <main className="adm-main" key={section.id}>
          <header className="adm-page-head">
            <h1 className="adm-page-title">{section.title}</h1>
            <p className="adm-page-sub">{section.sub}</p>
          </header>
          {section.id === "overview" && <OverviewTab announcements={announcements} reports={reports} onGo={go} />}
          {section.id === "announcements" && <AnnouncementsTab uid={currentUser.uid} sent={announcements} />}
          {section.id === "reports" && <ReportsTab reports={reports} />}
          {section.id === "servers" && <ServersTab />}
          {section.id === "banner" && <BannerTab />}
          {section.id === "hidden" && <HiddenTab />}
          {section.id === "settings" && <SettingsTab />}
        </main>
      </div>
      <div className="adm-footer page-body"><Footer minimal /></div>
    </div>
  );
};

export default AdminPage;
