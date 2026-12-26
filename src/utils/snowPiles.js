/**
 * Snow piles for Snowfall.jsx (F25): caps that build up on the navbar and some cards, and crumble
 * when the pointer touches them. Purely visual: it draws on its own canvases and never changes the page.
 *
 * TWO CANVASES. The browser scrolls the page before scripts hear about it, so snow drawn on a fixed
 * canvas always trails behind the cards. Card and panel snow is therefore on a canvas that is part of
 * the page (it scrolls natively, and covers MARGIN px above and below the window); only the navbar,
 * which is fixed itself, has a fixed one.
 *
 * - Surfaces: the navbar's top edge (snow hangs down from it, with icicles, which stay), up to MAX_PER_ROW cards in a row
 *   (random; the rest stay bare, owner), and the player, details card + side panel on watch pages.
 * - Every surface has a height per column. Snow POPS in: a whole little bit (a lens of ~30 px) appears
 *   at a random spot in one frame, then nothing moves until the next one. Separate bits first, then the
 *   gaps fill up and bits stack to the maximum. Never animate the growth (owner: "pop pop pop", not smooth).
 * - Grid cards have the rating in a bump sticking out of the middle of their top edge: the snow follows that bump
 *   (piles on both sides, only a thin cap on the bump) and never covers the number (owner).
 * - Nothing is drawn over a playing video, open menus or anything covering a surface.
 * - The page is scanned a few times a second; surfaces are measured every frame, so piles follow
 *   sliders. A canvas is only redrawn when something on it changed (plain scrolling redraws nothing).
 */
const CARDS = ".mc-edge, .mcn-img-wrap";
const PANELS = ".wp-player, .td, .wp-rail > .wp-card";
const NAVBAR = ".main-navbar-inner";
// Never drawn over: a player that has started and, for snow falling off the navbar, the menus that open from it
const PLAYING = ".wp-player:has(iframe)";
const MENUS = ".nb-panel, .nav-account-menu, .nav-search-panel";

const MAX_PER_ROW = 3; // cards with snow in one row (owner), and never more than half of a short row
const MARGIN = 400; // px of the page canvas above and below the window
// How big a card's pile can get, as a share of the full size (owner: not all the same, some small).
// Cards with snow in the same row get different ones.
const CARD_SIZES = [[0.28, 0.4], [0.5, 0.68], [0.85, 1]];
const SCAN_MS = 250;
const COLUMN = 4; // px between height samples
const FULL_TIME = 75; // s until a pile is about full, whatever its size
const REGROW_DELAY_MS = 1500;
const WAVE_SPEED = 2200; // px/s: how fast a crumble spreads from the pointer
const GRAVITY = 1100; // px/s²
const CHUNK_LIFE = 1.5; // s
const MAX_CHUNKS = 600;

const rand = (min, max) => min + Math.random() * (max - min);

/** Smooth random values 0..1, one per column: gives caps their wavy outline. */
function smoothNoise(count, step) {
  const knots = Array.from({ length: Math.ceil(count / step) + 2 }, Math.random);
  return Array.from({ length: count }, (_, i) => {
    const k = Math.floor(i / step);
    const t = (i / step) % 1;
    const s = t * t * (3 - 2 * t);
    return knots[k] * (1 - s) + knots[k + 1] * s;
  });
}

function createSurface(el, kind) {
  return {
    el, kind,
    size: 1, sizeClass: null,
    rect: null, clip: null,
    width: 0, max: [], drip: [], base: [], depth: [], wave: [], icicles: [],
    regrowAt: 0, hovered: false, covered: false,
    path: null, icePath: null,
  };
}

/** Raises the surface over the bump of a grid card, with a thin cap there. */
function followBump(s) {
  const bump = s.el.parentElement?.querySelector(":scope > .mc-bump");
  if (!bump) return;
  const half = bump.offsetWidth / 2;
  const round = bump.offsetHeight / 2;
  for (let i = 0; i < s.base.length; i++) {
    const edge = half - Math.abs(i * s.step - s.width / 2);
    if (edge < 0) continue;
    const curve = edge < round ? round - Math.sqrt(round ** 2 - (round - edge) ** 2) : 0;
    s.base[i] = Math.min(0, bump.offsetTop + curve);
    s.max[i] = Math.min(s.max[i], 4);
    s.drip[i] = Math.min(s.drip[i], 1.5);
  }
}

