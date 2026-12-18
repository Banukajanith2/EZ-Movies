import { app } from "../firebase/config";

/**
 * Read-only access to PUBLIC Firestore docs through the REST API, so logged-out visitors don't
 * download the Firestore SDK (P4). Used for config/site (F18) and sharedPlaylists/{id} (F22).
 * The request is unauthenticated: only docs the rules make public-read can be fetched.
 */
const { projectId, apiKey } = app.options;
const BASE = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;

// Firestore REST value -> plain JS
function decode(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return v.doubleValue;
  if ("booleanValue" in v) return v.booleanValue;
  if ("nullValue" in v) return null;
  if ("timestampValue" in v) return v.timestampValue;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decode);
  if ("mapValue" in v) return decodeFields(v.mapValue.fields);
  return null;
}
const decodeFields = (fields = {}) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, decode(v)]));

/**
 * The doc at `path` (e.g. "config/site") as a plain object, or null when it doesn't exist (404).
 * Throws on network / server errors, and on 403 (rules or API key refused: not the same as "gone").
 */
export async function fetchPublicDoc(path, { signal } = {}) {
  const res = await fetch(`${BASE}/${path}?key=${apiKey}`, { cache: "no-store", signal });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return decodeFields((await res.json()).fields);
}
