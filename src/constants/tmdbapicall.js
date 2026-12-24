export const API_BASE_URL = "https://api.themoviedb.org/3";

const TOKEN = import.meta.env.VITE_TMDB_API_KEY;

// The v4 read token (a JWT) carries the account's short v3 API key in its `aud` field.
// Both are public anyway: they ship in the site's JavaScript.
const readV3Key = (token) => {
  if (/^[0-9a-f]{32}$/.test(token || "")) return token;
  try {
    const { aud } = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return /^[0-9a-f]{32}$/.test(aud) ? aud : null;
  } catch {
    return null;
  }
};

const V3_KEY = readV3Key(TOKEN);

/**
 * fetch() arguments for a TMDB URL (A5). The key goes in the URL: an Authorization header makes the
 * browser send a CORS preflight before every new request. The header is only the fallback for a
 * token without a readable v3 key. Only tmdbJson() should use this.
 */
export const tmdbRequest = (url) => {
  if (!V3_KEY) return [url, { headers: { Authorization: `Bearer ${TOKEN}` } }];
  const withKey = new URL(url);
  withKey.searchParams.set("api_key", V3_KEY);
  return [withKey.toString(), {}];
};
