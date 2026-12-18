import { useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import { loadFirestore } from "../firebase/firestore";
import { FavoritesContext } from "./FavoritesContext";
import { ensureMember } from "../firebase/useFirestore";

/**
 * One live listener on users/{uid} for the whole app (P2). Before, every card, slider slide
 * and hero slide opened its own onSnapshot (~70 on the home page when logged in).
 *
 * useFavorites() -> { ready, movieIds: Set<number>, tvIds: Set<number>, isFavorite(type, id) }
 * Logged out: ready is true and both sets are empty.
 */
const EMPTY = new Set();

export const FavoritesProvider = ({ children }) => {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || null;
  // Tagged with the uid it belongs to, so a sign-out / account switch never shows old data
  const [data, setData] = useState({ uid: null, movies: [], tv: [] });

  useEffect(() => {
    if (!uid) return;
    let unsubscribe = () => {};
    let cancelled = false;
    loadFirestore()
      .then(({ fs, db }) => {
        if (cancelled) return;
        unsubscribe = fs.onSnapshot(
          fs.doc(db, "users", uid),
          (snap) => {
            const d = snap.data() || {};
            setData({ uid, movies: d.favoriteMovies || [], tv: d.favoriteTvShows || [] });
          },
          (error) => {
            console.error("Favorites listener error:", error);
            setData({ uid, movies: [], tv: [] });
          }
        );
      })
      .catch((error) => {
        console.error("Couldn't load Firestore for favorites:", error);
        if (!cancelled) setData({ uid, movies: [], tv: [] });
      });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [uid]);

  // Counted in the admin panel's user number (F18): a members/{uid} doc with only a join time
  useEffect(() => {
    if (uid) ensureMember(uid).catch((error) => console.error("Couldn't register member:", error));
  }, [uid]);

  const value = useMemo(() => {
    const current = uid && data.uid === uid;
    const movieIds = current ? new Set(data.movies.map(Number)) : EMPTY;
    const tvIds = current ? new Set(data.tv.map(Number)) : EMPTY;
    return {
      ready: !uid || current,
      movieIds,
      tvIds,
      isFavorite: (type, id) => (type === "movie" ? movieIds : tvIds).has(Number(id)),
    };
  }, [uid, data]);

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
};

