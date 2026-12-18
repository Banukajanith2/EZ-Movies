import { useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "../../context/ToastContext";
import { setReportStatus, deleteReport } from "../../firebase/useFirestore";
import { problemLabel } from "../../constants/reports";
import { titlePath } from "../../utils/slug";
import { fmtAgo, fmtDate } from "./adminUtils";

/** Admin panel › Reports (F18): problems users reported from the watch pages. */
const FILTERS = [
  ["open", "Open"],
  ["resolved", "Resolved"],
  ["all", "All"],
];

const ReportsTab = ({ reports }) => {
  const { showToast } = useToast();
  const [filter, setFilter] = useState("open");
  const [confirmId, setConfirmId] = useState(null);

  const list = (reports || []).filter((r) => filter === "all" || r.status === filter);
  const count = (s) => (reports || []).filter((r) => s === "all" || r.status === s).length;

  // Which server gets the most open "won't play" reports: a hint for the Servers tab
  const serverCounts = {};
  (reports || []).forEach((r) => {
    if (r.status === "open" && r.problem === "not-playing") serverCounts[r.server] = (serverCounts[r.server] || 0) + 1;
  });
  const worst = Object.entries(serverCounts).sort((a, b) => b[1] - a[1]).slice(0, 3);

  const fail = (error) => {
    console.error("Report update failed:", error);
    showToast("Couldn't update the report. Please try again.", "error");
  };
  const toggle = (r) =>
    setReportStatus(r.id, r.status === "open" ? "resolved" : "open")
      .then(() => showToast(r.status === "open" ? "Marked as resolved" : "Reopened"))
      .catch(fail);
  const remove = (id) => {
    setConfirmId(null);
    deleteReport(id).then(() => showToast("Report deleted")).catch(fail);
  };

  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <div className="adm-seg" role="radiogroup" aria-label="Filter reports">
          {FILTERS.map(([id, label]) => (
            <button key={id} type="button" role="radio" aria-checked={filter === id} className={`adm-seg-btn ${filter === id ? "is-on" : ""}`} onClick={() => setFilter(id)}>
              {label} <span className="adm-seg-count">{count(id)}</span>
            </button>
          ))}
        </div>
        {worst.length > 0 && (
          <p className="adm-hint">
            Most “won&apos;t play” reports: {worst.map(([server, n]) => `${server} (${n})`).join(", ")}
          </p>
        )}
      </div>

      {reports === null ? (
        <p className="adm-empty">Loading…</p>
      ) : list.length === 0 ? (
        <p className="adm-empty">{filter === "open" ? "No open reports. 🎉" : "Nothing here."}</p>
      ) : (
        <div className="adm-table-wrap">
          <table className="adm-table">
            <thead>
              <tr>
                <th>Title</th>
                <th>Problem</th>
                <th>Server</th>
                <th>Reported</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id} className={r.status === "resolved" ? "is-resolved" : ""}>
                  <td>
                    <Link className="adm-table-title" to={`${titlePath(r.type, r.title, r.tmdbId)}${r.type === "tv" ? `?season=${r.season}&episode=${r.episode}` : ""}`}>
                      {r.title}
                    </Link>
                    <span className="adm-table-sub">
                      {r.type === "tv" ? `TV · S${r.season} · E${r.episode}` : "Movie"}
                    </span>
                    {r.note && <span className="adm-table-note">“{r.note}”</span>}
                  </td>
                  <td>
                    <span className={`adm-badge ${r.problem === "not-playing" ? "is-important" : ""}`}>{problemLabel(r.problem)}</span>
                  </td>
                  <td className="adm-table-mono">{r.server}</td>
                  <td title={fmtDate(r.createdAt)}>{fmtAgo(r.createdAt)}</td>
                  <td className="adm-table-actions">
                    {confirmId === r.id ? (
                      <>
                        <button type="button" className="adm-del is-sure" onClick={() => remove(r.id)}>Delete</button>
                        <button type="button" className="adm-del" onClick={() => setConfirmId(null)}>Cancel</button>
                      </>
                    ) : (
                      <>
                        <button type="button" className={`adm-chip-btn ${r.status === "open" ? "is-primary" : ""}`} onClick={() => toggle(r)}>
                          {r.status === "open" ? "Resolve" : "Reopen"}
                        </button>
                        <button type="button" className="adm-del" onClick={() => setConfirmId(r.id)} aria-label="Delete report">Delete</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};

export default ReportsTab;
