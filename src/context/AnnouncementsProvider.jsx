import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { AnnouncementsContext } from "./AnnouncementsContext";
import { loadFirestore } from "../firebase/firestore";
import { markAnnouncementsRead } from "../firebase/useFirestore";

/**
 * Admin announcements in the bell (F17). Signed-in users only.
 * Two live listeners: the newest LIMIT announcements, and the user doc's readAnnouncements list.
 * Expired announcements (expiresAt in the past) are hidden here; the admin page still lists them.
 * The read list is pruned to still-listed ids once it grows past PRUNE_AT, so it never hits the
 * rules' 500 cap.
 */
const LIMIT = 30;
const PRUNE_AT = 200;

const toDate = (ts) => (ts?.toDate ? ts.toDate() : ts instanceof Date ? ts : null);

export const AnnouncementsProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || null;
  const [feed, setFeed] = useState({ uid: null, list: [] });
  const [read, setRead] = useState({ uid: null, ids: [] });
  // Re-evaluated every minute so an announcement disappears when it expires
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!uid) return;
    let unsubs = [];
    let cancelled = false;
    loadFirestore()
      .then(({ fs, db }) => {
        if (cancelled) return;
        unsubs = [
          fs.onSnapshot(
            fs.query(fs.collection(db, "announcements"), fs.orderBy("createdAt", "desc"), fs.limit(LIMIT)),
            (snap) =>
              setFeed({
                uid,
                list: snap.docs.map((d) => {
                  const a = d.data({ serverTimestamps: "estimate" });
                  return { ...a, id: d.id, createdAt: toDate(a.createdAt), expiresAt: toDate(a.expiresAt) };
                }),
              }),
            (error) => {
              console.error("Announcements listener error:", error);
              setFeed({ uid, list: [] });
            }
          ),
          fs.onSnapshot(
            fs.doc(db, "users", uid),
            (snap) => setRead({ uid, ids: snap.data()?.readAnnouncements || [] }),
            (error) => console.error("Announcement read-state listener error:", error)
          ),
        ];
      })
      .catch((error) => console.error("Couldn't load Firestore for announcements:", error));
    return () => {
      cancelled = true;
      unsubs.forEach((u) => u());
    };
  }, [uid]);

  useEffect(() => {
    if (!uid) return;
    const timer = setInterval(() => setNow(Date.now()), 60 * 1000);
    return () => clearInterval(timer);
  }, [uid]);

  const list = useMemo(() => (uid && feed.uid === uid ? feed.list : []), [uid, feed]);
  const readIds = useMemo(() => (uid && read.uid === uid ? read.ids : []), [uid, read]);

  const items = useMemo(() => {
    const readSet = new Set(readIds);
    return list
      .filter((a) => !a.expiresAt || a.expiresAt.getTime() > now)
      .map((a) => ({ ...a, unread: !readSet.has(a.id) }));
  }, [list, readIds, now]);

  const markRead = useCallback(
    (ids) => {
      const fresh = ids.filter((id) => !readIds.includes(id));
      if (!fresh.length) return Promise.resolve();
      if (readIds.length + fresh.length > PRUNE_AT) {
        const listed = new Set(list.map((a) => a.id));
        return markAnnouncementsRead(uid, fresh, [...new Set([...readIds.filter((id) => listed.has(id)), ...fresh])]);
      }
      return markAnnouncementsRead(uid, fresh);
    },
    [uid, readIds, list]
  );

  const value = useMemo(() => {
    const unread = items.filter((a) => a.unread);
    return {
      enabled: !!uid,
      items,
      unreadCount: unread.length,
      markRead,
      markAllRead: () => markRead(unread.map((a) => a.id)),
    };
  }, [uid, items, markRead]);

  return <AnnouncementsContext.Provider value={value}>{children}</AnnouncementsContext.Provider>;
};
