import { API_OPTIONS } from "../constants/tmdbapicall";

/**
 * P3: watch pages fetch details with `append_to_response`, so one request also brings
 * videos, external ids, credits, reviews, providers, images and recommendations.
 * `seedAppended` stores those parts by their own endpoint path, and `tmdbJson` serves a
 * stored part instead of requesting it again. Components keep calling `tmdbJson` with
 * their normal URL, so they still work on pages that didn't prefetch.
 */
export const APPEND_PARTS = [
  "videos",
  "external_ids",
  "credits",
  "reviews",
  "watch/providers",
  "images",
  "recommendations",
];

/** Query string for the details request (images need the language filter). */
export const APPEND_QUERY = `append_to_response=${APPEND_PARTS.join(",")}&include_image_language=en,null`;

const MAX_ENTRIES = 400; // ~55 titles; plenty for one visit
const store = new Map(); // "movie/1402/credits" -> response JSON

const pathKey = (url) => new URL(url).pathname.replace(/^\/3\//, "");

export const seedAppended = (type, id, details) => {
  if (store.size > MAX_ENTRIES) store.clear();
  for (const part of APPEND_PARTS) {
    if (details?.[part] !== undefined) store.set(`${type}/${id}/${part}`, details[part]);
  }
};

/** fetch + JSON for a TMDB URL, answered from the prefetched parts when possible. */
export const tmdbJson = async (url, init = {}) => {
  const key = pathKey(url);
  if (store.has(key)) return store.get(key);
  const response = await fetch(url, { ...API_OPTIONS, ...init });
  if (!response.ok) throw new Error(`TMDB ${response.status} for ${key}`);
  return response.json();
};
