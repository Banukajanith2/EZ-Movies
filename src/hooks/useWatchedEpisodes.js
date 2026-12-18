import { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { loadFirestore } from "../firebase/firestore";
import { setEpisodesWatched } from "../firebase/useFirestore";
import { episodeCode } from "../utils/releases";

/**
 * Watched ticks for one TV show (F16). Live listener on users/{uid}/watched/tv-{showId}.
 * -> { enabled, watched: Set<"S1E3">, isWatched(season, episode), setWatched(codes, bool) }
 * Logged out: enabled false and an empty set (the page sends tick clicks to /login).
 */
export function useWatchedEpisodes(showId) {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || null;
  const key = uid && showId ? `${uid}/${showId}` : null;
  // Tagged with the uid/show it belongs to, so switching account or show never shows old ticks
  const [data, setData] = useState({ key: null, codes: [] });

  useEffect(() => {
    if (!key) return;
    let unsubscribe = () => {};
    let cancelled = false;
    loadFirestore()
      .then(({ fs, db }) => {
        if (cancelled) return;
        unsubscribe = fs.onSnapshot(
          fs.doc(db, "users", uid, "watched", `tv-${Number(showId)}`),
          (snap) => setData({ key, codes: snap.data()?.episodes || [] }),
          (error) => {
            console.error("Watched episodes listener error:", error);
            setData({ key, codes: [] });
          }
        );
      })
      .catch((error) => console.error("Couldn't load Firestore for watched episodes:", error));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [key, uid, showId]);

  return useMemo(() => {
    const watched = new Set(key && data.key === key ? data.codes : []);
    return {
      enabled: !!uid,
      watched,
      isWatched: (season, episode) => watched.has(episodeCode(season, episode)),
      setWatched: (codes, value) => setEpisodesWatched(uid, showId, codes, value),
    };
  }, [key, data, uid, showId]);
}
