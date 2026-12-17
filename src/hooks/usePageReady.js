import { createContext, useContext, useId, useLayoutEffect } from "react";

/**
 * Tells the intro splash (PageLoad) when the first page's main content is ready (P1).
 *
 * Every route page calls `usePageReady(ready)` with its own "main content loaded" flag
 * (hero data on Home, title details on watch pages, first results on browse/search...).
 * The splash stays up while any mounted page is still not ready and leaves as soon as
 * all are. Only the first page load matters; after the splash is gone this does nothing.
 */
export const PageReadyContext = createContext(null);

export function usePageReady(ready) {
  const ctx = useContext(PageReadyContext);
  const id = useId();

  useLayoutEffect(() => {
    if (!ctx) return;
    ctx.seen();
    if (ready) return;
    ctx.hold(id);
    return () => ctx.release(id);
  }, [ctx, id, ready]);
}
