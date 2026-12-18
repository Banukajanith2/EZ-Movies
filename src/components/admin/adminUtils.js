import { useEffect, useState } from "react";
import { loadFirestore } from "../../firebase/firestore";

/** Shared helpers for the admin panel (F17/F18). */

// A full link to this site becomes an in-app path ("/tv/..."), so it opens without a reload
export function normaliseLink(raw) {
  const link = (raw || "").trim();
  if (!link) return "";
  const site = window.location.origin + import.meta.env.BASE_URL; // e.g. https://x.github.io/EZ-Movies/
  if (link.startsWith(site)) return "/" + link.slice(site.length);
  return link;
}

export const linkProblem = (link) =>
  !link || link.startsWith("/") || /^https?:\/\/\S+$/i.test(link)
    ? null
    : "Use a page path like /tv/breaking-bad-1396 or a full https:// link.";

export const fmtDate = (d) =>
  d ? d.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }) : "…";

export const fmtAgo = (d) => {
  if (!d) return "…";
  const s = Math.max(0, (Date.now() - d.getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 30 * 86400) return `${Math.floor(s / 86400)} d ago`;
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
};

const toDate = (v) => (v?.toDate ? v.toDate() : null);

/** Live newest-first list of a top-level collection ("announcements", "reports"). null while loading. */
export function useLiveCollection(name, enabled, max = 200) {
  const [rows, setRows] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    let unsubscribe = () => {};
    let cancelled = false;
    loadFirestore().then(({ fs, db }) => {
      if (cancelled) return;
      unsubscribe = fs.onSnapshot(
        fs.query(fs.collection(db, name), fs.orderBy("createdAt", "desc"), fs.limit(max)),
        (snap) =>
          setRows(
            snap.docs.map((d) => {
              const a = d.data({ serverTimestamps: "estimate" });
              // id = the document id; a stored `id` field (a report's TMDB id) stays available as tmdbId
              return { ...a, id: d.id, tmdbId: a.id, createdAt: toDate(a.createdAt), expiresAt: toDate(a.expiresAt) };
            })
          ),
        (error) => {
          console.error(`Admin ${name} listener error:`, error);
          setRows([]);
        }
      );
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [name, enabled, max]);
  return rows;
}
