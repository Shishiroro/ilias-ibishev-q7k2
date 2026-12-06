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
    box.showModal();
  });
  box.addEventListener("click", (e) => { if (e.target === box || e.target.closest(".close")) box.close(); });
})();
