// Opens a figure or screenshot full size in a dialog; without script the link opens the image itself.
(() => {
  const box = document.getElementById("lightbox");
  if (!box || !box.showModal) return;
  const img = box.querySelector("img");
  document.addEventListener("click", (e) => {
    const link = e.target.closest("a.zoom");
    if (!link) return;
    e.preventDefault();
    const small = link.querySelector("img");
    img.src = link.href;
    img.alt = small ? small.alt : "";
    img.classList.toggle("wideimg", !!small && small.width > small.height * 1.3); // on phones, wide diagrams fill the height and scroll sideways
    box.showModal();
  });
  box.addEventListener("click", (e) => { if (e.target === box || e.target.closest(".close")) box.close(); });
})();

// The detection video plays, muted, only while it is on screen.
(() => {
  const vids = document.querySelectorAll("video.autoplay");
  if (!vids.length || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause();
  }), { threshold: .4 });
  vids.forEach((v) => io.observe(v));
})();
