export const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "es", label: "Spanish" },
  { code: "fr", label: "French" },
  { code: "de", label: "German" },
  { code: "it", label: "Italian" },
  { code: "pt", label: "Portuguese" },
  { code: "ja", label: "Japanese" },
  { code: "ko", label: "Korean" },
  { code: "zh", label: "Chinese" },
  { code: "hi", label: "Hindi" },
  { code: "ar", label: "Arabic" },
  { code: "ru", label: "Russian" },
  { code: "tr", label: "Turkish" },
  { code: "pl", label: "Polish" },
  { code: "nl", label: "Dutch" },
  { code: "sv", label: "Swedish" },
  { code: "th", label: "Thai" },
  { code: "id", label: "Indonesian" },
  { code: "vi", label: "Vietnamese" },
  { code: "fa", label: "Persian" },
];

export const RATINGS = [
  { value: "", label: "All" },
  { value: "1", label: "1+" },
  { value: "2", label: "2+" },
  { value: "3", label: "3+" },
  { value: "4", label: "4+" },
  { value: "5", label: "5+" },
  { value: "6", label: "6+" },
  { value: "7", label: "7+" },
  { value: "8", label: "8+" },
  { value: "9", label: "9+" },
];

/**
 * Release-year ranges, built from today's date so they never go stale:
 *   This year (e.g. 2026) · rest of the current decade (2020–2025) · earlier decades · Before 1990.
 * On 1 Jan the list rolls over by itself. In a decade's first year (2030) the
 * "rest of decade" bucket is skipped and 2020–2029 becomes a normal decade.
 *
 * `value` is the range itself ("2026", "2020-2025", "before-1990"), and that's what
 * goes in the URL (?year=2020-2025), so old links keep working after the list changes.
 */
const OLDEST_DECADE = 1990;

export const buildYearRanges = (currentYear = new Date().getFullYear()) => {
  const decadeStart = currentYear - (currentYear % 10);
  const ranges = [
    { value: "", label: "All years", gte: "", lte: "" },
    { value: String(currentYear), label: String(currentYear), gte: String(currentYear), lte: String(currentYear) },
  ];
  if (decadeStart < currentYear - 1) {
    ranges.push({ value: `${decadeStart}-${currentYear - 1}`, label: `${decadeStart}–${currentYear - 1}`, gte: String(decadeStart), lte: String(currentYear - 1) });
  } else if (decadeStart === currentYear - 1) {
    ranges.push({ value: String(decadeStart), label: String(decadeStart), gte: String(decadeStart), lte: String(decadeStart) });
  }
  for (let d = decadeStart - 10; d >= OLDEST_DECADE; d -= 10) {
    ranges.push({ value: `${d}-${d + 9}`, label: `${d}–${d + 9}`, gte: String(d), lte: String(d + 9) });
  }
  ranges.push({ value: `before-${OLDEST_DECADE}`, label: `Before ${OLDEST_DECADE}`, gte: "1900", lte: String(OLDEST_DECADE - 1) });
  return ranges;
};

export const YEAR_RANGES = buildYearRanges();

/**
 * Turns a ?year= value back into { gte, lte }. Parses the value itself rather than
 * looking it up in YEAR_RANGES, so any well-formed range works, including ones
 * from an older version of the list. Anything unrecognised means "all years".
 */
export const parseYearRange = (value) => {
  const v = String(value || "");
  let m;
  if ((m = v.match(/^before-(\d{4})$/))) return { gte: "1900", lte: String(Number(m[1]) - 1) };
  if ((m = v.match(/^(\d{4})-(\d{4})$/))) return { gte: m[1], lte: m[2] };
  if ((m = v.match(/^(\d{4})$/))) return { gte: m[1], lte: m[1] };
  return { gte: "", lte: "" };
};

/* Major streaming services (F36). `id` = TMDB watch-provider id, also what the URL carries. `ids` = every id to
   ask TMDB for: Paramount+ moved from 531 (now nearly empty) to one id per plan. */
export const PROVIDERS = [
  { id: 8,    name: "Netflix" },
  { id: 9,    name: "Prime Video" },
  { id: 337,  name: "Disney+" },
  { id: 350,  name: "Apple TV" },
  { id: 1899, name: "HBO Max" },
  { id: 15,   name: "Hulu" },
  { id: 531,  name: "Paramount+", ids: [2303, 2616, 531] },
  { id: 386,  name: "Peacock" },
];

/** All TMDB ids behind one PROVIDERS id. */
export const providerIds = (id) => PROVIDERS.find((p) => p.id === id)?.ids || [id];

export const WATCH_REGION = "US";
