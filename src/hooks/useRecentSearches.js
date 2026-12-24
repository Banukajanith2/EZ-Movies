import { useCallback, useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { loadFirestore } from "../firebase/firestore";
import { saveRecentSearches } from "../firebase/useFirestore";

/**
 * The last 10 search terms, newest first (F24).
 * Signed in: users/{uid}.recentSearches, live, so they follow the account.
 * Logged out: this browser's localStorage. The two lists are never merged (shared computers).
 * -> { terms, addTerm(text), removeTerm(text), clearTerms() }
 */
const LOCAL_KEY = "ezm.recentSearches";
const LOCAL_EVENT = "ezm:recent-searches"; // keeps the navbar and the Search page in step
const MAX_TERMS = 10;
const MAX_LENGTH = 100; // rules allow 10 terms, 1000 characters in total

const readLocal = () => {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_KEY));
    return Array.isArray(list) ? list.filter((t) => typeof t === "string") : [];
  } catch {
    return [];
  }
};

const same = (a, b) => a.toLowerCase() === b.toLowerCase();

export function useRecentSearches() {
  const { currentUser } = useAuth();
  const uid = currentUser?.uid || null;
  const [local, setLocal] = useState(readLocal);
  // Tagged with its uid, so a sign-out / account switch never shows someone else's searches
  const [remote, setRemote] = useState({ uid: null, terms: [] });

  useEffect(() => {
    const update = () => setLocal(readLocal());
    window.addEventListener(LOCAL_EVENT, update);
    return () => window.removeEventListener(LOCAL_EVENT, update);
  }, []);

  useEffect(() => {
    if (!uid) return;
    let unsubscribe = () => {};
    let cancelled = false;
    loadFirestore()
      .then(({ fs, db }) => {
        if (cancelled) return;
        // Same doc as the favorites listener, so Firestore shares one server stream
        unsubscribe = fs.onSnapshot(
          fs.doc(db, "users", uid),
          (snap) => setRemote({ uid, terms: snap.data()?.recentSearches || [] }),
          (error) => console.error("Recent searches listener error:", error)
        );
      })
      .catch((error) => console.error("Couldn't load Firestore for recent searches:", error));
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [uid]);

  const loaded = remote.uid === uid;
  const terms = uid ? (loaded ? remote.terms : []) : local;

  // `change` gets the current list and returns the new one
  const update = useCallback(
    (change) => {
      if (uid) {
        // Not loaded yet: the helper reads the stored list first instead of overwriting it
        saveRecentSearches(uid, change, loaded ? remote.terms : null).catch((error) =>
          console.error("Couldn't save recent searches:", error)
        );
        return;
      }
      try {
        localStorage.setItem(LOCAL_KEY, JSON.stringify(change(readLocal())));
      } catch {
        /* storage full or blocked */
      }
      window.dispatchEvent(new Event(LOCAL_EVENT));
    },
    [uid, loaded, remote.terms]
  );

  const addTerm = useCallback(
    (text) => {
      const term = text.trim().replace(/\s+/g, " ").slice(0, MAX_LENGTH);
      if (term.length < 2) return;
      update((list) => [term, ...list.filter((t) => !same(t, term))].slice(0, MAX_TERMS));
    },
    [update]
  );
  const removeTerm = useCallback((term) => update((list) => list.filter((t) => t !== term)), [update]);
  const clearTerms = useCallback(() => update(() => []), [update]);

  return { terms, addTerm, removeTerm, clearTerms };
}
