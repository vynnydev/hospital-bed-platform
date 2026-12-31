/* What is still expected today: who arrives, who leaves and who changes bed. It only shows; each action stays on its own screen.
   Everything is invented. Rules: docs/domain/bed-states.md. A reservation for another day is out of phase 1 (section 5). */
(() => {
  const UNIT = currentUnit("hospital"), $ = (id) => document.getElementById(id), NOW = "14:20";
  const TRIALS = { ok: "tudo certo", failed: "o servidor não respondeu", empty: "nada previsto" };
  /* A bed keeps the icon of its state. What is not a state of a bed has its own icon and colour, so it is never read as one. */
  const OTHER = { no_bed: ["--muted", BED_ICON.bed], waiting: ["--muted", '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'], moving: ["--accent", '<path d="M4 12h16M14 6l6 6-6 6"/>'] };
  const icon = (s) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${OTHER[s]?.[1] ?? STATES[s].icon}</svg>`;
  const minutes = (time) => { const [h, m] = time.split(":").map(Number); return h * 60 + m; };
  const waited = (time) => { const m = minutes(NOW) - minutes(time); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`; };
  const beds = bedsIn(UNIT), bedOf = (id) => beds.find((b) => b.id === id), nameIn = (id) => occupant(bedOf(id)).name;

  /* The same invented requests of admission.js and transfers.js. In the product the three screens read one service. */
  const REQUESTS = [["Íris Modelo", "Clínica médica", "11:10"], ["Davi Exemplo", "Clínica médica", "11:55"], ["Nina Amostra", "Cirurgia", "12:30"], ["Ariel Modelo", "Clínica médica", "12:50"], ["Tomás Ensaio", "Terapia intensiva", "13:05"], ["Noa Ensaio", "Clínica médica", "13:25"], ["Lia Exemplo", "Pediatria", "13:40"], ["Rui Amostra", null, "14:05"]].map(([name, specialty, asked]) => ({ name, specialty, asked }));
  const TRANSFERS = UNIT.id !== "modelo" ? [] : [{ from: "303-B", to: "302-A", state: "in_progress", time: "14:05" }, { from: "212-A", to: "216-A", state: "approved", time: "15:05" }, { from: "211-A", state: "pending", time: "11:20" }, { from: "201", state: "pending", time: "12:40" }, { from: "315-B", state: "pending", time: "13:35" }]
    .filter((t) => bedOf(t.from)?.state === "occupied" && (!t.to || bedOf(t.to)?.state === "reserved"));

  /* A bed reserved by a transfer is not an arrival: the patient is already in the hospital. */
  const reserved = beds.filter((b) => b.state === "reserved" && !TRANSFERS.some((t) => t.to === b.id)), leaving = beds.filter((b) => b.code === "D"), expected = beds.filter((b) => b.code === "H");
  const areaFor = (specialty) => beds.find((b) => specialty && SPECIALTY[b.area] === specialty)?.area;

  const bedLink = (id) => `<a href="bed-map.html?unidade=${UNIT.id}#${id}">Leito ${id}</a>`, many = (n, one, more) => `${n} ${n === 1 ? one : more}`;
  const row = (state, main, soft) => `<li style="--c:var(${OTHER[state]?.[0] ?? `--${state}`})">${icon(state)}<div><p>${main}</p><p class="soft">${soft}</p></div></li>`;
  const lane = (id, title, count, hint, rows, none, link) => `<section aria-labelledby="lane-${id}"><h2 id="lane-${id}">${title} (${count})</h2><p class="hint">${hint}</p>${rows.length ? `<ul class="moves">${rows.join("")}</ul>` : `<div class="none">${none}</div>`}${link}</section>`;
  const foot = (page, label) => shell.user.pages.includes(page) ? `<p class="lane-link"><a href="${page}.html?unidade=${UNIT.id}">${label}</a></p>` : "";

  /* Facts by area. It does not foresee the end of the day: that is the "what if" screen. */
  function balance(arrivals) {
    const areas = [...new Set(beds.map((b) => b.area))], inArea = (list, area) => list.filter((b) => b.area === area).length, asked = (area) => REQUESTS.filter((r) => areaFor(r.specialty) === area).length;
    const lost = REQUESTS.filter((r) => !areaFor(r.specialty)).length, out = [...leaving, ...expected];
    const line = (name, ...n) => `<tr><th scope="row">${name}</th>${n.map((x) => `<td>${x}</td>`).join("")}</tr>`;
    return `<section class="balance"><table><caption>Por área</caption><thead><tr><th scope="col">Área</th><th scope="col">Livres agora</th><th scope="col">Entradas</th><th scope="col">Saídas</th></tr></thead><tbody>${areas.map((a) => line(a, countOf(beds.filter((b) => b.area === a), "available"), inArea(reserved, a) + asked(a), inArea(out, a))).join("")}${line("Hospital inteiro", countOf(beds, "available"), arrivals, out.length)}</tbody></table>
      <p>${lost ? `${many(lost, "pedido não tem", "pedidos não têm")} área definida aqui e só ${lost === 1 ? "aparece" : "aparecem"} no total. ` : ""}Depois da saída, o leito ainda passa por limpeza e liberação.</p></section>`;
  }

  let trial = "ok";
  function draw() {
    if (trial !== "ok") $("screen").innerHTML = "";
    if (trial === "failed") { $("top").innerHTML = '<div class="none"><b>Não foi possível carregar os movimentos</b>O servidor não respondeu. Nada foi perdido.<br><button type="button" class="go" id="retry">Tentar de novo</button></div>'; return; }
    if (trial === "empty") { $("top").innerHTML = "<div class=\"none\"><b>Nada mais previsto para hoje</b>Um pedido, uma alta ou uma transferência aparece aqui assim que for registrado.</div>"; return; }
    const arrivals = reserved.length + REQUESTS.length, STAGE = { in_progress: (t) => ["moving", `A caminho do ${bedLink(t.to).replace("Leito ", "leito ")}, há ${waited(t.time)}`], approved: (t) => ["reserved", `Aprovada para o ${bedLink(t.to).replace("Leito ", "leito ")}, reserva até ${t.time}`], pending: (t) => ["waiting", `Espera aprovação há ${waited(t.time)}`] };
    $("top").innerHTML = balance(arrivals);
    $("screen").innerHTML = `<div class="lanes">${lane("in", "Entradas", arrivals, "Reservas primeiro, depois os pedidos por hora de chegada.",
      [...reserved.map((b) => row("reserved", `<b>${escapeText(occupant(b).name)}</b>`, `${bedLink(b.id)} reservado até 15:40. ${b.area}`)), ...REQUESTS.map((r) => row("no_bed", `<b>${escapeText(r.name)}</b>`, `Sem leito, espera há ${waited(r.asked)}. ${r.specialty ?? "Especialidade não informada"}`))],
      "Ninguém espera leito.", foot("bed-map", "Escolher um leito livre no mapa"))}${lane("out", "Saídas", leaving.length + expected.length, "Quem já teve alta vem primeiro.",
      [...leaving.map((b) => [b, "Alta dada, falta sair"]), ...expected.map((b) => [b, "Alta prevista para hoje"])].map(([b, text]) => row("occupied", `<b>${escapeText(occupant(b).name)}</b>`, `${bedLink(b.id)}. ${text}. ${b.area}`)),
      "Nenhuma alta prevista para hoje.", foot("history", "Ver o que já aconteceu hoje"))}${lane("change", "Transferências", TRANSFERS.length, "Trocas de leito dentro do hospital.",
      TRANSFERS.map((t) => { const [state, text] = STAGE[t.state](t); return row(state, `<b>${escapeText(nameIn(t.from))}</b>`, `Sai do ${bedLink(t.from).replace("Leito ", "leito ")}. ${text}`); }),
      "Nenhuma transferência aberta.", foot("transfers", "Abrir Transferências"))}</div>`;
  }
  $("unit").textContent = `${UNIT.name}, unidade fictícia`;
  $("trial").innerHTML = Object.entries(TRIALS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
  $("trial").onchange = (e) => { trial = e.target.value; draw(); $("hear").textContent = $("top").querySelector(".none b")?.textContent ?? ""; };
  $("top").addEventListener("click", (e) => { if (e.target.id !== "retry") return; trial = $("trial").value = "ok"; draw(); $("hear").textContent = "Movimentos carregados."; const title = $("lane-in"); title.tabIndex = -1; title.focus({ preventScroll: true }); });
  shell.onUser(draw); draw();
})();
