import { fetchPublicDoc } from "./firestoreRest";

/**
 * config/site (F18) read through Firestore's REST API, so logged-out visitors don't download the
 * Firestore SDK (P4). The doc is public-read in firestore.rules; writes go through the SDK (admin only).
 */

/** The stored config, {} when the doc doesn't exist yet. Throws on network / server errors. */
export async function fetchSiteConfig() {
  return (await fetchPublicDoc("config/site")) || {};
}
