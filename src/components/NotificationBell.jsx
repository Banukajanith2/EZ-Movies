import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useReminders } from "../context/RemindersContext";
import { useAnnouncements } from "../context/AnnouncementsContext";
import { useToast } from "../context/ToastContext";
import { formatDay, isoDay } from "../utils/releases";
import { titlePath } from "../utils/slug";
import BellIcon from "./BellIcon";
import MegaphoneIcon from "./MegaphoneIcon";

const poster = (path) =>
  path ? `https://image.tmdb.org/t/p/w92${path}` : `${import.meta.env.BASE_URL}no-movie.png`;

const localDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** One line about where a followed title stands. */
function followStatus(r) {
  const s = r.status;
  if (!s) return "Checking…";
  if (s.error) return "Couldn't check right now";
  if (r.type === "tv") {
    if (s.next) {
      const code = `S${s.next.season} · E${s.next.episode}`;
      return s.next.air_date ? `Next: ${code} on ${formatDay(s.next.air_date)}` : `Next: ${code}, date not announced`;
    }
    return s.ended ? "Show has ended" : "No new episode announced yet";
  }
  if (s.released) return s.releasedOn ? `Out to stream since ${formatDay(s.releasedOn)}` : "Out to stream";
  if (s.digital) return `Digital release ${formatDay(s.digital)}`;
  if (s.cinema && s.cinema > isoDay()) return `In cinemas ${formatDay(s.cinema)} · digital date TBA`;
  return "Digital date not announced yet";
}

/**
 * Navbar 🔔 (F13): unread count + a panel with Updates (released episodes / movies) and
 * Following (every reminder, with its next date and a remove button). Logged-in users only.
 * Open state is owned by the Navbar (`open` / `onOpenChange`), so the bell and the account menu
 * can never be open together and an outside click closes either.
 */
