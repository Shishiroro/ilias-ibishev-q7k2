// Point-cloud terrain behind every page (canvas#bg), seen from an aircraft on approach.
// On the home page (data-runway) the flight leads to a lit runway, framed by a detection box: the subject of LARDON.
// Cost is kept low: 30 frames per second, a capped resolution, and no drawing once the page is scrolled past the
// first screen, while a video plays, or when the visitor pauses it (remembered) or asks for reduced motion.
(() => {
  const cv = document.getElementById("bg");
  const ctx = cv && cv.getContext && cv.getContext("2d");
  if (!ctx) return;
  const page = document.documentElement.dataset.page || "home";
  const runway = "runway" in cv.dataset;
  const label = cv.dataset.runway || "";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const button = document.getElementById("pause");
  const TINTS = {
    home: ["#F4E9D4", "#AEB3E8", "#7C82C4", "#FFFFFF"],
    lardon: ["#FFC4CC", "#E2475E", "#A02A42", "#FFEAEE"],
    artemis: ["#ECC49E", "#C47A45", "#8A5A34", "#FCE8D2"]
  };
  const cols = TINTS[page] || TINTS.home;
  const NX = 140, NZ = 84, DZ = 0.52, DU = 0.42, Z0 = 2.4, DEPTH = NZ * DZ, CAMH = 2.6, SPEED = 1.5;
  const HALF = 2, LENGTH = 22, FAR = 40, NEAR = 5.5, CYCLE = (FAR - NEAR) / SPEED; // the runway: half width, length, and where the approach starts and ends
  const LENS = 150;
  let W = 0, H = 0, camX = 0, camXT = 0, camY = 0, camYT = 0, mx = -9999, my = -9999, lx = -9999, ly = -9999;
  let time = motion.matches ? 16 : 8, last = 0, raf = 0, video = false, stopped = false;
  try { stopped = localStorage.getItem("fond") === "pause"; } catch {}

  const smooth = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  const height = (u, z) => {
    const h = 0.9 * Math.sin(u * 0.35 + z * 0.18) + 0.7 * Math.cos(u * 0.21 - z * 0.09) + 0.5 * Math.sin(z * 0.27);
    return runway ? h * smooth((Math.abs(u) - 2.8) / 5) : h; // a flat valley leads to the runway
  };

  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    const wide = W > 820;
    const cx = W * (runway && wide ? 0.74 : 0.5), f = Math.max(W, H * 1.2) * (runway && wide ? 0.5 : 0.55);
    const horizon = H * (runway && !wide ? 0.66 : 0.54) - (f * CAMH) / (Z0 + DEPTH) + 4 + camY; // the farthest points meet the horizon of the sky (site.css)
    const travel = time * SPEED;
    const X = (u, z) => cx + (f * (u - camX)) / z, Y = (h, z) => horizon + (f * (CAMH - h)) / z;
    const near = FAR - (time % CYCLE) * SPEED, far = near + LENGTH;
    const show = runway ? smooth((FAR - near) / 6) * smooth((near - NEAR) / 2.5) : 0;
    const scanZ = Z0 + DEPTH - ((time * 6.5) % (DEPTH + 8));
    for (let j = 0; j < NZ; j++) {
      const z = (((j * DZ - travel) % DEPTH) + DEPTH) % DEPTH + Z0;
      const fade = Math.min(1, (z - Z0) / 2) * Math.pow(1 - (z - Z0) / DEPTH, 0.5);
      if (fade < 0.02) continue;
      const scan = Math.max(0, 1 - Math.abs(z - scanZ) / 1.4);
      const r = Math.max(1.1, Math.min(3.2, 8.5 / z)) * (1 + scan * 0.6);
      ctx.fillStyle = scan > 0.05 ? cols[3] : z < 9 ? cols[0] : z < 20 ? cols[1] : cols[2];
      ctx.globalAlpha = Math.min(1, fade * (0.8 + scan * 0.8));
      const onRunway = show > 0.3 && z > near && z < far;
      for (let i = 0; i < NX; i++) {
        const u = (i - NX / 2) * DU * (1 + z * 0.04);
        if (onRunway && Math.abs(u) < HALF + 0.15) continue;
        let x = X(u, z), y = Y(height(u, z + travel) * 0.55, z), s = r;
        if (x < -4 || x > W + 4 || y < -4 || y > H + 4) continue;
        const dx = x - lx, dy = y - ly, d2 = dx * dx + dy * dy;
        if (d2 < LENS * LENS) { const k = (1 - Math.sqrt(d2) / LENS) ** 2; x += dx * k * 0.12; y -= k * 28; s *= 1 + k * 1.5; }
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
    if (runway && wide) { // quieter points behind the introduction
      const g = ctx.createLinearGradient(W * 0.3, 0, W * 0.58, 0);
      g.addColorStop(0, "rgba(0,0,0,.72)"); g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalCompositeOperation = "destination-out"; ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = "source-over";
    }
    if (show > 0.01) {
      const light = (u, z, c, k = 1) => {
        if (z < Z0) return;
        const s = Math.max(1.6, Math.min(7, 24 / z)) * k, x = X(u, z), y = Y(0, z);
        ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, s / 2, 0, 7); ctx.fill();
      };
      const quad = (u0, u1, z0, z1, c) => {
        ctx.fillStyle = c; ctx.beginPath();
        ctx.moveTo(X(u0, z0), Y(0, z0)); ctx.lineTo(X(u1, z0), Y(0, z0)); ctx.lineTo(X(u1, z1), Y(0, z1)); ctx.lineTo(X(u0, z1), Y(0, z1)); ctx.fill();
      };
      ctx.globalAlpha = show;
      quad(-HALF, HALF, near, far, "#05070F");
      for (let n = -4; n <= 4; n++) if (n) quad(n * 0.4 - 0.12, n * 0.4 + 0.12, near + 0.4, near + 2, "#E9E6DC");  // threshold stripes
      for (let z = near + 3; z < far - 1; z += 1.9) quad(-0.05, 0.05, z, z + 1, "#E9E6DC");                        // centreline
      for (let z = near; z <= far; z += 1.25) { light(-HALF - 0.1, z, "#FFE7B3"); light(HALF + 0.1, z, "#FFE7B3"); }
      for (let n = -5; n <= 5; n++) { light(n * 0.4, near - 0.15, "#63E6A4", 0.9); light(n * 0.4, far, "#FF5A5A", 0.7); }
      for (let z = near - 1.4, n = 0; n < 7; z -= 1.1, n++) { light(0, z, "#FFFFFF"); if (n === 3) for (const u of [-0.9, -0.6, -0.3, 0.3, 0.6, 0.9]) light(u, z, "#FFFFFF"); }
      for (let n = 0; n < 4; n++) light(-HALF - 0.8 - n * 0.32, near + 2.4, n < 2 ? "#FF5A5A" : "#FFFFFF", 1.25); // PAPI: two red, two white, on the glide path
      const pad = 8, x0 = X(-HALF, near) - pad, x1 = X(HALF, near) + pad, y0 = Y(0, far) - pad, y1 = Y(0, near) + pad;
      const c = Math.min(22, (x1 - x0) / 4, (y1 - y0) / 2.4);
      ctx.strokeStyle = "#FFDFA0"; ctx.lineWidth = 2; ctx.beginPath();
      for (const [x, y, a, b] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { ctx.moveTo(x + a * c, y); ctx.lineTo(x, y); ctx.lineTo(x, y + b * c); }
      ctx.stroke();
      ctx.font = '13px "B612 Mono", monospace'; ctx.textBaseline = "middle";
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = "#FFDFA0"; ctx.fillRect(x0 - 1, y0 - 25, tw, 22);
      ctx.fillStyle = "#1B1607"; ctx.fillText(label, x0 + 6, y0 - 13.5);
    }
    ctx.globalAlpha = 1;
  };

  const running = () => !stopped && !motion.matches && !video && scrollY < innerHeight;
  const tick = (ms) => {
    raf = 0;
    if (!running()) return;
    raf = requestAnimationFrame(tick);
    if (ms - last < 30) return;
    time += Math.min(0.1, (ms - last) / 1000); last = ms;
    camX += (camXT - camX) * 0.07; camY += (camYT - camY) * 0.07;
    lx += (mx - lx) * 0.3; ly += (my - ly) * 0.3;
    draw();
  };
  const wake = () => { if (!raf && running()) raf = requestAnimationFrame(tick); };
  const dim = () => { cv.style.opacity = Math.max(0.16, (runway ? 1 : 0.5) - scrollY / (innerHeight * 0.9)); };
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    if (w === W && Math.abs(h - H) < 120) return; // ignore the address bar of phones
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    W = w; H = h; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); draw();
  };

  if (button) {
    const show = () => { button.hidden = motion.matches; button.textContent = stopped ? button.dataset.play : button.dataset.pause; };
    button.addEventListener("click", () => {
      stopped = !stopped;
      try { localStorage.setItem("fond", stopped ? "pause" : "lecture"); } catch {}
      show(); wake();
    });
    motion.addEventListener("change", show); show();
  }
  motion.addEventListener("change", wake);
  addEventListener("resize", resize);
  addEventListener("scroll", () => { dim(); wake(); }, { passive: true });
  addEventListener("pointermove", (e) => {
    camXT = (e.clientX / W - 0.5) * 1.2; camYT = (e.clientY / H - 0.5) * -14;
    if (e.pointerType === "mouse") { if (lx < -999) { lx = e.clientX; ly = e.clientY; } mx = e.clientX; my = e.clientY; }
  }, { passive: true });
  for (const type of ["play", "pause", "ended"]) document.addEventListener(type, () => { video = [...document.querySelectorAll("video")].some((v) => !v.paused && !v.ended); wake(); }, true);
  if (document.fonts) document.fonts.load('13px "B612 Mono"').then(draw, () => {});
  dim(); resize(); wake();
})();