/** (Re)builds the columns when the surface gets a new width; keeps the snow it already has. */
function fitColumns(s, width) {
  const count = Math.max(4, Math.round(width / COLUMN) + 1);
  const old = s.depth;
  const nav = s.kind === "nav";
  const top = nav ? 11 : s.kind === "card" ? 15 * s.size : 12; // highest point, px (owner: 15 for the largest card pile)
  const radius = nav ? 0 : s.kind === "card" ? parseFloat(getComputedStyle(s.el).borderTopLeftRadius) || 12 : 18;
  const hills = smoothNoise(count, 15);
  const lumps = smoothNoise(count, 7);
  s.width = width;
  s.step = width / (count - 1);
  s.base = [];
  s.max = [];
  s.drip = [];
  for (let i = 0; i < count; i++) {
    const edge = Math.min(i, count - 1 - i) * s.step;
    // Rounded corners: the cap follows the curve and thins out towards the end
    s.base[i] = edge < radius ? radius - Math.sqrt(radius ** 2 - (radius - edge) ** 2) : 0;
    const taper = nav ? 1 : Math.min(1, Math.sqrt(Math.max(0, edge - 3) / 34));
    s.max[i] = top * (0.3 + 0.4 * hills[i] + 0.3 * lumps[i]) * taper;
    s.drip[i] = (nav ? 1 : s.kind === "panel" ? 0.55 : 0.65 * s.size) * (3 + 11 * Math.max(0, lumps[i] - 0.35)) * taper;
  }
  if (s.kind === "card") {
    const scale = top / Math.max(...s.max); // so the peak really is `top`
    s.max = s.max.map((m) => m * scale);
    followBump(s);
  }
  s.depth = s.max.map((m, i) =>
    old.length ? Math.min(m, old[Math.round((i / (count - 1)) * (old.length - 1))]) : 0
  );
  s.wave = new Array(count).fill(0);
  if (nav) {
    s.icicles = [];
    for (let x = rand(10, 60); x < width - 6; x += rand(28, 95)) {
      s.icicles.push({ x, grown: 0, half: rand(1.6, 3), length: rand(4, 9) + (Math.random() < 0.25 ? rand(3, 6) : 0) });
    }
  }
  s.path = null;
  s.icePath = null;
}

/** Outline of a cap in the surface's own coordinates (0,0 = its top-left corner). */
function buildPath(s) {
  const { depth, base, drip, max, step } = s;
  const n = depth.length;
  const path = new Path2D();
  // The navbar touches the top of the window, so its snow hangs down; elsewhere it lies on the edge
  const nav = s.kind === "nav";
  const top = (i) => (nav ? -2 : base[i] - depth[i]);
  const bottom = (i) => (nav ? (depth[i] > 0.2 ? depth[i] : -2) : base[i] + (max[i] > 0 ? drip[i] * Math.sqrt(depth[i] / max[i]) : 0));
  path.moveTo(0, top(0));
  for (let i = 1; i < n; i++) {
    path.quadraticCurveTo((i - 1) * step, top(i - 1), (i - 0.5) * step, (top(i - 1) + top(i)) / 2);
  }
  path.lineTo((n - 1) * step, top(n - 1));
  path.lineTo((n - 1) * step, bottom(n - 1));
  for (let i = n - 1; i > 0; i--) {
    path.quadraticCurveTo(i * step, bottom(i), (i - 0.5) * step, (bottom(i - 1) + bottom(i)) / 2);
  }
  path.lineTo(0, bottom(0));
  path.closePath();
  return path;
}

function buildIcePath(s) {
  const path = new Path2D();
  for (const { x, half, length, grown } of s.icicles) {
    if (!grown) continue;
    const from = s.depth[Math.round(x / s.step)] ?? 0; // hangs from the underside of the snow
    path.moveTo(x - half, 0);
    path.lineTo(x + half, 0);
    path.lineTo(x + half, from * 0.7);
    path.lineTo(x, from + length * grown);
    path.lineTo(x - half, from * 0.7);
    path.closePath();
  }
  return path;
}

