import { useState } from "react";
import { useToast } from "../../context/ToastContext";
import { sendAnnouncement, deleteAnnouncement } from "../../firebase/useFirestore";
import MegaphoneIcon from "../MegaphoneIcon";
import { fmtDate, linkProblem, normaliseLink } from "./adminUtils";

/** Admin panel › Announcements (F17): send to every signed-in user's bell, list and delete. */
const EXPIRY = [
  { id: "1", label: "1 day", days: 1 },
  { id: "7", label: "7 days", days: 7 },
  { id: "30", label: "30 days", days: 30 },
  { id: "never", label: "Never", days: null },
];
const TITLE_MAX = 120;
const MESSAGE_MAX = 1000;

const AnnouncementsTab = ({ uid, sent }) => {
  const { showToast } = useToast();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [link, setLink] = useState("");
  const [level, setLevel] = useState("info");
  const [expiry, setExpiry] = useState("7");
  const [sending, setSending] = useState(false);
  const [confirmId, setConfirmId] = useState(null);

  const cleanLink = normaliseLink(link);
  const problem = linkProblem(cleanLink);
  const canSend = title.trim() && message.trim() && !problem && !sending;

  const handleSend = async (e) => {
    e.preventDefault();
    if (!canSend) return;
    const days = EXPIRY.find((x) => x.id === expiry)?.days;
    setSending(true);
    try {
      await sendAnnouncement(uid, {
        title: title.trim(),
        message: message.trim(),
        link: cleanLink || null,
        level,
        expiresAt: days ? new Date(Date.now() + days * 86400000) : null,
      });
      showToast("Announcement sent to every signed-in user's bell");
      setTitle("");
      setMessage("");
      setLink("");
      setLevel("info");
    } catch (error) {
      console.error("Couldn't send the announcement:", error);
      showToast(
        error?.code === "permission-denied"
          ? "Firestore refused it: this account isn't an admin in the published rules."
          : "Couldn't send the announcement. Please try again.",
        "error"
      );
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (id) => {
    setConfirmId(null);
    try {
      await deleteAnnouncement(id);
      showToast("Announcement deleted");
    } catch (error) {
      console.error("Couldn't delete the announcement:", error);
      showToast("Couldn't delete it. Please try again.", "error");
    }
  };

  const now = Date.now();

  return (
    <div className="adm-grid">
      <form className="adm-card" onSubmit={handleSend}>
        <h2 className="adm-card-title">New announcement</h2>

        <label className="adm-field">
          <span className="adm-label">Title <i>{title.length}/{TITLE_MAX}</i></span>
          <input className="adm-input" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. New servers added" required />
        </label>

        <label className="adm-field">
          <span className="adm-label">Message <i>{message.length}/{MESSAGE_MAX}</i></span>
          <textarea className="adm-input adm-textarea" value={message} maxLength={MESSAGE_MAX} onChange={(e) => setMessage(e.target.value)} placeholder="What should everyone know?" rows={5} required />
        </label>

        <label className="adm-field">
          <span className="adm-label">Link <i>optional</i></span>
          <input className="adm-input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="/tv/breaking-bad-1396 or https://…" />
          {problem && <span className="adm-error">{problem}</span>}
        </label>

        <div className="adm-row">
          <div className="adm-field">
            <span className="adm-label">Type</span>
            <div className="adm-seg" role="radiogroup" aria-label="Type">
              {[["info", "Info"], ["important", "Important"]].map(([id, label]) => (
                <button key={id} type="button" role="radio" aria-checked={level === id} className={`adm-seg-btn ${level === id ? "is-on" : ""} ${id === "important" ? "is-important" : ""}`} onClick={() => setLevel(id)}>
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="adm-field">
            <span className="adm-label">Expires after</span>
            <div className="adm-seg" role="radiogroup" aria-label="Expires after">
              {EXPIRY.map((x) => (
                <button key={x.id} type="button" role="radio" aria-checked={expiry === x.id} className={`adm-seg-btn ${expiry === x.id ? "is-on" : ""}`} onClick={() => setExpiry(x.id)}>
                  {x.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="adm-preview-wrap">
          <span className="adm-label">Preview</span>
          <div className={`adm-preview nb-item nb-ann is-unread ${level === "important" ? "is-important" : ""}`}>
            <span className="nb-ann-icon"><MegaphoneIcon /></span>
            <span className="nb-text">
              <span className="nb-ann-tag">{level === "important" ? "Important" : "Announcement"}</span>
              <span className="nb-title">{title.trim() || "Title"}</span>
              <span className="nb-ann-msg">{message.trim() || "Your message"}</span>
              {cleanLink && !problem && <span className="nb-date"><span className="nb-ann-link">Open link →</span></span>}
            </span>
            <span className="nb-dot" />
          </div>
        </div>

        <button type="submit" className="adm-send" disabled={!canSend}>
          {sending ? "Sending…" : "Send to everyone"}
        </button>
      </form>

      <section className="adm-card">
        <h2 className="adm-card-title">Sent {sent ? <i>{sent.length}</i> : null}</h2>
        {sent === null ? (
          <p className="adm-empty">Loading…</p>
        ) : sent.length === 0 ? (
          <p className="adm-empty">Nothing sent yet.</p>
        ) : (
          <ul className="adm-list">
            {sent.map((a) => {
              const expired = a.expiresAt && a.expiresAt.getTime() <= now;
              return (
                <li key={a.id} className={`adm-item ${expired ? "is-expired" : ""}`}>
                  <div className="adm-item-top">
                    <span className={`adm-badge ${a.level === "important" ? "is-important" : ""}`}>{a.level === "important" ? "Important" : "Info"}</span>
                    <span className={`adm-badge ${expired ? "is-expired" : "is-live"}`}>{expired ? "Expired" : "Live"}</span>
                    <span className="adm-item-date">{fmtDate(a.createdAt)}</span>
                  </div>
                  <p className="adm-item-title">{a.title}</p>
                  <p className="adm-item-msg">{a.message}</p>
                  <div className="adm-item-foot">
                    <span>
                      {a.expiresAt ? `${expired ? "Expired" : "Expires"} ${fmtDate(a.expiresAt)}` : "Never expires"}
                      {a.link ? ` · ${a.link}` : ""}
                    </span>
                    {confirmId === a.id ? (
                      <span className="adm-confirm">
                        <button type="button" className="adm-del is-sure" onClick={() => handleDelete(a.id)}>Delete for everyone</button>
                        <button type="button" className="adm-del" onClick={() => setConfirmId(null)}>Cancel</button>
                      </span>
                    ) : (
                      <button type="button" className="adm-del" onClick={() => setConfirmId(a.id)}>Delete</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
};

export default AnnouncementsTab;
