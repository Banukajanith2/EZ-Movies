import { useMemo, useState } from "react";
import MovieCard from "./MovieCard";
import TvCard from "./TvCard";
import { useToast } from "../context/ToastContext";
import {
  deletePlaylist,
  removeItemFromPlaylist,
  renamePlaylist,
  sharePlaylist,
  unsharePlaylist,
  sharedPlaylistUrl,
} from "../firebase/useFirestore";
import { isMovieItem, adaptStoredMediaItem } from "../utils/mediaAdapter";

/** A movie and a TV show can share a TMDB id, so the type is part of the identity */
const itemKey = (item) => `${isMovieItem(item) ? "movie" : "tv"}-${item.id}`;

const NAME_MAX = 80; // same cap as firestore.rules

/**
 * One playlist, opened inline on the Account page. The parent (Account) owns the data:
 * `onItemsChange(updater)` for the items, `onPatch(fields)` for name / shareId (F22).
 */
const PlaylistPage = ({ playlist, userId, onBack, onPlaylistDeleted, onItemsChange, onPatch, onReload }) => {
  const { showToast } = useToast();

  // Newest additions first
  const items = useMemo(() => [...(playlist?.items || [])].reverse(), [playlist]);

  // ── Rename (F22) ──
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [savingName, setSavingName] = useState(false);

  const startRename = () => {
    setDraftName(playlist.name);
    setEditing(true);
  };

  const saveRename = async (e) => {
    e?.preventDefault();
    const name = draftName.trim().slice(0, NAME_MAX);
    if (!name || name === playlist.name) return setEditing(false);
    setSavingName(true);
    try {
      await renamePlaylist(userId, playlist.id, name);
      onPatch?.({ name });
      setEditing(false);
      showToast("Playlist renamed.");
    } catch (error) {
      console.error("Error renaming playlist:", error);
      showToast("Couldn't rename the playlist. Please try again.", "error");
    } finally {
      setSavingName(false);
    }
  };

  // ── Share (F22) ──
  const [sharing, setSharing] = useState(false); // a share / unshare request is running
  const shareUrl = playlist.shareId ? sharedPlaylistUrl(playlist.shareId) : null;

  const handleShare = async () => {
    setSharing(true);
    try {
      const shareId = await sharePlaylist(userId, playlist);
      onPatch?.({ shareId });
      // The browser may refuse the copy here (window not focused, or Safari after the await): sharing still worked
      const copied = await copyLink(sharedPlaylistUrl(shareId), "Sharing on. Link copied.", false);
      if (!copied) showToast("Sharing on. Use Copy link below to copy it.");
    } catch (error) {
      console.error("Error sharing playlist:", error);
      showToast("Couldn't share the playlist. Please try again.", "error");
    } finally {
      setSharing(false);
    }
  };

  const handleUnshare = async () => {
    if (!window.confirm("Stop sharing? The link will stop working for everyone who has it.")) return;
    setSharing(true);
    try {
      await unsharePlaylist(userId, playlist);
      onPatch?.({ shareId: null });
      showToast("Sharing turned off.");
    } catch (error) {
      console.error("Error unsharing playlist:", error);
      showToast("Couldn't turn sharing off. Please try again.", "error");
    } finally {
      setSharing(false);
    }
  };

  /** Copies the link; returns whether it worked. `reportError` false = the caller handles a failure. */
  const copyLink = async (url = shareUrl, message = "Link copied.", reportError = true) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast(message);
      return true;
    } catch {
      if (reportError) showToast("Couldn't copy. Select the link and copy it yourself.", "error");
      return false;
    }
  };

  // ── Delete / remove ──
  const handleDeletePlaylist = async () => {
    if (!userId) return showToast("User reference missing.", "error");
    const note = playlist.shareId ? " Its share link will stop working too." : "";
    if (!window.confirm(`Delete the playlist "${playlist.name}"?${note}`)) return;

    try {
      await deletePlaylist(userId, playlist.id);
      if (onPlaylistDeleted) onPlaylistDeleted(playlist.id);
      else onBack();
    } catch (error) {
      console.error("Error deleting playlist document:", error);
      showToast("Failed to delete the playlist. Please try again.", "error");
    }
  };

  const handleRemoveItem = async (itemToRemove) => {
    if (!userId) return showToast("User reference missing.", "error");

    // Optimistic: update the shared playlist state right away. Matching by reference
    // mirrors arrayRemove, which removes exactly the stored object (not every item
    // that happens to share its id).
    onItemsChange?.((prevItems) => prevItems.filter((item) => item !== itemToRemove));

    try {
      await removeItemFromPlaylist(userId, playlist.id, itemToRemove);
    } catch (error) {
      console.error("Error removing item from playlist array:", error);
      showToast("Couldn't remove that item. Please try again.", "error");
      // Reload from Firestore so the UI matches what's actually stored
      onReload?.();
    }
  };

  // Firestore timestamp (or fallback string) -> readable date
  const displayDate = playlist?.createdAt?.seconds
    ? new Date(playlist.createdAt.seconds * 1000).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : null;

  return (
    <div className="w-full animate-fadeIn pb-4">
      {/* ─── Header: back, name (rename), meta, actions ─── */}
      <div className="pl-head">
        <button type="button" onClick={onBack} className="pl-back" title="Back to playlists" aria-label="Back to playlists">
          <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
          </svg>
        </button>

        <div className="pl-head-text">
          {editing ? (
            <form className="pl-rename" onSubmit={saveRename}>
              <input
                className="acc-input pl-rename-input"
                value={draftName}
                maxLength={NAME_MAX}
                autoFocus
                aria-label="Playlist name"
                onChange={(e) => setDraftName(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && setEditing(false)}
                disabled={savingName}
              />
              <button type="submit" className="acc-btn acc-btn-primary" disabled={savingName || !draftName.trim()}>
                {savingName ? "Saving…" : "Save"}
              </button>
              <button type="button" className="acc-btn pl-btn" onClick={() => setEditing(false)} disabled={savingName}>
                Cancel
              </button>
            </form>
          ) : (
            <div className="pl-title-row">
              <h2 className="pl-title">{playlist.name}</h2>
              <button type="button" className="pl-icon-btn" onClick={startRename} title="Rename playlist" aria-label="Rename playlist">
                <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125" />
                </svg>
              </button>
            </div>
          )}
          <p className="pl-meta">
            {items.length} {items.length === 1 ? "title" : "titles"}
            {displayDate && <> <span aria-hidden="true">·</span> Created {displayDate}</>}
            {playlist.shareId && <> <span aria-hidden="true">·</span> <span className="pl-shared-tag">Shared</span></>}
          </p>
        </div>

        <div className="pl-actions">
          {!playlist.shareId && (
            <button type="button" className="acc-btn acc-btn-primary" onClick={handleShare} disabled={sharing}>
              <ShareIcon />
              {sharing ? "Sharing…" : "Share"}
            </button>
          )}
          <button type="button" className="acc-btn acc-btn-danger" onClick={handleDeletePlaylist}>
            Delete
          </button>
        </div>
      </div>

      {/* ─── Share panel (only while shared) ─── */}
      {shareUrl && (
        <div className="pl-share">
          <div className="pl-share-text">
            <p className="pl-share-title"><ShareIcon /> Anyone with this link can view this playlist</p>
            <p className="pl-share-sub">They see its titles and your display name, nothing else. Changes you make show up for them.</p>
          </div>
          <div className="pl-share-row">
            <input className="acc-input pl-share-input" value={shareUrl} readOnly onFocus={(e) => e.target.select()} aria-label="Share link" />
            <button type="button" className="acc-btn acc-btn-primary" onClick={() => copyLink()}>
              Copy link
            </button>
            <a className="acc-btn pl-btn" href={shareUrl} target="_blank" rel="noopener noreferrer">
              Open
            </a>
            <button type="button" className="acc-btn pl-btn pl-btn-stop" onClick={handleUnshare} disabled={sharing}>
              {sharing ? "Stopping…" : "Stop sharing"}
            </button>
          </div>
        </div>
      )}

      {/* ─── Titles ─── */}
      {items.length === 0 ? (
        <div className="acc-empty">
          <span className="acc-empty-icon" aria-hidden="true">🎞️</span>
          <p className="acc-empty-title">This playlist is empty</p>
          <p className="acc-empty-text">Use the + button on any movie or show to add it here.</p>
        </div>
      ) : (
        <div className="acc-grid">
          {items.map((item, index) => {
            const adaptedItem = adaptStoredMediaItem(item);
            return (
              <div key={`${itemKey(item)}-${index}`} className="pl-item flex flex-col gap-2 h-full justify-between">
                <div>
                  {isMovieItem(item) ? <MovieCard movie={adaptedItem} /> : <TvCard tvShow={adaptedItem} />}
                </div>
                <button type="button" onClick={() => handleRemoveItem(item)} className="pl-remove">
                  Remove
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const ShareIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="h-4 w-4 shrink-0" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 0 1 1.242 7.244l-4.5 4.5a4.5 4.5 0 0 1-6.364-6.364l1.757-1.757m13.35-.622 1.757-1.757a4.5 4.5 0 0 0-6.364-6.364l-4.5 4.5a4.5 4.5 0 0 0 1.242 7.244" />
  </svg>
);

export default PlaylistPage;
