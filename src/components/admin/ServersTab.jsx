import { useRef, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { useSiteConfig } from "../../context/SiteConfigContext";
import { saveSiteConfig } from "../../firebase/useFirestore";
import { buildServer } from "../../constants/servers";
import { parseServers } from "./parseServers";

/**
 * Admin panel › Servers (F18): the streaming servers users see, stored in config/site.servers.
 * Edits are a local draft until Save. Placeholders: {id}, {season}, {episode}.
 * Test links open the embed for The Dark Knight (155) / Breaking Bad S1E1 (1396) in a new tab.
 * Owner: at most MAX_LIVE servers ON at one time; the list itself may hold up to MAX_TOTAL (rules cap it too),
 * the extras stay off. "Import from file" reads a .txt / .md list (parseServers) and shows the FULL list
 * (current servers + the new ones) with on/off switches. Current servers' names and URLs are never changed;
 * duplicates are skipped; new servers start on while live slots are free, else off. Not saved until Save.
 */
const MAX_LIVE = 16;
const MAX_TOTAL = 50;
const MAX_FILE = 200 * 1024;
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

  const liveFull = enabledCount >= MAX_LIVE;

  const update = (i, patch) => setDraft(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const move = (i, d) => {
    const next = [...rows];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setDraft(next);
  };
  const remove = (i) => setDraft(rows.filter((_, j) => j !== i));
  // New servers start on only while a live slot is free
  const add = () => rows.length < MAX_TOTAL && setDraft([...rows, { label: "", movie: "https://", tv: "https://", enabled: !liveFull }]);

  /* ── Import from a .txt / .md file: review the whole list, then apply ── */
  const fileRef = useRef(null);
  // { fileName, list: [{ label, movie, tv, enabled, isNew }], skipped, cut }: current servers first, new ones after
  const [imported, setImported] = useState(null);

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same file can be picked again
    if (!file) return;
    if (!/\.(txt|md|markdown)$/i.test(file.name)) return showToast("Pick a .txt or .md file.", "error");
    if (file.size > MAX_FILE) return showToast("That file is too big (max 200 KB).", "error");
    const items = parseServers(await file.text());
    if (!items.length) return showToast(`No server URLs found in ${file.name}.`, "error");

    const list = rows.map((r) => ({ ...r, isNew: false }));
    const labels = new Set(list.map((r) => r.label.trim().toLowerCase()));
    const movies = new Set(list.map((r) => r.movie.trim()).filter(Boolean));
    let live = list.filter((r) => r.enabled).length;
    let skipped = 0;
    let cut = 0;
    for (const it of items) {
      if (labels.has(it.label.toLowerCase()) || (it.movie && movies.has(it.movie))) { skipped++; continue; }
      if (list.length >= MAX_TOTAL) { cut++; continue; }
      const on = it.enabled && live < MAX_LIVE; // "(off)" in the file keeps it off
      if (on) live++;
      list.push({ label: it.label, movie: it.movie || "https://", tv: it.tv || "https://", enabled: on, isNew: true });
      labels.add(it.label.toLowerCase());
      if (it.movie) movies.add(it.movie);
    }
    if (!list.some((r) => r.isNew))
      return showToast(skipped ? `Every server in ${file.name} is already in the list.` : `The list is full (${MAX_TOTAL} servers): remove some first.`, "error");
    setImported({ fileName: file.name, list, skipped, cut });
  };

  const importLive = imported ? imported.list.filter((r) => r.enabled).length : 0;
  const toggleImported = (i, on) => {
    if (on && importLive >= MAX_LIVE) return;
    setImported({ ...imported, list: imported.list.map((r, j) => (j === i ? { ...r, enabled: on } : r)) });
  };
  const removeImported = (i) => {
    const list = imported.list.filter((_, j) => j !== i);
    if (!list.some((r) => r.isNew)) return setImported(null); // nothing new left to add
    setImported({ ...imported, list });
  };

  /* ── Export: the list as .txt, one "Name | Movie URL | TV URL" line each (the format Import reads) ── */
  const exportList = () => {
    const day = new Date().toISOString().slice(0, 10);
    const text = [
      `EZ Movies servers, exported ${day}. Format: Name | Movie URL | TV URL`,
      "Import this file in Admin > Servers to add these servers back.",
      "",
      ...rows.map((r) => `${r.label.trim()} | ${r.movie.trim()} | ${r.tv.trim()}${r.enabled ? "" : "   (off)"}`),
      "",
    ].join("\n");
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `ez-movies-servers-${day}.txt` });
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const applyImport = () => {
    const added = imported.list.filter((r) => r.isNew).length;
    // Current servers keep their names and URLs; only the on/off picked here applies
    setDraft(imported.list.map(({ label, movie, tv, enabled }) => ({ label, movie, tv, enabled })));
    showToast(`${added} server${added === 1 ? "" : "s"} added. Check them, then press Save.`);
    setImported(null);
  };

  const save = async () => {
    if (Object.keys(problems).length || !enabledCount || enabledCount > MAX_LIVE) return;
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
          <span className={liveFull ? "adm-live-full" : ""}><b>{enabledCount}</b>/{MAX_LIVE} on</span> · {rows.length} in the list. Users try the ones that are on, in this order. Use <code>{"{id}"}</code>,{" "}
          <code>{"{season}"}</code> and <code>{"{episode}"}</code> in the URLs.
        </p>
        <div className="adm-actions">
          <input ref={fileRef} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" className="sr-only" onChange={onFile} tabIndex={-1} aria-hidden="true" />
          <button type="button" className="adm-chip-btn" onClick={() => fileRef.current?.click()} title="Read servers from a .txt or .md file">
            ⬆ Import from file
          </button>
          <button type="button" className="adm-chip-btn" onClick={exportList} disabled={!rows.length} title="Download the list as a .txt file you can import later">
            ⬇ Export as .txt
          </button>
          <button type="button" className="adm-chip-btn" onClick={add} disabled={rows.length >= MAX_TOTAL}>+ Add server</button>
        </div>
      </div>

      {imported && (
        <div className="adm-import">
          <div className="adm-card-head">
            <h3 className="adm-import-title">
              {imported.list.filter((r) => r.isNew).length} new server{imported.list.filter((r) => r.isNew).length === 1 ? "" : "s"} from{" "}
              <b>{imported.fileName}</b>
            </h3>
            <span className={`adm-hint ${importLive >= MAX_LIVE ? "adm-live-full" : ""}`}>
              <b>{importLive}</b>/{MAX_LIVE} on · current servers&apos; names and URLs stay as they are
            </span>
          </div>
          <ul className="adm-import-list">
            {imported.list.map((r, i) => (
              <li key={i} className={`${r.isNew ? "is-new" : ""} ${r.enabled ? "" : "is-off"}`}>
                <div className="adm-import-row">
                  <span className="adm-server-num">{i + 1}</span>
                  <span className="adm-import-text">
                    <b>
                      {r.label}
                      {r.isNew && <span className="adm-badge adm-badge-new">New</span>}
                      {r.isNew && (!/\{id\}/.test(r.movie) || !/\{id\}/.test(r.tv)) && (
                        <span className="adm-badge is-important">{!/\{id\}/.test(r.movie) ? "No movie URL" : "No TV URL"}</span>
                      )}
                    </b>
                    <span className="adm-mono">{r.movie}</span>
                  </span>
                  <label className="adm-switch" title={!r.enabled && importLive >= MAX_LIVE ? `${MAX_LIVE} servers are on: turn one off first` : undefined}>
                    <input type="checkbox" checked={r.enabled} disabled={!r.enabled && importLive >= MAX_LIVE} onChange={(e) => toggleImported(i, e.target.checked)} />
                    <span className="adm-switch-track" />
                    <span className="adm-switch-label">{r.enabled ? "On" : "Off"}</span>
                  </label>
                  <button type="button" className="adm-del" onClick={() => removeImported(i)}>Remove</button>
                </div>
              </li>
            ))}
          </ul>
          <div className="adm-import-foot">
            <span className="adm-hint">
              {imported.skipped > 0 && `${imported.skipped} already in the list, skipped. `}
              {imported.cut > 0 && `${imported.cut} didn't fit (max ${MAX_TOTAL} servers). `}
              Nothing is saved until you press Save.
            </span>
            <button type="button" className="adm-chip-btn" onClick={() => setImported(null)}>Cancel</button>
            <button type="button" className="adm-send" onClick={applyImport}>Add to list</button>
          </div>
        </div>
      )}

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
                <label className="adm-switch" title={r.enabled ? "On: users see this server" : liveFull ? `${MAX_LIVE} servers are on: turn one off first` : "Off: hidden from users"}>
                  <input type="checkbox" checked={r.enabled} disabled={!r.enabled && liveFull} onChange={(e) => update(i, { enabled: e.target.checked })} />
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
              : enabledCount > MAX_LIVE
                ? `Only ${MAX_LIVE} servers can be on at once: turn ${enabledCount - MAX_LIVE} off`
              : dirty
                ? "Unsaved changes"
                : "All changes saved in Firestore"}
        </span>
        {dirty && (
          <>
            <button type="button" className="adm-chip-btn" onClick={() => setDraft(null)}>Discard</button>
            <button type="button" className="adm-send" onClick={save} disabled={saving || !enabledCount || enabledCount > MAX_LIVE || Object.keys(problems).length > 0}>
              {saving ? "Saving…" : "Save servers"}
            </button>
          </>
        )}
      </div>
    </section>
  );
};

export default ServersTab;
