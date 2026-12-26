// The chapters of the Artemis demo: each button jumps to its moment, and the current one is marked.
(() => {
  const film = document.getElementById("film"), list = document.getElementById("chaps");
  if (!film || !list) return;
  const buttons = [...list.querySelectorAll("button")];
  const start = (b) => Number(b.dataset.t);
  const go = (t) => { film.currentTime = t + .05; film.play().catch(() => {}); };
  list.hidden = false;
  let wanted = null;
  film.addEventListener("loadedmetadata", () => { if (wanted !== null) { go(wanted); wanted = null; } });
  list.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    if (film.readyState > 0) return go(start(b));
    wanted = start(b); // the film is only downloaded once someone asks for it
    film.preload = "auto";
    film.load();
  });
  film.addEventListener("timeupdate", () => {
    const now = buttons.filter((b) => film.currentTime >= start(b)).pop();
    buttons.forEach((b) => b === now ? b.setAttribute("aria-current", "step") : b.removeAttribute("aria-current"));
  });
})();