/** One bit of snow appears, centred on `x` px: a lens with thin ends, on top of what's there. */
function pop(s, x, halfWidth, height) {
  const from = Math.max(0, Math.ceil((x - halfWidth) / s.step));
  const to = Math.min(s.depth.length - 1, Math.floor((x + halfWidth) / s.step));
  for (let i = from; i <= to; i++) {
    const shape = Math.cos((((i * s.step - x) / halfWidth) * Math.PI) / 2) ** 1.6;
    s.depth[i] = Math.min(s.max[i], s.depth[i] + height * shape);
  }
  s.path = s.icePath = null;
}

/** The next bit for a growing pile: a random spot, the emptier one of two so gaps do fill up. */
function popSomewhere(s) {
  const room = (x) => {
    const i = Math.round(x / s.step);
    return s.max[i] - s.depth[i];
  };
  const [a, b] = [rand(0, s.width), rand(0, s.width)];
  pop(s, room(a) > room(b) ? a : b, rand(11, 22), rand(2.5, 5));
  // Once there's a decent layer, icicles get longer in steps too
  if (s.icicles.length && average(s.depth) > 3.5) {
    const ice = s.icicles[Math.floor(Math.random() * s.icicles.length)];
    ice.grown = Math.min(1, ice.grown + 0.35);
  }
}

const average = (list) => list.reduce((a, b) => a + b, 0) / (list.length || 1);

