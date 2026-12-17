/**
 * Lazy Firestore (P4). The Firestore SDK is a separate chunk that loads the first time a
 * signed-in feature needs it (favorites, playlists, continue watching). Logged-out visitors
 * never download it.
 *
 *   const { fs, db } = await loadFirestore();
 *   await fs.setDoc(fs.doc(db, "users", uid), {...}, { merge: true });
 */
let pending = null;

export const loadFirestore = () => {
  if (!pending) {
    pending = import("./firestoreKit.js").catch((error) => {
      pending = null; // a failed chunk download (offline) can be retried later
      throw error;
    });
  }
  return pending;
};
