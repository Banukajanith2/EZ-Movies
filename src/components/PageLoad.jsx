import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Spinner from "./Spinner.jsx";
import { PageReadyContext } from "../hooks/usePageReady";

// The splash follows the real page load (P1, owner's request):
//   "loading"   splash up while the first page's main content loads (pages report it
//               with usePageReady). Fast page = short splash, slow page = longer splash.
//   "leaving"   content is ready: the splash fades out and the page fades in
//               (no splat/zoom on the logo: owner's request)
//   "done"      splash unmounted (LEAVE_MS later)
// MAX_WAIT_MS is a safety net so a hung request can't keep the splash up forever.
const LEAVE_MS = 700;
const MAX_WAIT_MS = 10000;

export default function PageLoad({ children }) {
  const [phase, setPhase] = useState("loading");
  const holds = useRef(new Set());
  const seenPage = useRef(false);
  const finished = useRef(false);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    setPhase("leaving");
    setTimeout(() => setPhase("done"), LEAVE_MS);
  }, []);

  // Deferred a tick so a page that mounts "ready" and then starts loading in the same
  // commit gets to register its hold first.
  const check = useCallback(() => {
    setTimeout(() => {
      if (seenPage.current && holds.current.size === 0) finish();
    }, 0);
  }, [finish]);

  const ctx = useMemo(
    () => ({
      seen: () => {
        seenPage.current = true;
        check();
      },
      hold: (id) => holds.current.add(id),
      release: (id) => {
        holds.current.delete(id);
        check();
      },
    }),
    [check]
  );

  useEffect(() => {
    const timer = setTimeout(finish, MAX_WAIT_MS);
    return () => clearTimeout(timer);
  }, [finish]);

  const isLeaving   = phase === "leaving";
  const isDone      = phase === "done";

  return (
    <PageReadyContext.Provider value={ctx}>
      {/* App — always mounted in background, so it loads while the splash shows */}
      <div
        style={{
          opacity:     isDone ? 1 : isLeaving ? 1 : 0,
          filter:      isDone ? "none" : isLeaving ? "blur(0px)" : "blur(12px)",
          transform:   isDone ? "none" : isLeaving ? "scale(1)"  : "scale(0.97)",
          transition: isLeaving
            ? "opacity 0.5s ease-out, filter 0.6s ease-out, transform 0.6s ease-out"
            : "none",
          pointerEvents: isDone ? "auto" : "none",
        }}
      >
        {children}
      </div>

      {/* Splash overlay */}
      {!isDone && (
        <div
          className="fixed inset-0 z-[9999]"
          data-splash=""
          style={{
            backgroundColor: "var(--brand-bg)",
            opacity:     isLeaving ? 0 : 1,
            transition: isLeaving ? "opacity 0.6s ease-in 0.1s" : "none",
            pointerEvents: "none",
          }}
        >
          {/* Spinner above the logo */}
          <div
            className="absolute inset-0 flex items-center justify-center"
            style={{
              transform: "translateY(-90px)",
              opacity:     isLeaving ? 0 : 1,
              transition: "opacity 0.3s ease-in-out",
            }}
          >
            <Spinner />
          </div>

          {/* Logo — always absolutely centred, never moves */}
          <div className="absolute inset-0 flex items-center justify-center">
            <h1
              className="font-bold select-none text-center"
              style={{
                fontSize: "clamp(2rem, 6vw, 3.5rem)",
                background: "linear-gradient(90deg, var(--brand-text), var(--accent))",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
                // Just fades with the rest of the splash (no splat)
                opacity:    isLeaving ? 0 : 1,
                transition: isLeaving ? "opacity 0.4s ease-in" : "none",
              }}
            >
              EZ Movies
            </h1>
          </div>
        </div>
      )}
    </PageReadyContext.Provider>
  );
}
