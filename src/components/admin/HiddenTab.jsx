import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useToast } from "../../context/ToastContext";
import { useSiteConfig } from "../../context/SiteConfigContext";
import { saveSiteConfig } from "../../firebase/useFirestore";
import { useDebounce } from "../../hooks/useDebounce";
import { API_BASE_URL } from "../../constants/tmdbapicall";
import { tmdbJson, isAbort } from "../../utils/tmdbFetch";
import { titlePath } from "../../utils/slug";

/**
 * Admin panel › Hidden titles (F18): titles hidden site-wide (rows, hero, search, browse,
 * Continue watching); their watch page says "Not available". Stored in config/site.hidden.
 * Each Hide / Unhide saves at once.
 */
const poster = (p) => (p ? `https://image.tmdb.org/t/p/w92${p}` : `${import.meta.env.BASE_URL}no-movie.png`);

const HiddenTab = () => {
  const { hidden, isHidden, reload } = useSiteConfig();
  const { showToast } = useToast();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(null); // key being saved
  const debounced = useDebounce(query.trim(), 400);

  useEffect(() => {
    if (!debounced) return;
    const controller = new AbortController();
    tmdbJson(`${API_BASE_URL}/search/multi?query=${encodeURIComponent(debounced)}&include_adult=false&page=1`, { signal: controller.signal })
      .then((data) => setResults((data.results || []).filter((r) => r.media_type === "movie" || r.media_type === "tv").slice(0, 8)))
      .catch((error) => !isAbort(error) && console.error("Hidden titles search failed:", error));
    return () => controller.abort();
  }, [debounced]);

  const write = async (next, key, message) => {
    setBusy(key);
    try {
      await saveSiteConfig({ hidden: next });
      await reload();
      showToast(message);
    } catch (error) {
      console.error("Couldn't save hidden titles:", error);
      showToast("Couldn't save. Please try again.", "error");
    } finally {
      setBusy(null);
    }
  };

  const hide = (r) => {
    const title = r.title || r.name;
    const year = (r.release_date || r.first_air_date || "").slice(0, 4);
    write([...hidden, { type: r.media_type, id: r.id, title, year, poster_path: r.poster_path || null }], `${r.media_type}-${r.id}`, `"${title}" is hidden`);
  };
  const unhide = (h) =>
    write(hidden.filter((x) => !(x.type === h.type && Number(x.id) === Number(h.id))), `${h.type}-${h.id}`, `"${h.title}" is visible again`);

  return (
    <div className="adm-grid">
      <section className="adm-card">
        <h2 className="adm-card-title">Hide a title</h2>
        <input className="adm-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search movies and TV shows…" aria-label="Search titles to hide" />
        {debounced && results.length === 0 && <p className="adm-empty">No results.</p>}
        <ul className="adm-titles">
          {debounced && results.map((r) => {
            const key = `${r.media_type}-${r.id}`;
            const already = isHidden(r.media_type, r.id);
            return (
              <li key={key} className="adm-title-row">
                <img src={poster(r.poster_path)} alt="" loading="lazy" />
                <span className="adm-title-text">
                  <b>{r.title || r.name}</b>
                  <span>{r.media_type === "tv" ? "TV" : "Movie"} · {(r.release_date || r.first_air_date || "").slice(0, 4) || "—"}</span>
                </span>
                <button type="button" className={`adm-chip-btn ${already ? "" : "is-danger"}`} disabled={already || busy === key} onClick={() => hide(r)}>
                  {already ? "Hidden" : busy === key ? "…" : "Hide"}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="adm-card">
        <h2 className="adm-card-title">Hidden <i>{hidden.length}</i></h2>
        <p className="adm-hint">Hidden from home rows, the hero, search, browse and Continue watching. Opening one shows “Not available”.</p>
        {hidden.length === 0 ? (
          <p className="adm-empty">Nothing hidden.</p>
        ) : (
          <ul className="adm-titles">
            {hidden.map((h) => (
              <li key={`${h.type}-${h.id}`} className="adm-title-row">
                <img src={poster(h.poster_path)} alt="" loading="lazy" />
                <span className="adm-title-text">
                  <Link to={titlePath(h.type, h.title, h.id)}><b>{h.title}</b></Link>
                  <span>{h.type === "tv" ? "TV" : "Movie"}{h.year ? ` · ${h.year}` : ""}</span>
                </span>
                <button type="button" className="adm-chip-btn" disabled={busy === `${h.type}-${h.id}`} onClick={() => unhide(h)}>Unhide</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default HiddenTab;
