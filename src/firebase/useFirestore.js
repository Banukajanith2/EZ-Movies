import { loadFirestore } from "./firestore";
import { auth } from "./config";

/*
 * Plain async Firestore helpers (not a hook, despite the file name).
 * Every helper loads the Firestore SDK on first use (P4), so importing this file is cheap.
 */

/**
 * FAVORITES: TMDB id lists on the user doc. setDoc + merge works for brand-new users with no doc yet.
 */
const updateFavorites = async (userId, field, id, add) => {
  const { fs, db } = await loadFirestore();
  await fs.setDoc(
    fs.doc(db, "users", userId),
    { [field]: (add ? fs.arrayUnion : fs.arrayRemove)(Number(id)) },
    { merge: true }
  );
};

export const addMovieToFavorites = (userId, movieId) => updateFavorites(userId, "favoriteMovies", movieId, true);
export const removeMovieFromFavorites = (userId, movieId) => updateFavorites(userId, "favoriteMovies", movieId, false);
export const addTvToFavorites = (userId, tvId) => updateFavorites(userId, "favoriteTvShows", tvId, true);
export const removeTvFromFavorites = (userId, tvId) => updateFavorites(userId, "favoriteTvShows", tvId, false);

// Read back just the favorite ID lists, used to seed recommendations when there's no watch history yet.
export const getUserFavoriteIds = async (userId) => {
  try {
    const { fs, db } = await loadFirestore();
    const snap = await fs.getDoc(fs.doc(db, "users", userId));
    if (!snap.exists()) return { favoriteMovies: [], favoriteTvShows: [] };
    const data = snap.data();
    return {
      favoriteMovies: data.favoriteMovies || [],
      favoriteTvShows: data.favoriteTvShows || [],
    };
  } catch (error) {
    console.error("Error fetching user favorites:", error);
    return { favoriteMovies: [], favoriteTvShows: [] };
  }
};

/**
 * CUSTOM PLAYLIST ACTIONS: Manage mixed-media lists as user subcollections
 */

