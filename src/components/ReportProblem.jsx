import { useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { sendReport } from "../firebase/useFirestore";
import { PROBLEMS } from "../constants/reports";

/**
 * "Report a problem" on the watch pages (F18). The report carries the title, the episode (TV) and
 * the server that was playing, so the user only picks what went wrong. Signed-in users only
 * (the rules refuse anonymous reports); logged out -> /login and back. Reports show up in the
 * admin panel's Reports tab.
 */
const NOTE_MAX = 500;

const FlagIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v1.5M3 21v-6m0 0 2.77-.693a9 9 0 0 1 6.208.682l.108.054a9 9 0 0 0 6.086.71l3.114-.732a48.524 48.524 0 0 1-.005-10.499l-3.11.732a9 9 0 0 1-6.085-.711l-.108-.054a9 9 0 0 0-6.208-.682L3 4.5M3 15V4.5" />
  </svg>
);

const ReportProblem = ({ item, server }) => {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [problem, setProblem] = useState("not-playing");
  const [note, setNote] = useState("");
  const [sending, setSending] = useState(false);

  const start = () => {
    if (!currentUser) {
      navigate("/login", { state: { from: location } });
      return;
    }
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      await sendReport(currentUser.uid, {
        type: item.type,
        id: Number(item.id),
        title: (item.title || "").slice(0, 300),
        ...(item.type === "tv" && { season: Number(item.season), episode: Number(item.episode) }),
        server: (server || "").slice(0, 60),
        problem,
        note: note.trim().slice(0, NOTE_MAX),
      });
      showToast("Thanks! Your report was sent.");
      setOpen(false);
      setNote("");
      setProblem("not-playing");
    } catch (error) {
      console.error("Couldn't send the report:", error);
      showToast("Couldn't send your report. Please try again.", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <button type="button" className="wp-ghost-btn" onClick={start} title="Report a problem" aria-label="Report a problem">
        <FlagIcon />
      </button>

      {open &&
        createPortal(
          <div className="ui-modal-backdrop" onClick={() => setOpen(false)}>
            <form className="ui-modal report-modal" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
              <h3>Report a problem</h3>
              <p>
                {item.title}
                {item.type === "tv" ? ` · S${item.season} · E${item.episode}` : ""} · {server}
              </p>
              <div className="report-options" role="radiogroup" aria-label="What's wrong?">
                {PROBLEMS.map((p) => (
                  <label key={p.id} className={`report-option ${problem === p.id ? "is-on" : ""}`}>
                    <input type="radio" name="problem" value={p.id} checked={problem === p.id} onChange={() => setProblem(p.id)} />
                    {p.label}
                  </label>
                ))}
              </div>
              <textarea
                className="ui-modal-input report-note"
                rows={3}
                maxLength={NOTE_MAX}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Anything else? (optional)"
              />
              <div className="flex justify-end gap-2">
                <button type="button" className="ui-btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
                <button type="submit" className="ui-btn-primary" disabled={sending}>{sending ? "Sending…" : "Send report"}</button>
              </div>
            </form>
          </div>,
          document.body
        )}
    </>
  );
};

export default ReportProblem;
