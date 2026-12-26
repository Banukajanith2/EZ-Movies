import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Routes, useLocation, useNavigationType } from "react-router-dom";

const OUT_MS = 160; // = pageOut in index.css

/**
 * Runs `done` once the browser draws smoothly again (3 quick frames), at most 500 ms later. Building a big
 * page (Home: ~100 cards) blocks drawing for 100+ ms, and a fade that starts before that is over goes unseen.
 */
const whenSmooth = (done) => {
  const start = performance.now();
  let last = start;
  let calm = 0;
  let frame = requestAnimationFrame(function check(now) {
    calm = now - last < 50 ? calm + 1 : 0;
    last = now;
    if (calm >= 3 || now - start > 500) done();
    else frame = requestAnimationFrame(check);
  });
  return () => cancelAnimationFrame(frame);
};

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * <Routes> with a soft change between pages (F33). On a link or button to another page, the old page
 * stays for OUT_MS while its `.page-body` blocks fade down (`page-leaving` on <html>); the new page's
 * `.page-body` blocks fade up when they mount (index.css). The navbar is not a `.page-body`, so it never moves.
 * Back / Forward, redirects and changes within a page (filters, tabs) are not delayed.
 */
const PageTransition = ({ children }) => {
  const location = useLocation();
  const type = useNavigationType();
  const [shown, setShown] = useState(location);

  const leaving = location.pathname !== shown.pathname && type === "PUSH" && !reducedMotion();
  if (!leaving && shown !== location) setShown(location);

  useEffect(() => {
    if (!leaving) return;
    document.documentElement.classList.add("page-leaving");
    // A transition keeps the old page (and its navbar) until a lazy page's code has arrived
    const timer = setTimeout(() => startTransition(() => setShown(location)), OUT_MS);
    return () => clearTimeout(timer);
  }, [leaving, location]);

  const path = useRef(shown.pathname);
  useLayoutEffect(() => {
    if (leaving) return;
    const root = document.documentElement;
    const changed = path.current !== shown.pathname;
    path.current = shown.pathname;
    if (changed && root.classList.contains("page-leaving")) window.scrollTo({ top: 0, behavior: "instant" });
    root.classList.remove("page-leaving");
    if (!changed) return;
    // `page-arriving` holds the new page invisible until it can fade up smoothly
    const arrived = () => root.classList.remove("page-arriving");
    root.classList.add("page-arriving");
    const cancel = whenSmooth(arrived);
    return () => {
      cancel();
      arrived();
    };
  }, [leaving, shown.pathname]);

  return <Routes location={leaving ? shown : location}>{children}</Routes>;
};

export default PageTransition;
