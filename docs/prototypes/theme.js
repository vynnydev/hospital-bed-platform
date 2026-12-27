/* Light and dark themes, and the grid behind the pages. Shared by the four prototypes.
   Loaded in the <head>, so the page never flashes in the wrong theme. */
const DEFAULT_THEME = "dark";
const root = document.documentElement;

/* The choice is kept in this browser. Storage can be blocked, and the page still works. */
const saved = { get() { try { return localStorage.getItem("theme"); } catch { return null; } },
  set(theme) { try { localStorage.setItem("theme", theme); } catch { /* not saved */ } } };
root.dataset.theme = ["light", "dark"].includes(saved.get()) ? saved.get() : DEFAULT_THEME;

/* The simulated session. No password is read, kept or sent. A real product checks the session on the server. */
const session = {
  open(days) { const until = Date.now() + (days || 1) * 864e5; (days ? localStorage : sessionStorage).setItem("session", until); },
  close() { localStorage.removeItem("session"); sessionStorage.removeItem("session"); },
  /* With the storage blocked there is no way to sign in, so the prototype stays open. */
  get active() { try { return Math.max(localStorage.getItem("session"), sessionStorage.getItem("session")) > Date.now(); } catch { return true; } },
};
const pageFile = location.pathname.split("/").pop();
if (pageFile !== "login.html" && !session.active) location.replace(`login.html?volta=${encodeURIComponent(pageFile + location.search + location.hash)}`);

document.addEventListener("DOMContentLoaded", () => {
  const button = document.createElement("button");
  const show = () => {
    const dark = root.dataset.theme === "dark";
    button.setAttribute("aria-label", dark ? "Usar tema claro" : "Usar tema escuro");
    button.title = button.getAttribute("aria-label");
    button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${dark
      ? '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'
      : '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'}</svg>`;
  };
  Object.assign(button, { type: "button", className: "theme", onclick() {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    saved.set(root.dataset.theme);
    show();
  } });
  show();
  const tools = document.createElement("div"), simulated = document.querySelector(".simulated");
  tools.className = "tools";
  simulated.replaceWith(tools);
  tools.append(simulated, button);
  drawGrid();
});

/* A quiet grid. Near the mouse it gets brighter, and a dot walks to the closest crossing.
   Nothing moves by itself. To remove the effect, delete this function and its call. */
function drawGrid() {
  const CELL = 48, HALF = 150;
  const layers = [document.body, document.querySelector("header")].map((parent) => {
    const grid = document.createElement("div");
    grid.className = "grid";
    grid.setAttribute("aria-hidden", "true");
    grid.innerHTML = '<i class="glow"></i><i class="dot"></i>';
    parent.prepend(grid);
    return grid;
  });
  if (!matchMedia("(hover: hover) and (prefers-reduced-motion: no-preference)").matches) return;
  let frame = 0, x = 0, y = 0;
  addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    [x, y] = [event.pageX, event.pageY];
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      for (const grid of layers) {
        const [glow, dot] = grid.children;
        glow.style.transform = `translate(${x - HALF}px, ${y - HALF}px)`;
        glow.style.backgroundPosition = `${HALF - x}px ${HALF - y}px`;
        dot.style.transform = `translate(${Math.round(x / CELL) * CELL}px, ${Math.round(y / CELL) * CELL}px)`;
        grid.classList.add("on");
      }
    });
  }, { passive: true });
  root.addEventListener("pointerleave", () => layers.forEach((grid) => grid.classList.remove("on")));
}
