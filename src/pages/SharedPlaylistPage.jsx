import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import MovieCard from "../components/MovieCard";
import TvCard from "../components/TvCard";
import { MovieCardSkeletonGrid } from "../components/MovieCardSkeleton";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { usePageReady } from "../hooks/usePageReady";
import { usePageMeta } from "../hooks/usePageMeta";
import { fetchPublicDoc } from "../utils/firestoreRest";
import { isMovieItem, adaptStoredMediaItem } from "../utils/mediaAdapter";
import { createPlaylistWithItems } from "../firebase/useFirestore";
import { imageUrl } from "../utils/tmdbImage";

/**
 * /playlist/:shareId (F22): a shared playlist, read-only. Anyone with the link can open it (also
 * logged out: read through the REST API, no Firestore SDK). Signed-in viewers can save a copy into
 * their own playlists; logged-out viewers are sent to /login first and come back here.
 */

// Only the fields a playlist item may hold (the copy is written into the viewer's account)
const cleanItem = (it) => ({
  id: Number(it.id),
  type: it.type === "tv" ? "tv" : "movie",
  title: String(it.title || it.name || "").slice(0, 300),
  poster_path: it.poster_path || null,
  year: it.year ?? null,
  rating: it.rating ?? null,
  language: it.language ?? null,
});

const SharedPlaylistPage = () => {
  const { shareId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { currentUser } = useAuth();
  const { showToast } = useToast();

  // status: loading | ready | missing | error
  const [state, setState] = useState({ status: "loading", playlist: null });
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchPublicDoc(`sharedPlaylists/${encodeURIComponent(shareId)}`, { signal: controller.signal })
      .then((doc) => {
        if (controller.signal.aborted) return;
        setState(doc ? { status: "ready", playlist: doc } : { status: "missing", playlist: null });
      })
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error("Couldn't load the shared playlist:", error);
        setState({ status: "error", playlist: null });
      });
    return () => controller.abort();
  }, [shareId, attempt]);

  const { status, playlist } = state;
  usePageReady(status !== "loading");
  usePageMeta({ title: playlist ? `${playlist.name} · Shared playlist` : "Shared playlist" });

  // Newest additions first, like the owner's own view
  const items = useMemo(
    () => [...(playlist?.items || [])].filter((it) => it && it.id != null).reverse(),
    [playlist]
  );
  const backdrop = items.find((it) => it.poster_path)?.poster_path;
  const isOwner = !!currentUser && playlist?.ownerUid === currentUser.uid;

  const handleSave = async () => {
    if (!currentUser) {
      navigate("/login", { state: { from: location } });
      return;
    }
    setSaving(true);
    try {
      // Stored in the original order (the view above is reversed)
      const copy = (playlist.items || []).filter((it) => it && it.id != null).map(cleanItem).slice(0, 500);
      await createPlaylistWithItems(currentUser.uid, String(playlist.name).slice(0, 80), copy);
      setSaved(true);
      showToast(`Saved "${playlist.name}" to your playlists.`);
    } catch (error) {
      console.error("Couldn't save a copy of the playlist:", error);
      showToast("Couldn't save the playlist. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  const updated = playlist?.updatedAt
    ? new Date(playlist.updatedAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
    : null;

  return (
    <div className="bg-brand-bg text-brand-text min-h-screen transition-colors duration-300">
      <Navbar />
      <div className="acc-page page-body">
        {status === "loading" ? (
          <section className="acc-panel">
            <div className="spl-skel-head" aria-hidden="true" />
            <div className="acc-grid"><MovieCardSkeletonGrid count={6} /></div>
          </section>
        ) : status !== "ready" ? (
          <section className="acc-panel">
            <div className="acc-empty">
              <span className="acc-empty-icon" aria-hidden="true">{status === "missing" ? "🔗" : "⚠️"}</span>
              <p className="acc-empty-title">
                {status === "missing" ? "This playlist isn't shared any more" : "Couldn't load this playlist"}
              </p>
              <p className="acc-empty-text">
                {status === "missing"
                  ? "The owner stopped sharing it or deleted it, or the link is incomplete."
                  : "Check your connection and try again."}
              </p>
              {status === "missing" ? (
                <button type="button" className="acc-btn acc-btn-primary" onClick={() => navigate("/")}>
                  Go to home
                </button>
              ) : (
                <button type="button" className="acc-btn acc-btn-primary" onClick={() => { setState({ status: "loading", playlist: null }); setAttempt((n) => n + 1); }}>
                  Try again
                </button>
              )}
            </div>
          </section>
        ) : (
          <>
            {/* ── Header banner ── */}
            <section className="acc-hero">
              <div className="acc-hero-bg" aria-hidden="true">
                {backdrop && <img src={imageUrl(backdrop, 342)} alt="" />}
              </div>
              <div className="acc-hero-body spl-hero-body">
                <div className="acc-hero-text">
                  <p className="acc-kicker">Shared playlist</p>
                  <h1 className="acc-name spl-name">{playlist.name}</h1>
                  <div className="acc-chips">
                    {playlist.ownerName && (
                      <span className="acc-chip"><span aria-hidden="true">👤</span>Shared by {playlist.ownerName}</span>
                    )}
                    <span className="acc-chip"><span aria-hidden="true">🎞️</span>{items.length} {items.length === 1 ? "title" : "titles"}</span>
                    {updated && <span className="acc-chip"><span aria-hidden="true">🕒</span>Updated {updated}</span>}
                  </div>
                </div>
                <div className="spl-hero-action">
                  {isOwner ? (
                    <button type="button" className="acc-btn acc-btn-primary" onClick={() => navigate("/account?tab=playlists")}>
                      This is yours · Edit in My account
                    </button>
                  ) : saved ? (
                    <button type="button" className="acc-btn acc-btn-primary" onClick={() => navigate("/account?tab=playlists")}>
                      ✓ Saved · Open my playlists
                    </button>
                  ) : (
                    <button type="button" className="acc-btn acc-btn-primary" onClick={handleSave} disabled={saving || !items.length}>
                      {saving ? "Saving…" : currentUser ? "Save to my playlists" : "Log in to save a copy"}
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* ── Titles ── */}
            <section className="acc-panel">
              {items.length === 0 ? (
                <div className="acc-empty">
                  <span className="acc-empty-icon" aria-hidden="true">🎞️</span>
                  <p className="acc-empty-title">This playlist is empty</p>
                  <p className="acc-empty-text">Nothing has been added to it yet.</p>
                </div>
              ) : (
                <div className="acc-grid">
                  {items.map((item, index) => {
                    const adapted = adaptStoredMediaItem(item);
                    return isMovieItem(item) ? (
                      <MovieCard key={`movie-${item.id}-${index}`} movie={adapted} />
                    ) : (
                      <TvCard key={`tv-${item.id}-${index}`} tvShow={adapted} />
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </div>
      <div className="acc-footer">
        <Footer minimal />
      </div>
    </div>
  );
};

export default SharedPlaylistPage;
