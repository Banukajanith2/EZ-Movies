import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

const PlusIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" className="w-3.5 h-3.5">
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4.5v15m7.5-7.5h-15" />
  </svg>
);

/**
 * The "+" dropdown: make a new playlist, or pick an existing one.
 * `actions` comes from useMediaActions(); `className` positions the menu (it is `absolute`).
 */
export const PlaylistMenu = ({ actions, className = "" }) => {
  const { menuOpen, closeMenu, playlists, loadingPlaylists } = actions;
  const menuRef = useRef(null);

  // In a slider the click-away layer only covers the row (Swiper's transform traps it), so listen on the page too
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e) => {
      if (!menuRef.current?.parentElement.contains(e.target)) closeMenu();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menuOpen, closeMenu]);

  if (!menuOpen) return null;

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={(e) => { e.stopPropagation(); actions.closeMenu(); }} />
      <div ref={menuRef} className={`ui-menu absolute ${className}`} onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={actions.openCreate} className="ui-menu-new">
          <PlusIcon />
          Make a new playlist
        </button>

        {playlists.length > 0 && <div className="ui-menu-divider" />}

        <div className="ui-menu-scroll custom-scrollbar">
          {loadingPlaylists ? (
            <p className="ui-menu-empty">Loading lists...</p>
          ) : playlists.length === 0 ? (
            <p className="ui-menu-empty">No playlists yet</p>
          ) : (
            playlists.map((list) => (
              <button
                type="button"
                key={list.id}
                onClick={(e) => actions.addToPlaylist(e, list)}
                className="ui-menu-item"
              >
                {list.name}
              </button>
            ))
          )}
        </div>
      </div>
    </>
  );
};

/**
 * "Create New Playlist" dialog, portaled to <body> so Swiper/overflow containers can't clip it.
 * Enter submits.
 */
export const CreatePlaylistModal = ({ actions, itemLabel = "item", placeholder = "e.g., Friday Night Thrillers" }) => {
  if (!actions.createOpen) return null;

  return createPortal(
    <div className="ui-modal-backdrop" onClick={actions.closeCreate}>
      <form className="ui-modal" onClick={(e) => e.stopPropagation()} onSubmit={actions.createPlaylist}>
        <h3>Create New Playlist</h3>
        <p>Enter a name for your playlist. This {itemLabel} will be added automatically.</p>

        <input
          type="text"
          autoFocus
          value={actions.newName}
          onChange={(e) => actions.setNewName(e.target.value)}
          placeholder={placeholder}
          className="ui-modal-input"
          maxLength={80}
        />

        <div className="flex justify-end gap-2">
          <button type="button" onClick={actions.closeCreate} className="ui-btn-secondary">
            Cancel
          </button>
          <button type="submit" disabled={!actions.newName.trim() || actions.saving} className="ui-btn-primary">
            {actions.saving ? "Creating..." : "Create"}
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
};
