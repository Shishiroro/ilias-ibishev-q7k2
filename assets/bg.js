// Animated point-cloud terrain behind every page (canvas#bg).
// The terrain flows toward the viewer, a LiDAR-like scan beam sweeps it, and the pointer tilts the camera a little.
// Its tint follows the page: cyan for LARDON, amber for Artemis, lavender elsewhere. It dims as you scroll so text stays readable.
// With "reduce motion" on, it is drawn once and stays still.
(() => {
  const cv = document.getElementById("bg");
  if (!cv || !cv.getContext) return;
  const ctx = cv.getContext("2d");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const path = location.pathname;
  const page = /\/lardon\//.test(path) ? "lardon" : /\/artemis\//.test(path) ? "artemis" : "home";
  const isHome = !/\/(lardon|artemis|cv)\//.test(path);
  const THEMES = {
    home:    [[216, 208, 255], [169, 155, 255], [139, 124, 246], [244, 240, 255]],
    lardon:  [[200, 246, 255], [103, 232, 249], [34, 160, 196], [236, 254, 255]],
    artemis: [[255, 228, 200], [253, 186, 116], [214, 128, 58], [255, 247, 237]]
  };
  const cols = THEMES[page].map((c) => "rgb(" + c.join(",") + ")");
  const NX = 150, NZ = 84, DZ = 0.52, DU = 0.42, Z0 = 2.4, ZMAX = Z0 + NZ * DZ, CAMH = 2.6, SPEED = 1.1;
  let W = 0, H = 0, camX = 0, camXT = 0, camY = 0, camYT = 0;

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (reduce) draw(0);
  };

  const height = (u, z, t) =>
    0.9 * Math.sin(u * 0.35 + z * 0.18) + 0.7 * Math.cos(u * 0.21 - z * 0.09) +
    0.5 * Math.sin(z * 0.27) + 0.18 * Math.sin(t * 0.7 + u * 0.6 + z * 0.3);

  const draw = (ms) => {
    const t = ms / 1000;
    camX += (camXT - camX) * 0.04; camY += (camYT - camY) * 0.04;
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
        const sy = horizon + (f * (CAMH - height(u, zAbs, reduce ? 0 : t) * 0.55)) / zr;
        if (sy < -4 || sy > H + 4) continue;
        ctx.fillRect(sx - r / 2, sy - r / 2, r, r);
      }
    }
    ctx.globalAlpha = 1;
  };

  const loop = (ms) => { draw(ms); requestAnimationFrame(loop); };
  addEventListener("resize", resize);
  if (reduce) addEventListener("scroll", () => draw(0), { passive: true });
  else addEventListener("pointermove", (e) => {
    camXT = (e.clientX / W - 0.5) * 2.2;
    camYT = (e.clientY / H - 0.5) * -18;
  }, { passive: true });
  resize();
  if (!reduce) requestAnimationFrame(loop);
})();