// Keep the first copy of each title (same type + id)
const dedupeItems = (items) => {
  const seen = new Set();
  return items.filter((it) => {
    const key = `${it.type}-${Number(it.id)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

// Fetch all custom playlists created by a specific user
export const getUserPlaylists = async (userId) => {
  try {
    const { fs, db } = await loadFirestore();
    const playlistsRef = fs.collection(db, "users", userId, "playlists");
    // From the server, not the cache: offline, getDocs() quietly returns an empty cache
    // ("No playlists yet") instead of failing, so the user never learns why.
    const snapshot = await fs.getDocsFromServer(playlistsRef);
    return snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      const items = dedupeItems(data.items || []);
      if (items.length !== (data.items || []).length) {
        // Playlists saved before add-time dedupe can hold the same title twice: save the
        // cleaned list back (owner-approved B26 cleanup). Background, never throws.
        fs.setDoc(docSnap.ref, { items }, { merge: true })
          .then(() => syncSharedCopy(userId, docSnap.id))
          .catch((err) => console.error("Couldn't save de-duplicated playlist:", err));
      }
      return { id: docSnap.id, ...data, items };
    });
  } catch (error) {
    console.error("Error fetching user playlists:", error);
    throw error;
  }
};

// Create a new playlist document holding its first item
export const createPlaylistAndAddItem = async (userId, playlistName, item) => {
  try {
    const { fs, db } = await loadFirestore();
    await fs.addDoc(fs.collection(db, "users", userId, "playlists"), {
      name: playlistName,
      createdAt: fs.serverTimestamp(),
      items: [item], // { id, type, title, poster_path, year, rating, language }
    });
  } catch (error) {
    console.error("Error creating playlist and adding item:", error);
    throw error;
  }
};

// Add a movie or TV show item to a playlist that already exists
export const addItemToPlaylist = async (userId, playlistId, item) => {
  try {
    const { fs, db } = await loadFirestore();
    await fs.setDoc(
      fs.doc(db, "users", userId, "playlists", playlistId),
      { items: fs.arrayUnion(item) },
      { merge: true }
    );
  } catch (error) {
    console.error("Error pushing item to existing playlist:", error);
    throw error;
  }
  await syncSharedCopy(userId, playlistId);
};

// Remove exactly this stored item object (arrayRemove matches the whole object)
export const removeItemFromPlaylist = async (userId, playlistId, item) => {
  const { fs, db } = await loadFirestore();
  await fs.updateDoc(fs.doc(db, "users", userId, "playlists", playlistId), {
    items: fs.arrayRemove(item),
  });
  await syncSharedCopy(userId, playlistId);
};

/** Rename a playlist (1–80 characters, like the rules). Throws on failure. */
export const renamePlaylist = async (userId, playlistId, name) => {
  const { fs, db } = await loadFirestore();
  await fs.updateDoc(fs.doc(db, "users", userId, "playlists", playlistId), { name });
  await syncSharedCopy(userId, playlistId);
};

/** Deletes the playlist and, when it was shared, its public copy (so the link stops working). */
export const deletePlaylist = async (userId, playlistId) => {
  const { fs, db } = await loadFirestore();
  const ref = fs.doc(db, "users", userId, "playlists", playlistId);
  const snap = await fs.getDoc(ref);
  const shareId = snap.exists() ? snap.data().shareId : null;
  if (shareId) await fs.deleteDoc(fs.doc(db, "sharedPlaylists", shareId));
  await fs.deleteDoc(ref);
};

/** "Save to my playlists" on a shared playlist (F22): a new playlist of the viewer's own. */
export const createPlaylistWithItems = async (userId, name, items) => {
  const { fs, db } = await loadFirestore();
  const ref = await fs.addDoc(fs.collection(db, "users", userId, "playlists"), {
    name,
    createdAt: fs.serverTimestamp(),
    items,
  });
  return ref.id;
};

/**
 * SHARED PLAYLISTS (F22, owner's design): sharing saves a PUBLIC copy of one playlist at
 * sharedPlaylists/{shareId} = { ownerUid, playlistId, ownerName, name, items, updatedAt }, and the
 * playlist gets `shareId`. Anyone with the link can read the copy (also logged out, via REST);
 * the user's own data stays private. Every rename / add / remove updates the copy.
 */
const newShareId = () => {
  const bytes = crypto.getRandomValues(new Uint8Array(15));
  const chars = "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from(bytes, (b) => chars[b % chars.length]).join("");
};

// The display name the owner chose in Account settings; never the email
const ownerName = () => (auth.currentUser?.displayName || "").trim().slice(0, 80) || null;

const sharedCopy = (fs, playlist) => ({
  name: playlist.name,
  items: playlist.items || [],
  ownerName: ownerName(),
  updatedAt: fs.serverTimestamp(),
});

/** Copies the playlist's current name + items into its public copy, if it is shared. Never throws. */
export const syncSharedCopy = async (userId, playlistId) => {
  try {
    const { fs, db } = await loadFirestore();
    const snap = await fs.getDoc(fs.doc(db, "users", userId, "playlists", playlistId));
    const data = snap.exists() ? snap.data() : null;
    if (!data?.shareId) return;
    await fs.updateDoc(fs.doc(db, "sharedPlaylists", data.shareId), sharedCopy(fs, data));
  } catch (error) {
    console.error("Couldn't update the shared copy of the playlist:", error);
  }
};

/** Turns sharing on: creates the public copy and stores its id on the playlist. Returns the id. */
export const sharePlaylist = async (userId, playlist) => {
  const { fs, db } = await loadFirestore();
  const shareId = newShareId();
  await fs.setDoc(fs.doc(db, "sharedPlaylists", shareId), {
    ownerUid: userId,
    playlistId: playlist.id,
    ...sharedCopy(fs, playlist),
  });
  await fs.updateDoc(fs.doc(db, "users", userId, "playlists", playlist.id), { shareId });
  return shareId;
};

/** Turns sharing off: deletes the public copy (the link stops working) and clears `shareId`. */
export const unsharePlaylist = async (userId, playlist) => {
  const { fs, db } = await loadFirestore();
  if (playlist.shareId) {
    try {
      await fs.deleteDoc(fs.doc(db, "sharedPlaylists", playlist.shareId));
    } catch (error) {
      // Already gone (the rules can't check the owner of a missing doc): clearing shareId is what matters
      console.warn("Shared copy could not be deleted:", error);
    }
  }
  await fs.updateDoc(fs.doc(db, "users", userId, "playlists", playlist.id), { shareId: null });
};

/** The public URL of a shared playlist. */
export const sharedPlaylistUrl = (shareId) =>
  `${window.location.origin}${import.meta.env.BASE_URL}playlist/${shareId}`;

/**
 * CONTINUE WATCHING: One doc per title (keyed by type+id) in a user subcollection,
 * upserted every time the user presses play so `updatedAt` always reflects the latest watch.
 */
const MAX_CONTINUE_WATCHING_ENTRIES = 25;

// Upsert a "started watching" entry, then trim anything past the most recent N titles
// so the collection can't grow forever as a user watches more distinct movies/shows over time.
// Never throws — this is a background side-effect of pressing play.
export const recordContinueWatching = async (userId, item) => {
  try {
    const { fs, db } = await loadFirestore();
    const entriesRef = fs.collection(db, "users", userId, "continueWatching");
    const entryRef = fs.doc(entriesRef, `${item.type}-${item.id}`);
    await fs.setDoc(entryRef, { ...item, updatedAt: fs.serverTimestamp() }, { merge: true });

    const snapshot = await fs.getDocs(fs.query(entriesRef, fs.orderBy("updatedAt", "desc")));
    const staleDocs = snapshot.docs.slice(MAX_CONTINUE_WATCHING_ENTRIES);
    if (staleDocs.length) {
      await Promise.all(staleDocs.map((docSnap) => fs.deleteDoc(docSnap.ref)));
    }
  } catch (error) {
    console.error("Error recording continue-watching entry:", error);
  }
};

// Fetch the most recently watched titles, newest first.
export const getContinueWatching = async (userId, max = 12) => {
  try {
    const { fs, db } = await loadFirestore();
    const entriesRef = fs.collection(db, "users", userId, "continueWatching");
    const snapshot = await fs.getDocs(fs.query(entriesRef, fs.orderBy("updatedAt", "desc"), fs.limit(max)));
    return snapshot.docs.map((docSnap) => docSnap.data());
  } catch (error) {
    console.error("Error fetching continue-watching list:", error);
    return [];
  }
};

/**
 * REMINDERS (F13): users/{uid}/reminders/{type-id} = { id, type, title, poster_path, createdAt, seen }.
 * `seen` = what the user has already read: the latest aired episode code ("S2E5") for TV, "released"
 * for movies, or null. The bell (RemindersProvider) compares it with TMDB. These throw on failure.
 */
const reminderRef = (fs, db, userId, type, id) => fs.doc(db, "users", userId, "reminders", `${type}-${Number(id)}`);

export const followTitle = async (userId, { id, type, title, poster_path }, seen = null) => {
  const { fs, db } = await loadFirestore();
  await fs.setDoc(reminderRef(fs, db, userId, type, id), {
    id: Number(id),
    type,
    title: String(title || "").slice(0, 300),
    poster_path: poster_path || null,
    createdAt: fs.serverTimestamp(),
    seen,
  });
};

export const unfollowTitle = async (userId, type, id) => {
  const { fs, db } = await loadFirestore();
  await fs.deleteDoc(reminderRef(fs, db, userId, type, id));
};

export const markReminderSeen = async (userId, type, id, seen) => {
  const { fs, db } = await loadFirestore();
  await fs.setDoc(reminderRef(fs, db, userId, type, id), { seen }, { merge: true });
};

// Remove one title from Continue watching (the × on its card). Throws on failure.
export const removeContinueWatching = async (userId, type, id) => {
  const { fs, db } = await loadFirestore();
  await fs.deleteDoc(fs.doc(db, "users", userId, "continueWatching", `${type}-${Number(id)}`));
};

/**
 * WATCHED EPISODES (F16): users/{uid}/watched/tv-{id} = { id, type: "tv", episodes: ["S1E3", ...], updatedAt }.
 * One doc per show; codes are added / removed with arrayUnion / arrayRemove. Throws on failure.
 */
export const setEpisodesWatched = async (userId, showId, codes, watched) => {
  if (!codes.length) return;
  const { fs, db } = await loadFirestore();
  await fs.setDoc(
    fs.doc(db, "users", userId, "watched", `tv-${Number(showId)}`),
    {
      id: Number(showId),
      type: "tv",
      episodes: (watched ? fs.arrayUnion : fs.arrayRemove)(...codes),
      updatedAt: fs.serverTimestamp(),
    },
    { merge: true }
  );
};

/**
 * ANNOUNCEMENTS (F17): announcements/{autoId} = { title, message, link, level, createdAt, expiresAt, author }.
 * Every signed-in user can read them; only admins (isAdmin() in firestore.rules) can create or delete.
 * Read state lives on the user doc: users/{uid}.readAnnouncements = [announcementId, ...].
 */
export const sendAnnouncement = async (adminUid, { title, message, link, level, expiresAt }) => {
  const { fs, db } = await loadFirestore();
  return fs.addDoc(fs.collection(db, "announcements"), {
    title,
    message,
    link: link || null,
    level,
    expiresAt: expiresAt || null, // a Date (stored as a Timestamp) or null = never
    createdAt: fs.serverTimestamp(),
    author: adminUid,
  });
};

export const deleteAnnouncement = async (id) => {
  const { fs, db } = await loadFirestore();
  await fs.deleteDoc(fs.doc(db, "announcements", id));
};

/** Adds ids to the read list; with `replaceWith`, writes that whole list instead (prunes old ids). */
export const markAnnouncementsRead = async (userId, ids, replaceWith = null) => {
  const { fs, db } = await loadFirestore();
  await fs.setDoc(
    fs.doc(db, "users", userId),
    { readAnnouncements: replaceWith || fs.arrayUnion(...ids) },
    { merge: true }
  );
};

/**
 * RECENT SEARCHES (F24): stores change(list) on the user doc. `current` = the list if it's already
 * loaded, or null to read it first.
 */
export const saveRecentSearches = async (userId, change, current) => {
  const { fs, db } = await loadFirestore();
  const ref = fs.doc(db, "users", userId);
  const list = current ?? ((await fs.getDoc(ref)).data()?.recentSearches || []);
  const next = change(list);
  if (next.length === list.length && next.every((t, i) => t === list[i])) return; // nothing new
  await fs.setDoc(ref, { recentSearches: next }, { merge: true });
};

/** SITE CONFIG (F18): admin-only write of config/site (servers, banner, hidden). Merges the given fields. */
export const saveSiteConfig = async (fields) => {
  const { fs, db } = await loadFirestore();
  await fs.setDoc(fs.doc(db, "config", "site"), { ...fields, updatedAt: fs.serverTimestamp() }, { merge: true });
};

/** REPORTS (F18): a signed-in user's "Report a problem". Throws on failure. */
export const sendReport = async (userId, report) => {
  const { fs, db } = await loadFirestore();
  return fs.addDoc(fs.collection(db, "reports"), {
    ...report,
    uid: userId,
    status: "open",
    createdAt: fs.serverTimestamp(),
  });
};

export const setReportStatus = async (id, status) => {
  const { fs, db } = await loadFirestore();
  await fs.updateDoc(fs.doc(db, "reports", id), { status });
};

export const deleteReport = async (id) => {
  const { fs, db } = await loadFirestore();
  await fs.deleteDoc(fs.doc(db, "reports", id));
};

/**
 * MEMBERS (F18): makes sure users/{uid} has a members/{uid} doc ({ since } only) so the admin can count
 * accounts without reading anyone's data. Runs once per browser + account (localStorage flag).
 */
export const ensureMember = async (userId) => {
  const flag = `ezm.member.${userId}`;
  try {
    if (localStorage.getItem(flag)) return;
  } catch {
    /* no storage: check Firestore every time */
  }
  const { fs, db } = await loadFirestore();
  const ref = fs.doc(db, "members", userId);
  const snap = await fs.getDoc(ref);
  if (!snap.exists()) await fs.setDoc(ref, { since: fs.serverTimestamp() });
  try {
    localStorage.setItem(flag, "1");
  } catch {
    /* fine */
  }
};

/** Admin overview numbers (F18). Counts only, no user data is read. */
export const getAdminCounts = async () => {
  const { fs, db } = await loadFirestore();
  const monthAgo = new Date(Date.now() - 30 * 86400000);
  const count = async (q) => (await fs.getCountFromServer(q)).data().count;
  const [members, newMembers, openReports] = await Promise.all([
    count(fs.collection(db, "members")),
    count(fs.query(fs.collection(db, "members"), fs.where("since", ">=", monthAgo))),
    count(fs.query(fs.collection(db, "reports"), fs.where("status", "==", "open"))),
  ]);
  return { members, newMembers, openReports };
};
