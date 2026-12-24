import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { useSiteConfig } from "../context/SiteConfigContext";
import { seasonalActive } from "../constants/seasonal";
import { createSnowPiles } from "../utils/snowPiles";

/**
 * Light snowfall for the Christmas season (F15, owner's request).
 * Admin panel › Other settings (config/site.seasonal.snow): Auto = only in December (local date, the default),
 * On = always, Off = never. Never with prefers-reduced-motion. Layering (see .snowfall in
 * index.css): over the hero and footer, under the navbar and cards; on watch pages only in the
 * background, behind the player and panels. One canvas, pointer-events: none,
 * ~70 flakes on a wide screen (fewer on phones). Moves by elapsed time, so it falls equally fast on
 * every screen, and skips frames closer than MIN_FRAME_MS (a 144 Hz screen draws every 2nd one) (A4).
 * requestAnimationFrame pauses on hidden tabs.
 * Piles (F25): two more canvases in front of the page (see utils/snowPiles.js for why two). Falling flakes stay
 * behind (owner); a flake that lands on a pile adds to it.
 * Flakes are white in dark mode and pale slate in light mode (white on white would be invisible).
 * Over the home hero they fade to HERO_DIM of their opacity (owner: less bright there), eased so
 * crossing the hero's edge is gradual. Never on the admin page (owner).
 */
const HERO_DIM = 0.45;
const STEP_MS = 1000 / 60; // speeds below are per 1/60 s
const MIN_FRAME_MS = 12;

const Snowfall = () => {
  const canvasRef = useRef(null);
  const pilesRef = useRef(null); // cards and panels: scrolls with the page
  const navPilesRef = useRef(null); // navbar: fixed
  const { pathname } = useLocation();
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { seasonal } = useSiteConfig();
  const active = seasonalActive(seasonal, "snow") && !reduceMotion && !pathname.startsWith("/admin");

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    const pilesCanvas = pilesRef.current;
    const piles = createSnowPiles(pilesCanvas, navPilesRef.current);
    if (import.meta.env.DEV) pilesCanvas.snowStats = piles.stats; // for the browser tests
    let width = 0;
    let height = 0;
    let flakes = [];
    let frame = 0;
    let last = 0;

    const makeFlake = (anyHeight) => ({
      x: Math.random() * width,
      y: anyHeight ? Math.random() * height : -10,
      r: 0.8 + Math.random() * 2.2, // radius px
      speed: 0.35 + Math.random() * 0.9, // px per step
      drift: (Math.random() - 0.5) * 0.4,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.35 + Math.random() * 0.5,
      dim: 1, // eased opacity factor (HERO_DIM over the hero)
    });

    const resize = () => {
      piles.resize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const count = Math.round(Math.min(70, Math.max(25, width / 22)));
      flakes = Array.from({ length: count }, (_, i) => flakes[i] || makeFlake(true));
    };

    const draw = (now) => {
      frame = requestAnimationFrame(draw);
      piles.frame(now); // every frame, so piles stay on moving sliders
      if (now - last < MIN_FRAME_MS) return;
      // Steps since the last draw; capped so coming back to the tab doesn't make the snow jump
      const steps = Math.min((now - last) / STEP_MS, 3);
      last = now;
      const ease = 1 - 0.92 ** steps;
      ctx.clearRect(0, 0, width, height);
      const dark = document.documentElement.classList.contains("dark");
      const rgb = dark ? "255, 255, 255" : "148, 163, 184";
      const hero = document.querySelector(".hero-section")?.getBoundingClientRect();
      for (const f of flakes) {
        f.phase += 0.01 * steps;
        const from = f.y;
        f.y += f.speed * steps;
        f.x += (f.drift + Math.sin(f.phase) * 0.3) * steps;
        if (f.y > height + 10 || piles.land(f.x, from, f.y)) Object.assign(f, makeFlake(false));
        if (f.x > width + 10) f.x = -10;
        else if (f.x < -10) f.x = width + 10;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        const overHero = hero && f.x >= hero.left && f.x <= hero.right && f.y >= hero.top && f.y <= hero.bottom;
        f.dim += ((overHero ? HERO_DIM : 1) - f.dim) * ease;
        ctx.fillStyle = `rgba(${rgb}, ${f.alpha * f.dim})`;
        ctx.fill();
      }
    };

    resize();
    const onPointer = (e) => piles.pointer(e.clientX, e.clientY);
    // Touch: the finger is gone after a tap, so the snow may grow back
    const onPointerUp = (e) => e.pointerType !== "mouse" && piles.pointerGone();
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onPointer, { passive: true });
    window.addEventListener("pointerdown", onPointer, { passive: true });
    window.addEventListener("pointerup", onPointerUp);
    window.addEventListener("pointercancel", onPointerUp);
    document.documentElement.addEventListener("pointerleave", piles.pointerGone);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointer);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerUp);
      document.documentElement.removeEventListener("pointerleave", piles.pointerGone);
    };
  }, [active]);

  if (!active) return null;
  return (
    <>
      <canvas ref={canvasRef} className="snowfall" aria-hidden="true" />
      <div className="snow-page" aria-hidden="true">
        <canvas ref={pilesRef} className="snow-piles" />
      </div>
      <canvas ref={navPilesRef} className="snow-piles-nav" aria-hidden="true" />
    </>
  );
};

export default Snowfall;
