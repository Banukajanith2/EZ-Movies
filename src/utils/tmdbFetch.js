import { tmdbRequest } from "../constants/tmdbapicall";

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

/*
 * P5: in-memory response cache. Every GET through tmdbJson is kept for CACHE_TTL, keyed by the
 * full URL, so going Back, reopening a title, the genre lists, logos and the Account favorites
 * don't hit TMDB again. Memory only: a reload starts empty. Oldest entries go first past MAX_CACHED.
 * Treat returned objects as read-only (they are shared): copy before sorting or mutating.
 */
const CACHE_TTL = 15 * 60 * 1000;
const MAX_CACHED = 300;
const cache = new Map(); // url -> { time, data }

/**
 * fetch + JSON for a TMDB URL, answered from the prefetched parts or the cache when possible.
 * Throws on a non-OK response (and with an AbortError when `signal` aborts).
 */
export const tmdbJson = async (url, { signal } = {}) => {
  const key = pathKey(url);
  if (store.has(key)) return store.get(key);

  const hit = cache.get(url);
  if (hit && Date.now() - hit.time < CACHE_TTL) {
    cache.delete(url); // re-insert: Map order doubles as "least recently used first"
    cache.set(url, hit);
    return hit.data;
  }

  const [requestUrl, options] = tmdbRequest(url); // `url` stays the cache key, without the API key
  const response = await fetch(requestUrl, { ...options, signal });
  if (!response.ok) throw new Error(`TMDB ${response.status} for ${key}`);
  const data = await response.json();
  cache.set(url, { time: Date.now(), data });
  if (cache.size > MAX_CACHED) cache.delete(cache.keys().next().value);
  return data;
};

/** True for the error a fetch throws when its AbortController aborts. */
export const isAbort = (error) => error?.name === "AbortError";
