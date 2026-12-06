// Schematic approach scene for LARDON: a runway seen from the cockpit camera during the final approach,
// its ground-truth box (projected geometry) and a detector's predicted box, with sensor faults applied.
(() => {
  const FAULTS = {
    none: { fr: "Aucune faute", en: "No fault", sigma: .025, drop: 0 },
    fog: { fr: "Brouillard", en: "Fog", sigma: .11, drop: .04 },
    noise: { fr: "Bruit capteur", en: "Sensor noise", sigma: .07, drop: .01 },
    glare: { fr: "Surexposition", en: "Overexposure", sigma: .09, drop: .03 },
    pixels: { fr: "Pixels morts", en: "Dead pixels", sigma: .05, drop: 0 },
    frozen: { fr: "Image figée", en: "Frozen frame", sigma: .03, drop: 0 },
  };
  const ORDER = ["none", "fog", "noise", "glare", "pixels", "frozen"];

  function seeded(seed) {
    let s = seed % 2147483647;
    const next = () => (s = (s * 16807) % 2147483647) / 2147483647;
    return { next, gauss: () => Math.sqrt(-2 * Math.log(next() + 1e-9)) * Math.cos(2 * Math.PI * next()) };
  }

  // Ornstein-Uhlenbeck step: pulled back to mu, shaken by noise, like turbulence around the glide path.
  const ou = (x, mu, theta, sigma, dt, g) => x + theta * (mu - x) * dt + sigma * Math.sqrt(dt) * g;

  function mount(root) {
    const lang = document.documentElement.lang === "en" ? "en" : "fr";
    const canvas = root.querySelector("canvas");
    const ctx = canvas.getContext("2d");
    const hud = (k) => root.querySelector(`[data-hud=${k}]`);
    const picker = root.parentElement.querySelector(".faults");
    const auto = root.dataset.auto === "1";
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const rnd = seeded(20260611);
    const noiseTile = document.createElement("canvas");
    noiseTile.width = noiseTile.height = 128;
    {
      const n = noiseTile.getContext("2d"), img = n.createImageData(128, 128);
      for (let i = 0; i < img.data.length; i += 4) { const v = rnd.next() * 255; img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255; }
      n.putImageData(img, 0, 0);
    }
    const dead = Array.from({ length: 70 }, () => [rnd.next(), rnd.next(), 1 + rnd.next() * 2.5]);

    let W = 0, H = 0, dpr = 1;
    let fault = "none", faultSince = 0;
    let lat = 0, roll = 0, pitch = 0;
    let err = [0, 0, 0, 0];
    let frozenImage = null;
    let last = 0, running = false, clock = 0;

    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = canvas.clientWidth; H = canvas.clientHeight;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      frozenImage = null;
      draw(clock, 0);
    };

    function project(x, z, cam) {
      const sx = cam.cx + cam.f * (x - cam.x) / z;
      const sy = cam.y0 + cam.f * cam.h / z;
      const c = Math.cos(cam.roll), s = Math.sin(cam.roll);
      const dx = sx - W / 2, dy = sy - H * .42;
      return [W / 2 + dx * c - dy * s, H * .42 + dx * s + dy * c];
    }

    function scene(cam, d) {
      const g = ctx.createLinearGradient(0, cam.y0 - H * .4, 0, cam.y0);
      g.addColorStop(0, "#0b2342"); g.addColorStop(.62, "#3c5d84"); g.addColorStop(.93, "#d9a27a"); g.addColorStop(1, "#e8b88c");
      ctx.save();
      ctx.translate(W / 2, H * .42); ctx.rotate(cam.roll); ctx.translate(-W / 2, -H * .42);
      ctx.fillStyle = g; ctx.fillRect(-W, cam.y0 - H * 1.5, W * 3, H * 3);
      ctx.fillStyle = "#23261f"; ctx.fillRect(-W, cam.y0, W * 3, H * 2);
      ctx.restore();
      // fields: long strips converging to the horizon
      ctx.strokeStyle = "rgba(255,255,255,.05)"; ctx.lineWidth = 1;
      for (let x = -2400; x <= 2400; x += 300) {
        const a = project(x, 60, cam), b = project(x, 20000, cam);
        ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      }
      const Lr = 3000, Wr = 45;
      const c = [[-Wr / 2, d], [Wr / 2, d], [Wr / 2, d + Lr], [-Wr / 2, d + Lr]].map(([x, z]) => project(x, z, cam));
      ctx.fillStyle = "#4a4b47"; ctx.beginPath(); c.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = Math.max(1, W / 700);
      ctx.beginPath(); ctx.moveTo(...c[0]); ctx.lineTo(...c[3]); ctx.moveTo(...c[1]); ctx.lineTo(...c[2]); ctx.stroke();
      // threshold bars and centreline
      ctx.fillStyle = "rgba(255,255,255,.85)";
      for (let i = -3; i <= 3; i++) {
        if (!i) continue;
        const x0 = i * 5.4 - 1.5, q = [[x0, d + 6], [x0 + 3, d + 6], [x0 + 3, d + 50], [x0, d + 50]].map(([x, z]) => project(x, z, cam));
        ctx.beginPath(); q.forEach((p, k) => (k ? ctx.lineTo(...p) : ctx.moveTo(...p))); ctx.fill();
      }
      for (let z = d + 120; z < d + Lr; z += 110) {
        const a = project(0, z, cam), b = project(0, z + 45, cam);
        ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.lineWidth = Math.max(.6, 2.2 * cam.f / z);
        ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke();
      }
      // approach lights and edge lights
      for (let z = d - 900; z < d; z += 60) {
        const p = project(0, z, cam), r = Math.max(.8, 70 / z * cam.f / 300);
        ctx.fillStyle = "#ffe9b8"; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill();
      }
      for (let z = d; z < d + Lr; z += 60) for (const x of [-Wr / 2 - 2, Wr / 2 + 2]) {
        const p = project(x, z, cam), r = Math.max(.6, 45 / z * cam.f / 300);
        ctx.fillStyle = "#fff4dc"; ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, 7); ctx.fill();
      }
      const xs = c.map((p) => p[0]), ys = c.map((p) => p[1]);
      return [Math.max(0, Math.min(...xs)), Math.max(0, Math.min(...ys)), Math.min(W, Math.max(...xs)), Math.min(H, Math.max(...ys))];
    }

    function overlay(kind) {
      if (kind === "fog") {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, "rgba(200,205,210,.62)"); g.addColorStop(.45, "rgba(200,205,210,.5)"); g.addColorStop(1, "rgba(200,205,210,.32)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      } else if (kind === "noise") {
        ctx.globalAlpha = .28; ctx.fillStyle = ctx.createPattern(noiseTile, "repeat");
        ctx.save(); ctx.translate((rnd.next() * 128) | 0, (rnd.next() * 128) | 0); ctx.fillRect(-128, -128, W + 256, H + 256); ctx.restore();
        ctx.globalAlpha = 1;
      } else if (kind === "glare") {
        const g = ctx.createRadialGradient(W * .78, H * .18, 0, W * .78, H * .18, W * .7);
        g.addColorStop(0, "rgba(255,250,235,.95)"); g.addColorStop(.5, "rgba(255,245,225,.45)"); g.addColorStop(1, "rgba(255,245,225,.18)");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      } else if (kind === "pixels") {
        ctx.fillStyle = "#000";
        for (const [x, y, s] of dead) ctx.fillRect(x * W, y * H, s * W / 400, s * W / 400);
      }
    }

    const iou = (a, b) => {
      const ix = Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])), iy = Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const inter = ix * iy, ua = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter;
      return ua > 0 ? inter / ua : 0;
    };

    const fmt = (v, digits) => v.toLocaleString(lang === "en" ? "en-GB" : "fr-BE", { minimumFractionDigits: digits, maximumFractionDigits: digits });

    function draw(t, dt) {
      if (!W) return;
      const cycle = 16, p = (t % cycle) / cycle;
      const d = 5200 * (1 - p) ** 1.6 + 260;
      if (dt) {
        lat = ou(lat, 0, .6, 9, dt, rnd.gauss());
        roll = ou(roll, 0, 1.2, .05, dt, rnd.gauss());
        pitch = ou(pitch, 0, 1.5, 5, dt, rnd.gauss());
        const sg = FAULTS[fault].sigma;
        err = err.map((e) => ou(e, 0, 2.2, sg * 2.2, dt, rnd.gauss()));
      }
      const f = W * 1.7;
      const cam = { f, x: lat, h: d * Math.tan(3 * Math.PI / 180), cx: W / 2, y0: H * .34 + pitch * W / 800, roll };
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      let gt;
      if (fault === "frozen" && frozenImage) {
        // the truth keeps moving while the camera image stays still
        gt = scene(cam, d);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.drawImage(frozenImage, 0, 0);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      } else {
        gt = scene(cam, d);
        overlay(fault);
      }
      if (fault === "frozen" && !frozenImage) {
        frozenImage = document.createElement("canvas");
        frozenImage.width = canvas.width; frozenImage.height = canvas.height;
        frozenImage.getContext("2d").drawImage(canvas, 0, 0);
        frozenImage.box = gt;
      }
      const basis = fault === "frozen" && frozenImage ? frozenImage.box : gt;
      const bw = basis[2] - basis[0], bh = basis[3] - basis[1];
      const pred = [basis[0] + err[0] * bw, basis[1] + err[1] * bh, basis[2] + err[2] * bw, basis[3] + err[3] * bh];
      const lw = Math.max(1.5, W / 420);
      ctx.setLineDash([lw * 3, lw * 2.5]);
      ctx.lineWidth = lw * 2.6; ctx.strokeStyle = "rgba(5,10,20,.55)"; ctx.strokeRect(gt[0], gt[1], gt[2] - gt[0], gt[3] - gt[1]);
      ctx.lineWidth = lw; ctx.strokeStyle = "#7fe3ff"; ctx.strokeRect(gt[0], gt[1], gt[2] - gt[0], gt[3] - gt[1]);
      ctx.setLineDash([]);
      const missed = FAULTS[fault].drop && ((t * 7) % 1) < FAULTS[fault].drop * 6;
      let score = 0;
      if (!missed) {
        ctx.strokeStyle = "#ff4b4f"; ctx.lineWidth = lw * 1.3;
        ctx.strokeRect(pred[0], pred[1], pred[2] - pred[0], pred[3] - pred[1]);
        score = iou(gt, pred);
      }
      hud("dist").textContent = `${fmt(d / 1000, 1)} km`;
      hud("iou").textContent = missed ? (lang === "en" ? "runway not detected" : "piste non détectée") : `IoU ${fmt(score, 2)}`;
      hud("iou").classList.toggle("bad", missed || score < .5);
      hud("fault").textContent = FAULTS[fault][lang];
    }

    function setFault(k) {
      fault = k; faultSince = clock; frozenImage = null;
      if (picker) picker.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.f === k));
      if (!running) draw(clock, 0);
    }
    if (picker) {
      picker.innerHTML = ORDER.map((k) => `<button type="button" data-f="${k}" aria-pressed="${k === fault}">${FAULTS[k][lang]}</button>`).join("");
      picker.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) setFault(b.dataset.f); });
    }

    function frame(now) {
      if (!running) return;
      const dt = Math.max(0, Math.min(.05, (now - last) / 1000 || 0));
      last = now; clock += dt;
      if (auto && clock - faultSince > 3.6) setFault(ORDER[(ORDER.indexOf(fault) + 1) % ORDER.length]);
      draw(clock, dt);
      requestAnimationFrame(frame);
    }
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    clock = 9;
    if (reduce) { resize(); return; }
    const io = new IntersectionObserver((es) => {
      const vis = es.some((e) => e.isIntersecting);
      if (vis && !running) { running = true; last = performance.now(); requestAnimationFrame(frame); }
      if (!vis) running = false;
    });
    io.observe(root);
  }

  document.querySelectorAll(".approach").forEach(mount);
})();
