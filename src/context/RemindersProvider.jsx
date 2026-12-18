import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { RemindersContext } from "./RemindersContext";
import { loadFirestore } from "../firebase/firestore";
import { followTitle, unfollowTitle, markReminderSeen } from "../firebase/useFirestore";
import { getReleaseStatus, getTvStatus, isoDay, isLaterEpisode, parseEpisodeCode } from "../utils/releases";
import { titlePath } from "../utils/slug";

/**
 * Release reminders (F13, owner chose "bell only": no push, no email).
 *
 * One live listener on users/{uid}/reminders. A moment after the page has loaded, every followed
 * title is checked against TMDB (getReleaseStatus, cached 15 min); again when the tab comes back
 * after 30+ minutes. An update is UNREAD while TMDB shows something newer than the reminder's
 * `seen` value; reading it writes `seen` to Firestore, so read state follows the account.
 * Read updates stay listed for READ_DAYS days, but only releases that came out AFTER the day the title
 * was followed (owner: following a show must not list its already-aired latest episode under Updates).
 */
const READ_DAYS = 14;
const RECHECK_MS = 30 * 60 * 1000;
const START_DELAY_MS = 1500; // let the page's own requests go first (P1 splash)
const PARALLEL = 6;

const keyOf = (type, id) => `${type}-${Number(id)}`;

// Runs `fn` over items, at most `limit` at a time
async function mapLimited(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** The update (bell entry) for one reminder, or null when there's nothing to show. */
// Local YYYY-MM-DD of the day the title was followed ("" while the server timestamp is pending = today)
function followedDay(reminder) {
  const d = typeof reminder.createdAt?.toDate === "function" ? reminder.createdAt.toDate() : null;
  if (!d) return isoDay();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function buildUpdate(reminder, status) {
  if (!status || status.error) return null;
  const { type, id } = reminder;
  const title = status.title || reminder.title;
  const poster_path = status.poster_path ?? reminder.poster_path;
  const base = { key: keyOf(type, id), type, id, title, poster_path };

  if (type === "tv") {
    const ep = status.latest;
    if (!ep) return null;
    const seen = parseEpisodeCode(reminder.seen);
    const unread = !seen || isLaterEpisode(ep, seen);
    const newCount = unread && seen && seen.season === ep.season ? ep.episode - seen.episode : null;
    return {
      ...base,
      unread,
      date: ep.air_date,
      headline: newCount > 1 ? `${newCount} new episodes` : "New episode",
      detail: `S${ep.season} · E${ep.episode}${ep.name ? ` · ${ep.name}` : ""}`,
      seenValue: ep.code,
      link: `${titlePath("tv", title, id)}?season=${ep.season}&episode=${ep.episode}`,
    };
  }

  if (!status.released) return null;
  return {
    ...base,
    unread: reminder.seen !== "released",
    date: status.releasedOn, // null when TMDB has no digital date but providers list it
    headline: "Out to stream",
    detail: "Now available on digital",
    seenValue: "released",
    link: titlePath("movie", title, id),
  };
}

export const RemindersProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || null;
  // Tagged with the uid they belong to, so a sign-out / account switch never shows old data
  const [data, setData] = useState({ uid: null, list: [] });
  const [checked, setChecked] = useState({ uid: null, statuses: {} });
  const [checkTick, setCheckTick] = useState(0);

  // Live list of the user's reminders
  useEffect(() => {
    if (!uid) return;
    let unsubscribe = () => {};
    let cancelled = false;
    loadFirestore()
      .then(({ fs, db }) => {
        if (cancelled) return;
        unsubscribe = fs.onSnapshot(
          fs.collection(db, "users", uid, "reminders"),
          (snap) => setData({ uid, list: snap.docs.map((d) => d.data()) }),
          (error) => {
            console.error("Reminders listener error:", error);
            setData({ uid, list: [] });
          }
        );
      })
      .catch((error) => console.error("Couldn't load Firestore for reminders:", error));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [uid]);

  const list = useMemo(() => (uid && data.uid === uid ? data.list : []), [uid, data]);
  // Changes only when a title is followed / unfollowed (not when `seen` changes)
  const keyString = useMemo(() => list.map((r) => keyOf(r.type, r.id)).sort().join(","), [list]);

  // Check every followed title against TMDB
  useEffect(() => {
    if (!uid || !keyString) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const keys = keyString.split(",");
      const results = await mapLimited(keys, PARALLEL, async (key) => {
        const [type, id] = key.split("-");
        try {
          return await getReleaseStatus(type, Number(id), { signal: controller.signal });
        } catch (error) {
          if (!controller.signal.aborted) console.error(`Reminder check failed for ${key}:`, error);
          return { error: true };
        }
      });
      if (controller.signal.aborted) return;
      setChecked({ uid, statuses: Object.fromEntries(keys.map((k, i) => [k, results[i]])) });
    }, START_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [uid, keyString, checkTick]);

  // Re-check when the tab comes back after a while
  useEffect(() => {
    if (!uid) return;
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < RECHECK_MS) return;
      last = Date.now();
      setCheckTick((t) => t + 1);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [uid]);

  const statuses = useMemo(() => (uid && checked.uid === uid ? checked.statuses : {}), [uid, checked]);

  const follow = useCallback(
    async (item) => {
      // TV: everything already aired counts as read, so following never notifies about old episodes
      const seen = item.type === "tv" ? (await getTvStatus(item.id)).latest?.code || null : null;
      await followTitle(uid, item, seen);
    },
    [uid]
  );
  const unfollow = useCallback((type, id) => unfollowTitle(uid, type, id), [uid]);
  const markRead = useCallback(
    (update) => (update.unread ? markReminderSeen(uid, update.type, update.id, update.seenValue) : Promise.resolve()),
    [uid]
  );

  const value = useMemo(() => {
    const following = list
      .map((r) => ({ ...r, status: statuses[keyOf(r.type, r.id)] || null }))
      .sort((a, b) => (a.title || "").localeCompare(b.title || ""));
    const keys = new Set(list.map((r) => keyOf(r.type, r.id)));
    const cutoff = isoDay(-READ_DAYS);
    const updates = following
      .map((r) => {
        const u = buildUpdate(r, r.status);
        // Read ones: recent, and released after the day it was followed (else it was never news)
        return u && (u.unread || (u.date && u.date >= cutoff && u.date > followedDay(r))) ? u : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.unread !== b.unread ? (a.unread ? -1 : 1) : (b.date || "").localeCompare(a.date || "")));
    const unread = updates.filter((u) => u.unread);
    return {
      enabled: !!uid,
      ready: !uid || data.uid === uid,
      checking: !!keyString && Object.keys(statuses).length === 0,
      isFollowing: (type, id) => keys.has(keyOf(type, id)),
      follow,
      unfollow,
      following,
      updates,
      unreadCount: unread.length,
      markRead,
      markAllRead: () => Promise.all(unread.map(markRead)),
    };
  }, [uid, data.uid, list, statuses, keyString, follow, unfollow, markRead]);

  return <RemindersContext.Provider value={value}>{children}</RemindersContext.Provider>;
};