export function createSnowPiles(pageCanvas, navCanvas) {
  const pageLayer = { canvas: pageCanvas, ctx: pageCanvas.getContext("2d"), top: 0, height: 0, dirty: true };
  const navLayer = { canvas: navCanvas, ctx: navCanvas.getContext("2d"), top: 0, height: 0, dirty: true };
  const layerOf = (s) => (s.kind === "nav" ? navLayer : pageLayer);
  const markAll = () => (pageLayer.dirty = navLayer.dirty = true);
  // Window -> layer coordinates. Measured from the page canvas's wrapper, not window.scrollY: the
  // wrapper starts below the top of the page on most routes (the navbar offset is a collapsed margin)
  const wrapper = pageCanvas.parentElement;
  const scrollOf = (layer) => (layer === pageLayer ? -wrapper.getBoundingClientRect().top : 0);
  const surfaces = new WeakMap(); // element -> its snow; kept while it's off screen
  const picked = new WeakSet(); // cards that may carry snow
  let active = []; // surfaces in view
  let player = []; // players showing a video
  let menus = [];
  let chunks = [];
  let view = { width: 0, height: 0 };
  let lastScan = -Infinity;
  let lastTime = 0;
  let lastMove = 0;
  let frames = 0;
  let lastScroll = 0;
  let wasDark = null;

  const surfaceFor = (el, kind) => {
    if (!surfaces.has(el)) surfaces.set(el, createSurface(el, kind));
    return surfaces.get(el);
  };

  const measure = (s) => {
    const r = s.el.getBoundingClientRect();
    const rect = { x: r.left, y: r.top, width: r.width, top: r.top, bottom: r.bottom };
    // Compared in layer coordinates, so scrolling alone isn't a move
    const y = rect.y + scrollOf(layerOf(s));
    if (Math.abs(s.drawnX - rect.x) > 0.1 || Math.abs(s.drawnY - y) > 0.1 || s.drawnY === undefined) {
      layerOf(s).dirty = true;
      lastMove = lastTime;
      s.drawnX = rect.x;
      s.drawnY = y;
    }
    s.rect = rect;
    s.layerY = y;
    if (r.width && Math.abs(r.width - s.width) > 1) {
      fitColumns(s, r.width);
      layerOf(s).dirty = true;
    }
    // Cards in a slider are cut off at its sides
    const c = s.clipEl?.getBoundingClientRect();
    s.clip = c ? [c.left, c.right] : null;
  };

  // Something else on top (search overlay, modal, drawer, menu)? Then the snow would float over it.
  const isCovered = (s) => {
    const { x, width, y, bottom } = s.rect;
    const left = Math.max(x, s.clip?.[0] ?? 0, 0);
    const right = Math.min(x + width, s.clip?.[1] ?? view.width, view.width);
    const py = Math.min(y + 14, bottom - 2);
    if (py < 0 || py >= view.height || right - left < 8) return false;
    const host = s.kind === "nav" ? s.el.closest(".main-navbar") : s.el.closest(".mc") ?? s.el;
    return [0.2, 0.5, 0.8].some((f) => {
      const hit = document.elementFromPoint(left + (right - left) * f, py);
      // The navbar doesn't count: it lies over the page's snow anyway
      return hit && !host.contains(hit) && !hit.closest(".main-navbar");
    });
  };

  const scan = () => {
    const navEl = document.querySelector(NAVBAR);
    const next = [];
    if (navEl) next.push(surfaceFor(navEl, "nav"));
    document.querySelectorAll(PANELS).forEach((el) => next.push(surfaceFor(el, "panel")));

    // Cards in view, grouped into rows
    const cards = [];
    document.querySelectorAll(CARDS).forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.bottom < -MARGIN || r.top > view.height + MARGIN) return;
      const clipEl = el.closest(".swiper");
      const c = clipEl?.getBoundingClientRect();
      const shown = Math.min(r.right, c?.right ?? view.width, view.width) - Math.max(r.left, c?.left ?? 0, 0);
      if (shown > 4) cards.push({ el, clipEl, top: r.top, part: shown / r.width });
    });
    cards.sort((a, b) => a.top - b.top);
    const rows = [];
    for (const card of cards) {
      const row = rows[rows.length - 1];
      if (row && Math.abs(row[0].top - card.top) < 8) row.push(card);
      else rows.push([card]);
    }
    for (const row of rows) {
      const limit = Math.min(MAX_PER_ROW, Math.ceil(row.filter((c) => c.part > 0.5).length / 2));
      const withSnow = row.filter((c) => picked.has(c.el)).sort((a, b) => b.part - a.part);
      withSnow.splice(limit).forEach((c) => {
        picked.delete(c.el);
        crumble(surfaceFor(c.el, "card"));
      });
      const bare = row.filter((c) => c.part > 0.9 && !picked.has(c.el));
      while (withSnow.length < limit && bare.length) {
        const [card] = bare.splice(Math.floor(Math.random() * bare.length), 1);
        picked.add(card.el);
        const taken = withSnow.map((c) => surfaceFor(c.el, "card").sizeClass);
        const free = CARD_SIZES.map((_, i) => i).filter((i) => !taken.includes(i));
        const s = surfaceFor(card.el, "card");
        s.sizeClass = free[Math.floor(Math.random() * free.length)] ?? 1;
        s.size = rand(...CARD_SIZES[s.sizeClass]);
        s.width = 0; // new outline at the next measure
        withSnow.push(card);
      }
      for (const c of withSnow) {
        const s = surfaceFor(c.el, "card");
        s.clipEl = c.clipEl;
        next.push(s);
      }
    }

    const before = active;
    active = next.filter((s) => {
      measure(s);
      return s.rect.width > 0 && s.rect.y > -MARGIN && s.rect.y < view.height + MARGIN;
    });
    const lowest = view.height - 14;
    // A card whose top is only just in view can't be tested itself: it goes with the others
    const testable = active.filter((s) => layerOf(s) === pageLayer && s.rect.y > 0 && s.rect.y < lowest);
    const allCovered = testable.length > 0 && testable.every(isCovered);
    for (const s of active) {
      const covered = s.rect.y >= lowest ? allCovered : isCovered(s);
      if (covered !== s.covered) layerOf(s).dirty = true;
      s.covered = covered;
    }
    if (before.length !== active.length || before.some((s, i) => s !== active[i])) markAll();
    const playing = [...document.querySelectorAll(PLAYING)];
    if (playing.length !== player.length) markAll();
    player = playing;
    const openMenus = [...document.querySelectorAll(MENUS)].filter((el) => !el.closest("[aria-hidden='true']"));
    if (openMenus.length !== menus.length || (player.length && navLayer.seenScroll !== window.scrollY)) navLayer.dirty = true;
    navLayer.seenScroll = window.scrollY;
    menus = openMenus;
  };

  /** Breaks a surface's snow loose, starting at `x` (viewport px; default: its middle). */
  function crumble(s, x) {
    if (!s.rect) return;
    const from = x ?? s.rect.x + s.rect.width / 2;
    const now = performance.now();
    s.wave = s.depth.map((d, i) => (d > 0.3 ? now + (Math.abs(s.rect.x + i * s.step - from) / WAVE_SPEED) * 1000 : 0));
    s.regrowAt = now + REGROW_DELAY_MS;
    layerOf(s).dirty = true;
  }

  const release = (s, i) => {
    const x = s.rect.x + i * s.step;
    const pieces = s.depth[i] > 5 && Math.random() < 0.5 ? 2 : 1;
    const hidden = s.covered || (s.clip && (x < s.clip[0] || x > s.clip[1])) || x < 0 || x > view.width;
    for (let p = 0; !hidden && p < pieces && chunks.length < MAX_CHUNKS; p++) {
      chunks.push({
        layer: layerOf(s),
        x: x + rand(-3, 3),
        y: s.layerY + s.base[i] + (s.kind === "nav" ? 1 : -1) * rand(0, s.depth[i]),
        vx: rand(-28, 28),
        vy: rand(10, 70),
        r: rand(1, 1.6 + Math.min(2.2, s.depth[i] / 5)),
        age: 0,
      });
    }
    s.depth[i] = 0;
    s.wave[i] = 0;
    s.path = null;
    s.icePath = null;
  };

  const step = (now, dt) => {
    for (const s of active) {
      if (now > s.regrowAt && !s.hovered && s.depth.length) {
        // Bits per second, by the amount of snow that fits (a bit is ~65 px², and many land on full spots)
        const chance = ((s.width * average(s.max)) / 65 / FULL_TIME) * 1.7 * dt;
        if (Math.random() < chance) {
          popSomewhere(s);
          layerOf(s).dirty = true;
        }
      }
      for (let i = 0; i < s.depth.length; i++) {
        if (!s.wave[i]) continue;
        if (now >= s.wave[i]) release(s, i);
        layerOf(s).dirty = true;
      }
    }
    for (const c of chunks) {
      c.layer.dirty = true;
      c.age += dt;
      c.vy += GRAVITY * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
    }
    chunks = chunks.filter((c) => c.age < CHUNK_LIFE && c.y < view.height + scrollOf(c.layer) + 10);
  };

  const gradient = (ctx, y0, y1, from, to) => {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  };

  // Everything drawn until the matching restore() stays inside / outside the rectangle
  const clipRect = (ctx, layer, x, y, w, h, outside = false) => {
    ctx.beginPath();
    if (outside) ctx.rect(0, layer.top, view.width, layer.height);
    ctx.rect(x, y, w, h);
    ctx.clip("evenodd");
  };

  const draw = (layer) => {
    const { ctx } = layer;
    const scroll = scrollOf(layer);
    const dark = document.documentElement.classList.contains("dark");
    ctx.clearRect(0, 0, view.width, layer.height);
    ctx.save();
    ctx.translate(0, -layer.top);
    // The navbar itself lies over the player, so its snow is only kept off below the navbar
    const navBottom = layer === navLayer ? (active.find((s) => s.kind === "nav")?.rect.bottom ?? 0) : -Infinity;
    for (const el of layer === navLayer ? [...player, ...menus] : player) {
      const r = el.getBoundingClientRect();
      const top = Math.max(r.top, navBottom);
      if (r.width && r.bottom > top) clipRect(ctx, layer, r.left, top + scroll, r.width, r.bottom - top, true);
    }

    const cap = gradient(ctx, -20, 12, "#ffffff", dark ? "#cfdbec" : "#bccbe0");
    for (const s of active) {
      if (s.covered || !s.rect || layerOf(s) !== layer) continue;
      s.path ||= buildPath(s);
      ctx.save();
      // Cards are cut off at the sides of their slider
      if (s.clip) clipRect(ctx, layer, s.clip[0], layer.top, s.clip[1] - s.clip[0], layer.height);
      // The position from when it was measured: s.rect.y + the scroll of now would be off while scrolling
      ctx.translate(s.rect.x, s.layerY);
      if (s.kind === "nav") {
        s.icePath ||= buildIcePath(s);
        ctx.fillStyle = gradient(ctx, 0, 26, dark ? "#e8f1fd" : "#a9bdd8", dark ? "rgba(150, 190, 235, 0.35)" : "rgba(120, 155, 200, 0.5)");
        ctx.fill(s.icePath);
      }
      ctx.fillStyle = cap;
      ctx.fill(s.path);
      if (!dark) {
        // White snow on a white page needs an outline
        ctx.strokeStyle = "rgba(100, 116, 139, 0.35)";
        ctx.lineWidth = 0.75;
        ctx.stroke(s.path);
      }
      ctx.restore();
    }

    for (const c of chunks) {
      if (c.layer !== layer) continue;
      ctx.globalAlpha = Math.min(1, (CHUNK_LIFE - c.age) / 0.6);
      ctx.fillStyle = dark ? "#ffffff" : "#9fb2cc";
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  };

  // The page canvas stays put while scrolling; it only moves once the window nears its edge
  const placePageLayer = () => {
    pageLayer.top = Math.round(scrollOf(pageLayer)) - MARGIN;
    pageCanvas.style.transform = `translateY(${pageLayer.top}px)`;
    pageLayer.dirty = true;
  };

  return {
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      view = { width: document.documentElement.clientWidth, height: window.innerHeight };
      navLayer.height = view.height;
      pageLayer.height = view.height + 2 * MARGIN;
      for (const { canvas, ctx, height } of [navLayer, pageLayer]) {
        canvas.style.width = `${view.width}px`;
        canvas.style.height = `${height}px`;
        canvas.width = view.width * dpr;
        canvas.height = height * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      placePageLayer();
      lastScan = -Infinity;
      markAll();
    },

    /** One animation frame. */
    frame(now) {
      // Capped, so coming back to the tab doesn't make the snow jump
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (now - lastScan > SCAN_MS) {
        lastScan = now;
        scan();
      } else if (now - lastMove < 300 || window.scrollY !== lastScroll || ++frames % 3 === 0) {
        // Every frame while something moves (scrolling, a slider), less often when all is still
        active.forEach(measure);
      }
      lastScroll = window.scrollY;
      if (Math.abs(scrollOf(pageLayer) - MARGIN - pageLayer.top) > MARGIN / 2) placePageLayer();
      step(performance.now(), dt);
      const dark = document.documentElement.classList.contains("dark");
      if (dark !== wasDark) markAll();
      wasDark = dark;
      for (const layer of [pageLayer, navLayer]) {
        if (!layer.dirty) continue;
        layer.dirty = false;
        draw(layer);
      }
    },

    /** A falling flake moved from y0 to y1: true when it landed on a pile (which gets a bit higher there). */
    land(x, y0, y1) {
      for (const s of active) {
        const r = s.rect;
        if (s.kind === "nav" || s.covered || x < r.x || x > r.x + r.width || (s.clip && (x < s.clip[0] || x > s.clip[1]))) continue;
        const i = Math.round((x - r.x) / s.step);
        const top = r.y + s.base[i] - s.depth[i];
        if (y0 > top || y1 < top) continue;
        if (Math.random() > 0.7) continue; // some fall past
        if (!s.hovered && performance.now() > s.regrowAt) {
          pop(s, x - r.x, rand(9, 15), rand(1.5, 3));
          layerOf(s).dirty = true;
        }
        return true;
      }
      return false;
    },

    /** Pointer moved or tapped: touching a surface knocks its snow off. */
    pointer(x, y) {
      for (const s of active) {
        const r = s.rect;
        const inside =
          !s.covered && x >= r.x && x <= r.x + r.width && y >= r.top - (s.kind === "nav" ? 0 : 14) &&
          y <= r.bottom && (!s.clip || (x >= s.clip[0] && x <= s.clip[1]));
        if (inside && !s.hovered && average(s.depth) > 0.8) crumble(s, x);
        s.hovered = inside;
      }
    },

    pointerGone() {
      active.forEach((s) => (s.hovered = false));
    },

    /** For the browser tests. */
    stats: () => ({
      chunks: chunks.length,
      surfaces: active.map((s) => ({ kind: s.kind, size: s.size, full: average(s.max), x: s.rect.x, y: s.rect.y, width: s.rect.width, depth: average(s.depth), columns: [...s.depth], covered: s.covered })),
    }),
  };
}
