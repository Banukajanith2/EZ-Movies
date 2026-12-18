/** Problem types for "Report a problem" (F18). Ids must match the list in firestore.rules (reports block). */
export const PROBLEMS = [
  { id: "not-playing", label: "Video won't play" },
  { id: "wrong-title", label: "Wrong movie or episode" },
  { id: "bad-quality", label: "Bad quality or audio" },
  { id: "no-subtitles", label: "Subtitles missing" },
  { id: "other", label: "Something else" },
];

export const problemLabel = (id) => PROBLEMS.find((p) => p.id === id)?.label || id;
