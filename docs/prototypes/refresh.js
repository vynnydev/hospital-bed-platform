/* The time of the last update and the button to read again, on the map and on the cleaning queue. Simulated: the clock of the prototype is fixed.
   It changes only its own line: no window closes, no text is lost and the focus stays. In the product the page also reads again when it
   comes back to the screen and every 30 seconds while it is visible. */
function freshness(host, { time = "14:20", fails }) {
  const ALERT = '<path d="M12 4l9 16H3zM12 10v4M12 17v.01"/>', AGAIN = '<path d="M20 5v5h-5M19.4 10a8 8 0 1 0 .6 4"/>', ico = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  host.innerHTML = `<p role="status"></p><button type="button">${ico(AGAIN)}<span></span></button>`;
  const [line, button] = host.children;
  const show = (text, label, failed) => { host.classList.toggle("failed", !!failed); line.innerHTML = `${failed ? ico(ALERT) : ""}<span>${text}</span>`; button.lastChild.textContent = label; };
  show(`Atualizado às ${time}`, "Atualizar");
  button.onclick = () => {
    if (button.getAttribute("aria-disabled")) return;
    button.setAttribute("aria-disabled", "true"); button.lastChild.textContent = "Atualizando…";
    setTimeout(() => {
      button.removeAttribute("aria-disabled");
      if (fails()) show(`Não foi possível atualizar. Os dados são das ${time}.`, "Tentar de novo", true); else show(`Atualizado agora, às ${time}`, "Atualizar");
    }, 600);
  };
}
