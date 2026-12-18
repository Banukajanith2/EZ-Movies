import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { isAdmin } from "../constants/admin";
import { problemLabel } from "../constants/reports";
import { fmtAgo, useLiveCollection } from "./admin/adminUtils";

const MAX_SHOWN = 20;

/** Line shield icon, drawn like BellIcon. */
const ShieldIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3 4.5 6v5.25c0 4.6 3.1 8.6 7.5 9.75 4.4-1.15 7.5-5.15 7.5-9.75V6L12 3Z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4.5M12 15.75h.01" />
  </svg>
);

/**
 * Navbar admin icon (owner): only for admins, between 🔔 and the account menu. The badge counts open
 * problem reports (live), and the panel lists them briefly (note cut to 2 lines). A click opens
 * Admin › Reports. Open state is owned by the Navbar, like the bell's.
 */
const AdminBell = ({ open, onOpenChange }) => {
  const { currentUser } = useAuth();
  const admin = isAdmin(currentUser);
  const reports = useLiveCollection("reports", admin, 300);
  const navigate = useNavigate();

  if (!admin) return null;
  const openReports = (reports || []).filter((r) => r.status === "open");
  const count = openReports.length;

  const go = () => {
    onOpenChange(false);
    navigate("/admin?tab=reports");
  };

  return (
    <div className="nb">
      <button
        type="button"
        className={`nb-bell ${open ? "is-open" : ""}`}
        onClick={() => onOpenChange(!open)}
        aria-label={count ? `Admin, ${count} open report${count === 1 ? "" : "s"}` : "Admin"}
        aria-expanded={open}
        title="Admin"
      >
        <ShieldIcon />
        {count > 0 && <span className="nb-badge">{count > 9 ? "9+" : count}</span>}
      </button>

      {open && (
        <div className="nb-panel" role="dialog" aria-label="Admin">
          <div className="nb-head">
            <p className="nb-heading">Problem reports</p>
            <button type="button" className="nb-markall" onClick={() => { onOpenChange(false); navigate("/admin"); }}>
              Admin panel
            </button>
          </div>

          <div className="nb-list">
            {reports === null ? (
              <p className="nb-empty">Loading reports…</p>
            ) : count === 0 ? (
              <p className="nb-empty">No open reports. Nice!</p>
            ) : (
              openReports.slice(0, MAX_SHOWN).map((r) => (
                <button key={r.id} type="button" className="nb-item ab-item is-unread" onClick={go}>
                  <span className="ab-icon" aria-hidden="true">🚩</span>
                  <span className="nb-text">
                    <span className={`ab-problem ${r.problem === "not-playing" ? "is-important" : ""}`}>{problemLabel(r.problem)}</span>
                    <span className="nb-title">{r.title}</span>
                    <span className="nb-line">
                      {r.type === "tv" ? `TV · S${r.season} E${r.episode}` : "Movie"} · {r.server}
                    </span>
                    {r.note && <span className="ab-note">“{r.note}”</span>}
                    <span className="nb-date">{fmtAgo(r.createdAt)}</span>
                  </span>
                </button>
              ))
            )}
          </div>

          {count > 0 && (
            <button type="button" className="ab-all" onClick={go}>
              {count > MAX_SHOWN ? `See all ${count} open reports` : "Open Reports in the admin panel"}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default AdminBell;
