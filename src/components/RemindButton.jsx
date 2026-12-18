import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useReminders } from "../context/RemindersContext";
import { useToast } from "../context/ToastContext";
import { getReleaseStatus } from "../utils/releases";
import { isAbort } from "../utils/tmdbFetch";
import BellIcon from "./BellIcon";


/**
 * 🔔 "Remind me" toggle (F13). `item` = { id, type, title, poster_path }.
 * Hidden when there's nothing left to wait for (movie already out to stream, TV show ended),
 * unless the title is already followed (so it can still be turned off).
 * `knownUpcoming` skips the TMDB check (Coming soon cards: the movie isn't out yet by definition).
 * variant "icon" = ui-icon-btn (title details card), "chip" = media-chip-btn (slider cards).
 */
const RemindButton = ({ item, variant = "icon", knownUpcoming = false, className = "" }) => {
  const { currentUser } = useAuth();
  const reminders = useReminders();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(knownUpcoming ? true : null); // null = still checking

  const id = item ? Number(item.id) : null;
  const isTv = item?.type === "tv";
  const following = id != null && reminders.isFollowing(item.type, id);

  useEffect(() => {
    if (knownUpcoming || id == null) return;
    const controller = new AbortController();
    getReleaseStatus(item.type, id, { signal: controller.signal })
      .then((s) => !controller.signal.aborted && setOpen(isTv ? !s.ended : !s.released))
      .catch((error) => {
        if (!isAbort(error)) setOpen(true); // can't tell: offer the button
      });
    return () => controller.abort();
  }, [knownUpcoming, id, item?.type, isTv]);

  if (!item || (!following && !open)) return null;

  const label = following
    ? isTv ? "Stop new-episode reminders" : "Stop release reminder"
    : isTv ? "Remind me about new episodes" : "Remind me when it's out to stream";

  const toggle = async (e) => {
    e?.stopPropagation?.();
    if (busy) return;
    if (!currentUser) {
      navigate("/login", { state: { from: location } });
      return;
    }
    setBusy(true);
    try {
      if (following) {
        await reminders.unfollow(item.type, id);
        showToast(`Reminder off for ${item.title}.`);
      } else {
        await reminders.follow({ ...item, id });
        showToast(
          isTv
            ? `We'll let you know when new episodes of ${item.title} come out.`
            : `We'll let you know when ${item.title} is out to stream.`
        );
      }
    } catch (error) {
      console.error("Reminder update failed:", error);
      showToast("Couldn't update the reminder. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  };

  const base = variant === "chip" ? "media-chip-btn" : "ui-icon-btn";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      className={`${base} remind-btn ${following ? "is-on" : ""} ${className}`}
      aria-label={label}
      aria-pressed={following}
      title={label}
    >
      <BellIcon filled={following} />
    </button>
  );
};

export default RemindButton;
