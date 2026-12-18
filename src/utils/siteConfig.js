import { app } from "../firebase/config";

/**
 * config/site (F18) read through Firestore's REST API, so logged-out visitors don't download the
 * Firestore SDK (P4). The doc is public-read in firestore.rules; writes go through the SDK (admin only).
 */
const { projectId, apiKey } = app.options;
const URL = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents/config/site?key=${apiKey}`;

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

/** The stored config, {} when the doc doesn't exist yet. Throws on network / server errors. */
export async function fetchSiteConfig() {
  const res = await fetch(URL, { cache: "no-store" });
  if (res.status === 404) return {};
  if (!res.ok) throw new Error(`config/site: HTTP ${res.status}`);
  return decodeFields((await res.json()).fields);
}
