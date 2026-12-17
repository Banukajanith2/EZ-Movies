import { useCallback, useEffect, useRef } from "react";

/**
 * P7: a Swiper's autoplay runs only while its element is on screen, the tab is visible and
 * nothing holds it (the hero holds it while a playlist menu is open).
 *
 *   const { viewRef, onSwiper, setHold } = useAutoplayInView();
 *   <section ref={viewRef}> <Swiper autoplay={...} onSwiper={onSwiper}> ...
 *
 * `viewRef` is a callback ref, so it works when the element appears after loading.
 */
export function useAutoplayInView() {
  const swiperRef = useRef(null);
  const state = useRef({ visible: false, hold: false });
  const observerRef = useRef(null);

  const sync = useCallback(() => {
    const swiper = swiperRef.current;
    if (!swiper || swiper.destroyed || !swiper.autoplay) return;
    const run = state.current.visible && !state.current.hold && !document.hidden;
    if (run && !swiper.autoplay.running) swiper.autoplay.start();
    else if (!run && swiper.autoplay.running) swiper.autoplay.stop();
  }, []);

  const viewRef = useCallback(
    (el) => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      if (!el) return;
      const observer = new IntersectionObserver(([entry]) => {
        state.current.visible = entry.isIntersecting;
        sync();
      });
      observer.observe(el);
      observerRef.current = observer;
    },
    [sync]
  );

  useEffect(() => {
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      observerRef.current?.disconnect();
    };
  }, [sync]);

  // Swiper starts autoplay during its own init, right after onSwiper: check on the next tick
  const onSwiper = useCallback(
    (swiper) => {
      swiperRef.current = swiper;
      setTimeout(sync, 0);
    },
    [sync]
  );

  const setHold = useCallback(
    (hold) => {
      state.current.hold = hold;
      sync();
    },
    [sync]
  );

  return { viewRef, onSwiper, setHold, swiperRef };
}
