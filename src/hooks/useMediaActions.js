import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { doc, onSnapshot } from "firebase/firestore";
import { db } from "../firebase/config";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  addMovieToFavorites,
  removeMovieFromFavorites,
  addTvToFavorites,
  removeTvFromFavorites,
  getUserPlaylists,
  createPlaylistAndAddItem,
  addItemToPlaylist,
} from "../firebase/useFirestore";

/**
 * Favorite + add-to-playlist logic shared by every card, slider, hero slide and watch page.
 *
 * `item` is the stored playlist shape: { id, type: "movie" | "tv", title, poster_path, year, rating, language }.
 * It may be null while a page is still loading (hooks run before early returns).
 *
 * Logged out: ♥ / + go to /login with `state.from`, so Login sends the user back here.
 * Every failure shows an error toast (not just console.error).
 *
 * `onOpen` / `onClose` fire when the playlist menu or create-playlist modal opens / everything
 * closes again (the hero carousel pauses its autoplay meanwhile).
 */
export function useMediaActions(item, { onOpen, onClose } = {}) {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const uid = currentUser?.uid;
  const id = item ? Number(item.id) : null;
  const isMovie = item?.type === "movie";

  const [isFavorite, setIsFavorite] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [playlists, setPlaylists] = useState([]);
  const [loadingPlaylists, setLoadingPlaylists] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [saving, setSaving] = useState(false);

  // Live favorite state. Firestore shares one listener per document across all of these.
  useEffect(() => {
    if (!uid || id == null) {
      setIsFavorite(false);
      return;
    }
    const field = isMovie ? "favoriteMovies" : "favoriteTvShows";
    return onSnapshot(
      doc(db, "users", uid),
      (snap) => setIsFavorite((snap.data()?.[field] || []).includes(id)),
      (error) => {
        console.error("Favorites listener error:", error);
        setIsFavorite(false);
      }
    );
  }, [uid, id, isMovie]);

  const stop = (e) => e?.stopPropagation?.();

  const requireLogin = () => {
    if (currentUser) return true;
    navigate("/login", { state: { from: location } });
    return false;
  };

  const toggleFavorite = async (e) => {
    stop(e);
    if (!item || !requireLogin()) return;
    try {
      if (isMovie) {
        await (isFavorite ? removeMovieFromFavorites : addMovieToFavorites)(uid, id);
      } else {
        await (isFavorite ? removeTvFromFavorites : addTvToFavorites)(uid, id);
      }
    } catch (error) {
      console.error("Error updating favorites:", error);
      showToast("Couldn't update your favorites. Please try again.", "error");
    }
  };

  const closeMenu = () => {
    setMenuOpen(false);
    onClose?.();
  };

  const toggleMenu = async (e) => {
    stop(e);
    if (!item || !requireLogin()) return;
    if (menuOpen) return closeMenu();

    setMenuOpen(true);
    onOpen?.();
    setLoadingPlaylists(true);
    try {
      setPlaylists(await getUserPlaylists(uid));
    } catch (error) {
      console.error("Failed to load playlists:", error);
      showToast("Couldn't load your playlists. Please try again.", "error");
      closeMenu();
    } finally {
      setLoadingPlaylists(false);
    }
  };

  const addToPlaylist = async (e, playlist) => {
    stop(e);
    // arrayUnion only skips exact duplicates, so check by type + id (B26)
    if (playlist.items?.some((it) => it.type === item.type && Number(it.id) === id)) {
      showToast(`Already in "${playlist.name}".`);
      closeMenu();
      return;
    }
    try {
      await addItemToPlaylist(uid, playlist.id, item);
      closeMenu();
      showToast(`Added to "${playlist.name}".`);
    } catch (error) {
      console.error("Error adding to playlist:", error);
      showToast("Couldn't add it to the playlist. Please try again.", "error");
    }
  };

  const openCreate = (e) => {
    stop(e);
    setMenuOpen(false); // stays "open" for onOpen/onClose purposes until the modal closes
    setCreateOpen(true);
  };

  const closeCreate = (e) => {
    stop(e);
    setCreateOpen(false);
    setNewName("");
    onClose?.();
  };

  const createPlaylist = async (e) => {
    e?.preventDefault?.();
    stop(e);
    const name = newName.trim();
    if (!name || saving) return;
    setSaving(true);
    try {
      await createPlaylistAndAddItem(uid, name, item);
      closeCreate();
      showToast(`Created "${name}" and added ${item.title}.`);
    } catch (error) {
      console.error("Error creating playlist:", error);
      showToast("Couldn't create the playlist. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  return {
    isFavorite,
    toggleFavorite,
    menuOpen,
    toggleMenu,
    closeMenu,
    playlists,
    loadingPlaylists,
    addToPlaylist,
    createOpen,
    openCreate,
    closeCreate,
    newName,
    setNewName,
    saving,
    createPlaylist,
  };
}
