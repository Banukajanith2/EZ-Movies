import { useState } from "react";
import { useToast } from "../../context/ToastContext";
import { useSiteConfig } from "../../context/SiteConfigContext";
import { saveSiteConfig } from "../../firebase/useFirestore";
import { buildServer } from "../../constants/servers";

/**
 * Admin panel › Servers (F18): the streaming servers users see, stored in config/site.servers.
 * Edits are a local draft until Save. Placeholders: {id}, {season}, {episode}.
 * Test links open the embed for The Dark Knight (155) / Breaking Bad S1E1 (1396) in a new tab.
 */
const MAX = 50;
const strip = ({ label, movie, tv, enabled }) => ({ label, movie, tv, enabled: enabled !== false });
const same = (a, b) => JSON.stringify(a.map(strip)) === JSON.stringify(b.map(strip));

function problemsOf(rows) {
  const out = {};
  const labels = new Set();
  rows.forEach((r, i) => {
    const p = [];
    const label = r.label.trim();
    if (!label) p.push("Name is empty.");
    else if (labels.has(label.toLowerCase())) p.push("Two servers have this name.");
    labels.add(label.toLowerCase());
    if (!/^https:\/\/\S+$/.test(r.movie) || !r.movie.includes("{id}")) p.push("Movie URL must start with https:// and contain {id}.");
    if (!/^https:\/\/\S+$/.test(r.tv) || !r.tv.includes("{id}")) p.push("TV URL must start with https:// and contain {id}.");
    if (p.length) out[i] = p;
  });
  return out;
}

const Arrow = ({ up }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={2.5} stroke="currentColor" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" d={up ? "m4.5 15.75 7.5-7.5 7.5 7.5" : "m19.5 8.25-7.5 7.5-7.5-7.5"} />
  </svg>
);

const ServersTab = () => {
  const { serverTemplates, reload, loadError, ready } = useSiteConfig();
  const { showToast } = useToast();
  const saved = serverTemplates.map(strip); // the list lives only in Firestore (owner, F18)
  const [draft, setDraft] = useState(null); // null = no edits yet (show what's saved)
  const [saving, setSaving] = useState(false);
  const rows = draft || saved;
  // Saving is offered while nothing is stored in Firestore yet, even without edits
  const dirty = !!draft && !same(draft, saved);
  const problems = problemsOf(rows);
  const enabledCount = rows.filter((r) => r.enabled).length;

  const update = (i, patch) => setDraft(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i, d) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setDraft(next);
  };
  const remove = (i) => setDraft(rows.filter((_, j) => j !== i));
  const add = () => setDraft([...rows, { label: "", movie: "https://", tv: "https://", enabled: true }]);

  const save = async () => {
    if (Object.keys(problems).length || !enabledCount) return;
    setSaving(true);
    try {
      await saveSiteConfig({ servers: rows.map((r) => ({ ...strip(r), label: r.label.trim(), movie: r.movie.trim(), tv: r.tv.trim() })) });
      await reload();
      setDraft(null);
      showToast("Servers saved. Visitors get them on their next page load.");
    } catch (error) {
      console.error("Couldn't save servers:", error);
      showToast("Couldn't save the servers. Please try again.", "error");
    } finally {
      setSaving(false);
    }
  };

  // Never offer the editor without the saved list: saving an empty draft would wipe the servers for everyone
  if (!ready) return <section className="adm-card"><p className="adm-empty">Loading servers…</p></section>;
  if (loadError)
    return (
      <section className="adm-card">
        <p className="adm-error">Couldn&apos;t read the servers from Firestore, so editing is off to keep the saved list safe.</p>
        <div className="adm-actions">
          <button type="button" className="adm-chip-btn" onClick={reload}>Try again</button>
        </div>
      </section>
    );

  return (
    <section className="adm-card">
      <div className="adm-card-head">
        <p className="adm-hint">
          <b>{enabledCount}</b> of {rows.length} servers on. Users try them in this order. Use <code>{"{id}"}</code>,{" "}
          <code>{"{season}"}</code> and <code>{"{episode}"}</code> in the URLs.
        </p>
        <div className="adm-actions">
          <button type="button" className="adm-chip-btn" onClick={add} disabled={rows.length >= MAX}>+ Add server</button>
        </div>
      </div>

      <ul className="adm-servers">
        {rows.map((r, i) => (
          <li key={i} className={`adm-server ${r.enabled ? "" : "is-off"} ${problems[i] ? "has-problem" : ""}`}>
            <div className="adm-server-side">
              <span className="adm-server-num">{i + 1}</span>
              <button type="button" className="adm-icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up"><Arrow up /></button>
              <button type="button" className="adm-icon-btn" onClick={() => move(i, 1)} disabled={i === rows.length - 1} aria-label="Move down"><Arrow /></button>
            </div>
            <div className="adm-server-main">
              <div className="adm-server-top">
                <input className="adm-input adm-server-name" value={r.label} maxLength={40} onChange={(e) => update(i, { label: e.target.value })} placeholder="Server name" aria-label="Server name" />
                <label className="adm-switch" title={r.enabled ? "On: users see this server" : "Off: hidden from users"}>
                  <input type="checkbox" checked={r.enabled} onChange={(e) => update(i, { enabled: e.target.checked })} />
                  <span className="adm-switch-track" />
                  <span className="adm-switch-label">{r.enabled ? "On" : "Off"}</span>
                </label>
                <button type="button" className="adm-del" onClick={() => remove(i)}>Remove</button>
              </div>
              {[
                ["movie", "Movie", () => buildServer(r).movie(155)],
                ["tv", "TV", () => buildServer(r).tv(1396, 1, 1)],
              ].map(([key, label, sample]) => (
                <div key={key} className="adm-server-url">
                  <span className="adm-server-url-label">{label}</span>
                  <input className="adm-input adm-mono" value={r[key]} onChange={(e) => update(i, { [key]: e.target.value })} aria-label={`${label} URL`} spellCheck={false} />
                  <a className="adm-chip-btn" href={/^https:\/\//.test(r[key]) ? sample() : undefined} target="_blank" rel="noopener noreferrer" title="Open a sample embed in a new tab">
                    Test
                  </a>
                </div>
              ))}
              {problems[i] && <p className="adm-error">{problems[i].join(" ")}</p>}
            </div>
          </li>
        ))}
      </ul>

      <div className={`adm-savebar ${dirty ? "is-dirty" : ""}`}>
        <span>
          {!rows.length
            ? "No servers yet: add one. Visitors see “No sources available” until you do."
            : !enabledCount
              ? "Turn at least one server on"
              : dirty
                ? "Unsaved changes"
                : "All changes saved in Firestore"}
        </span>
        {dirty && (
          <>
            <button type="button" className="adm-chip-btn" onClick={() => setDraft(null)}>Discard</button>
            <button type="button" className="adm-send" onClick={save} disabled={saving || !enabledCount || Object.keys(problems).length > 0}>
              {saving ? "Saving…" : "Save servers"}
            </button>
          </>
        )}
      </div>
    </section>
  );
};

export default ServersTab;
