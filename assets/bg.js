// Animated point-cloud terrain behind every page (canvas#bg).
// The terrain flows toward the viewer, a LiDAR-like scan beam sweeps it, and the pointer tilts the camera a little.
// Its tint follows the project: red for LARDON, warm wood for Artemis, lavender elsewhere. On the home page it changes,
// with the whole page (html[data-tint], see site.css), while a project card is pointed at, focused or, on touch screens, in the middle.
// It dims as you scroll so text stays readable. 30 frames per second; it stops while a demo video plays or when the visitor stops it.
// With a mouse, the cursor acts as a scanner lens: nearby points rise and brighten, and a soft glow follows it.
// With "reduce motion" on, it is drawn once and stays still, without the cursor effect.
(() => {
  const cv = document.getElementById("bg");
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const root = document.documentElement;
  const path = location.pathname;
  const isHome = !/\/(lardon|artemis|cv)\//.test(path);
  const THEMES = {
    home:    [[216, 208, 255], [169, 155, 255], [139, 124, 246], [244, 240, 255]],
    lardon:  [[255, 196, 204], [226, 71, 94], [150, 32, 52], [255, 234, 238]],
    artemis: [[236, 196, 158], [196, 122, 69], [128, 78, 40], [252, 232, 210]]
  };
  const now = THEMES[root.dataset.tint].map((c) => c.slice());
  let cols = [];
  const paint = () => { cols = now.map((c) => "rgb(" + c.map(Math.round).join(",") + ")"); };
  const blend = (k) => { // moves the current colours towards those of the page's tint
    const to = THEMES[root.dataset.tint];
    let far = 0;
    now.forEach((c, i) => c.forEach((v, n) => { const d = to[i][n] - v; far = Math.max(far, Math.abs(d)); c[n] += d * k; }));
    if (far > 0.5) paint();
  };
  paint();
  const NX = 150, NZ = 84, DZ = 0.52, DU = 0.42, Z0 = 2.4, ZMAX = Z0 + NZ * DZ, CAMH = 2.6, SPEED = 1.1;
  let W = 0, H = 0, camX = 0, camXT = 0, camY = 0, camYT = 0;
  // Cursor lens: points under the pointer rise and light up; a soft glow follows it.
  const fine = matchMedia("(pointer: fine)").matches && !reduce;
  let mx = -9999, my = -9999, lx = -9999, ly = -9999;
  const LENS = 170;
  const glow = fine ? document.createElement("div") : null;
  if (glow) {
    glow.setAttribute("aria-hidden", "true");
    glow.style.cssText = "position:fixed;left:0;top:0;width:260px;height:260px;margin:-130px 0 0 -130px;border-radius:50%;pointer-events:none;z-index:-1;opacity:0;transition:opacity .4s;background:radial-gradient(circle,color-mix(in srgb,var(--acc) 20%,transparent) 0%,color-mix(in srgb,var(--acc) 6%,transparent) 40%,transparent 70%)";
    document.body.appendChild(glow);
  }

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduce || !raf) draw(clock);
  };

  const height = (u, z, t) =>
    0.9 * Math.sin(u * 0.35 + z * 0.18) + 0.7 * Math.cos(u * 0.21 - z * 0.09) +
    0.5 * Math.sin(z * 0.27) + 0.18 * Math.sin(t * 0.7 + u * 0.6 + z * 0.3);

  const draw = (ms) => {
    const t = ms / 1000;
    camX += (camXT - camX) * 0.04; camY += (camYT - camY) * 0.04;
    lx += (mx - lx) * 0.18; ly += (my - ly) * 0.18;
    if (glow) glow.style.transform = "translate(" + lx + "px," + ly + "px)";
    const lit = [];
    ctx.clearRect(0, 0, W, H);
    const dim = isHome ? Math.max(0.35, 1 - scrollY / 700) : Math.max(0.28, 0.62 - scrollY / 1600);
    const f = Math.max(W, H * 1.2) * 0.55;
    const horizon = H * (W < 700 ? 0.6 : 0.54) + camY;
    const travel = reduce ? 0 : t * SPEED;
    const scanZ = reduce ? -99 : ZMAX - ((t * 6.5) % (ZMAX + 8));
    for (let j = 0; j < NZ; j++) {
      const zr = ((j * DZ - travel) % (NZ * DZ) + NZ * DZ) % (NZ * DZ) + Z0;
      const zAbs = zr + travel;
      const fade = Math.min(1, (zr - Z0) / 2) * Math.pow(1 - (zr - Z0) / (ZMAX - Z0), 0.55) * dim;
      if (fade <= 0.01) continue;
      const scan = Math.max(0, 1 - Math.abs(zr - scanZ) / 1.4);
      const r = Math.max(1, Math.min(3.2, 8 / zr)) * (1 + scan * 0.6);
      ctx.fillStyle = scan > 0.05 ? cols[3] : zr < 9 ? cols[0] : zr < 20 ? cols[1] : cols[2];
      ctx.globalAlpha = Math.min(1, fade * (0.82 + scan * 0.8));
      for (let i = 0; i < NX; i++) {
        const u = (i - NX / 2) * DU * (1 + zr * 0.04);
        const sx = W / 2 + (f * (u - camX)) / zr;
        if (sx < -4 || sx > W + 4) continue;
        let sy = horizon + (f * (CAMH - height(u, zAbs, reduce ? 0 : t) * 0.55)) / zr;
        if (sy < -4 || sy > H + 4) continue;
        if (fine) {
          const dx = sx - lx, dy = sy - ly, d2 = dx * dx + dy * dy;
          if (d2 < LENS * LENS) {
            const b = 1 - Math.sqrt(d2) / LENS, k = b * b;
            lit.push(sx + dx * k * 0.12, sy - k * 30, r * (1 + k * 1.6), Math.min(1, 0.35 + k) * Math.max(dim, 0.6));
            continue;
          }
        }
        ctx.fillRect(sx - r / 2, sy - r / 2, r, r);
      }
    }
    ctx.fillStyle = cols[3];
    for (let n = 0; n < lit.length; n += 4) {
      ctx.globalAlpha = lit[n + 3];
      ctx.fillRect(lit[n] - lit[n + 2] / 2, lit[n + 1] - lit[n + 2] / 2, lit[n + 2], lit[n + 2]);
    }
    ctx.globalAlpha = 1;
  };

  let clock = 0, last = 0, raf = 0, video = false, stopped = false;
  try { stopped = localStorage.getItem("fond") === "pause"; } catch {}
  const loop = (ms) => {
    raf = 0;
    if (stopped || video) return;
    raf = requestAnimationFrame(loop);
    if (ms - last < 30) return;
    clock += Math.min(100, ms - last); last = ms;
    blend(0.12); draw(clock);
  };
  const wake = () => { if (!reduce && !raf && !stopped && !video) raf = requestAnimationFrame(loop); };
  const still = () => { if (!raf) { blend(1); draw(clock); } }; // the background is stopped: one frame is enough

  // Home page: the colour follows the project card in use.
  const cards = [...document.querySelectorAll(".plate[data-tint]")];
  const tint = (name) => { if (root.dataset.tint !== name) { root.dataset.tint = name; still(); } };
  if (cards.length && matchMedia("(hover: hover)").matches) {
    for (const c of cards) {
      c.addEventListener("pointerenter", () => tint(c.dataset.tint));
      c.addEventListener("pointerleave", () => tint("home"));
      c.addEventListener("focusin", () => tint(c.dataset.tint));
      c.addEventListener("focusout", () => tint("home"));
    }
  } else if (cards.length) {
    const seen = new Set();
    const io = new IntersectionObserver((es) => {
      for (const e of es) e.isIntersecting ? seen.add(e.target) : seen.delete(e.target);
      const c = cards.find((x) => seen.has(x));
      tint(c ? c.dataset.tint : "home");
    }, { rootMargin: "-50% 0px -50% 0px" }); // the card that crosses the middle of the screen
    cards.forEach((c) => io.observe(c));
  }

  const button = document.getElementById("pause");
  if (button && !reduce) {
    const show = () => { button.textContent = stopped ? button.dataset.play : button.dataset.pause; };
    button.hidden = false; show();
    button.addEventListener("click", () => {
      stopped = !stopped;
      try { localStorage.setItem("fond", stopped ? "pause" : "lecture"); } catch {}
      show(); wake();
    });
  }
  const film = document.getElementById("film");
  if (film) for (const type of ["play", "pause", "ended"]) film.addEventListener(type, () => { video = !film.paused && !film.ended; wake(); });
  addEventListener("resize", resize);
  if (reduce) addEventListener("scroll", () => draw(0), { passive: true });
  else addEventListener("pointermove", (e) => {
    camXT = (e.clientX / W - 0.5) * 2.2;
    camYT = (e.clientY / H - 0.5) * -18;
    if (e.pointerType !== "mouse") return;
    if (lx < -999) { lx = e.clientX; ly = e.clientY; }
    mx = e.clientX; my = e.clientY;
    if (glow) glow.style.opacity = "1";
  }, { passive: true });
  if (glow) document.documentElement.addEventListener("pointerleave", () => { glow.style.opacity = "0"; mx = my = -9999; });
  resize();
  wake();
})();