const NotificationBell = ({ open, onOpenChange }) => {
  const reminders = useReminders();
  const announcements = useAnnouncements();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [tab, setTab] = useState("updates");
  const setOpen = onOpenChange;

  if (!reminders?.enabled) return null;
  const { updates, following, checking } = reminders;
  const anns = announcements?.items || [];
  const unreadCount = reminders.unreadCount + (announcements?.unreadCount || 0);

  // One Updates list: unread first (important announcements on top), then newest first
  const entries = [
    ...anns.map((a) => ({ kind: "ann", key: `ann-${a.id}`, unread: a.unread, rank: a.unread && a.level === "important" ? 0 : 1, day: a.createdAt ? localDay(a.createdAt) : "", a })),
    ...updates.map((u) => ({ kind: "rem", key: u.key, unread: u.unread, rank: 1, day: u.date || "", u })),
  ].sort((x, y) =>
    x.unread !== y.unread ? (x.unread ? -1 : 1) : x.rank !== y.rank ? x.rank - y.rank : y.day.localeCompare(x.day)
  );

  const fail = (error) => {
    console.error("Reminder update failed:", error);
    showToast("Couldn't update your reminders. Please try again.", "error");
  };

  const openUpdate = (u) => {
    setOpen(false);
    reminders.markRead(u).catch(fail);
    navigate(u.link);
  };

  const openAnnouncement = (a) => {
    if (a.unread) announcements.markRead([a.id]).catch(fail);
    if (!a.link) return;
    if (/^https?:\/\//i.test(a.link)) {
      window.open(a.link, "_blank", "noopener,noreferrer");
    } else {
      setOpen(false);
      navigate(a.link.startsWith("/") ? a.link : `/${a.link}`);
    }
  };

  const markAll = () =>
    Promise.all([reminders.markAllRead(), announcements?.markAllRead()]).catch(fail);

  const remove = (r) => reminders.unfollow(r.type, r.id).catch(fail);

  return (
    <div className="nb">
      <button
        type="button"
        className={`nb-bell ${open ? "is-open" : ""}`}
        onClick={() => setOpen(!open)}
        aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
        aria-expanded={open}
        title="Notifications"
      >
        <BellIcon />
        {unreadCount > 0 && <span className="nb-badge">{unreadCount > 9 ? "9+" : unreadCount}</span>}
      </button>

      {open && (
        <div className="nb-panel" role="dialog" aria-label="Notifications">
          <div className="nb-head">
            <p className="nb-heading">Notifications</p>
            {unreadCount > 0 && (
              <button type="button" className="nb-markall" onClick={markAll}>
                Mark all read
              </button>
            )}
          </div>

          <div className="nb-tabs" role="tablist">
            {[
              ["updates", "Updates", unreadCount || null],
              ["following", "Following", following.length || null],
            ].map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                className={`nb-tab ${tab === id ? "is-active" : ""}`}
                onClick={() => setTab(id)}
              >
                {label}
                {count != null && <span className="nb-tab-count">{count}</span>}
              </button>
            ))}
          </div>

          <div className="nb-list">
            {tab === "updates" ? (
              entries.length === 0 ? (
                <p className="nb-empty">
                  {checking
                    ? "Checking for new releases…"
                    : following.length
                      ? "Nothing new yet. New episodes and movies you follow show up here."
                      : "Tap the bell on a TV show or an upcoming movie to get a reminder here when it's out."}
                </p>
              ) : (
                entries.map(({ kind, key, a, u }) =>
                  kind === "ann" ? (
                    <button
                      key={key}
                      type="button"
                      className={`nb-item nb-ann ${a.unread ? "is-unread" : ""} ${a.level === "important" ? "is-important" : ""} ${a.link ? "has-link" : ""}`}
                      onClick={() => openAnnouncement(a)}
                    >
                      <span className="nb-ann-icon"><MegaphoneIcon /></span>
                      <span className="nb-text">
                        <span className="nb-ann-tag">{a.level === "important" ? "Important" : "Announcement"}</span>
                        <span className="nb-title">{a.title}</span>
                        <span className="nb-ann-msg">{a.message}</span>
                        <span className="nb-date">
                          {a.createdAt ? formatDay(localDay(a.createdAt)) : ""}
                          {a.link && <span className="nb-ann-link"> · Open link →</span>}
                        </span>
                      </span>
                      {a.unread && <span className="nb-dot" aria-label="Unread" />}
                    </button>
                  ) : (
                  <button key={key} type="button" className={`nb-item ${u.unread ? "is-unread" : ""}`} onClick={() => openUpdate(u)}>
                    <img src={poster(u.poster_path)} alt="" className="nb-poster" loading="lazy" />
                    <span className="nb-text">
                      <span className="nb-title">{u.title}</span>
                      <span className="nb-line">
                        <b>{u.headline}</b> · {u.detail}
                      </span>
                      {u.date && <span className="nb-date">{formatDay(u.date)}</span>}
                    </span>
                    {u.unread && <span className="nb-dot" aria-label="Unread" />}
                  </button>
                  )
                )
              )
            ) : following.length === 0 ? (
              <p className="nb-empty">You aren&apos;t following anything yet.</p>
            ) : (
              following.map((r) => (
                <div key={`${r.type}-${r.id}`} className="nb-item nb-follow">
                  <button
                    type="button"
                    className="nb-follow-open"
                    onClick={() => {
                      setOpen(false);
                      navigate(titlePath(r.type, r.title, r.id));
                    }}
                  >
                    <img src={poster(r.poster_path)} alt="" className="nb-poster" loading="lazy" />
                    <span className="nb-text">
                      <span className="nb-title">{r.title}</span>
                      <span className="nb-line">
                        <span className={`nb-kind ${r.type === "tv" ? "is-tv" : ""}`}>{r.type === "tv" ? "TV" : "Movie"}</span>
                        {followStatus(r)}
                      </span>
                    </span>
                  </button>
                  <button type="button" className="nb-remove" onClick={() => remove(r)} aria-label={`Stop reminders for ${r.title}`} title="Stop reminders">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
