/* The history of the beds (BED-22): who changed what, when and why. Everything is invented; the past is written here by fixed rules.
   Like the real audit (ADR 0007), it never shows the name of the patient, and nobody edits it. */
(() => {
  const UNIT = currentUnit("hospital"), $ = (id) => document.getElementById(id), NOW = new Date(2026, 11, 26, 14, 20), MINUTE = 6e4, DAY = 864e5;
  const icon = (s) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${STATES[s].icon}</svg>`;
  /* Always a person and the profile, never only a team. Only the end of a deadline has no person. */
  const MANAGERS = ["Paulo Serra", "Marta Modelo"].map((n) => `${n}, gestão de leitos`), NURSES = ["Diego Martins", "Joana Ensaio"].map((n) => `${n}, enfermagem`), CLEANERS = ["Sônia Alves", "Ivo Modelo"].map((n) => `${n}, limpeza`), SYSTEM = "Sistema, sem ação de uma pessoa";
  const KINDS = { admission: "Internação e saída", transfer: "Transferência", reserve: "Reserva", cleaning: "Limpeza e liberação", block: "Bloqueio" };
  const PERIODS = [[1, "Hoje"], [7, "7 dias"], [30, "30 dias"]], TRIALS = { ok: "tudo certo", loading: "carregando", failed: "o servidor não respondeu", empty: "nenhuma mudança" }, PAGE = 20;

  /* ---------- The invented past ---------- */
  const at = (day, time) => { const [d, m] = day.split("/").map(Number), [h, min] = time.split(":").map(Number); return new Date(2026, m - 1, d, h, min); };
  /* What the other prototypes already show about these beds of the model hospital. From the newest to the oldest. */
  const KNOWN = UNIT.id !== "modelo" ? {} : {
    "211-B": [
      ["26/12", "09:15", "occupied", "admission", "Alta prevista confirmada para hoje", NURSES[0]], ["24/12", "16:40", "occupied", "admission", "Alta prevista mudou de 28/12 para 26/12", NURSES[0]],
      ["21/12", "10:20", "occupied", "admission", "Paciente internado", MANAGERS[0]], ["21/12", "09:05", "reserved", "reserve", "Leito reservado", MANAGERS[0], "Chegada prevista para as 10h"],
      ["21/12", "08:10", "available", "cleaning", "Leito liberado", NURSES[0]], ["21/12", "07:45", "awaiting_release", "cleaning", "Limpeza concluída", CLEANERS[0]], ["21/12", "07:10", "cleaning", "cleaning", "Limpeza iniciada", CLEANERS[0]],
      ["20/12", "17:30", "awaiting_cleaning", "block", "Leito desbloqueado", MANAGERS[0]], ["20/12", "11:00", "blocked", "block", "Leito bloqueado", MANAGERS[0], "Manutenção: troca da grade lateral"], ["20/12", "10:20", "available", "cleaning", "Leito liberado", NURSES[1]],
    ],
    "105-A": [["26/12", "14:10", "awaiting_cleaning", "cleaning", "Limpeza reprovada", NURSES[0], "Piso ainda molhado perto da janela"], ["26/12", "13:55", "awaiting_release", "cleaning", "Limpeza concluída", CLEANERS[1]], ["26/12", "13:20", "cleaning", "cleaning", "Limpeza iniciada", CLEANERS[1]], ["26/12", "12:45", "awaiting_cleaning", "admission", "Saída confirmada", NURSES[1], "Alta"]],
    "217-A": [["26/12", "13:50", "awaiting_cleaning", "transfer", "Paciente transferido para o leito 212-B", MANAGERS[0]]],
    "212-B": [["26/12", "13:50", "occupied", "transfer", "Paciente recebido do leito 217-A", MANAGERS[0]], ["26/12", "13:10", "reserved", "transfer", "Transferência aprovada, leito reservado", MANAGERS[0]]],
    "216-A": [["26/12", "13:05", "reserved", "transfer", "Transferência aprovada, leito reservado", MANAGERS[0], "Vem do leito 212-A"]],
    "302-A": [["26/12", "13:40", "reserved", "transfer", "Transferência aprovada, leito reservado", MANAGERS[0], "Vem do leito 303-B"]],
    "214-B": [["26/12", "13:50", "available", "reserve", "Reserva vencida, leito livre de novo", SYSTEM], ["26/12", "11:50", "reserved", "transfer", "Transferência aprovada, leito reservado", MANAGERS[0], "Vem do leito 211-A"]],
  };
  const REASONS = ["Manutenção: troca de lâmpada", "Manutenção: ajuste da cama", "Isolamento do quarto"], LEAVING = ["Alta", "Alta", "Alta", "Transferência para outro hospital", "Desistência do tratamento"];
  /* Before each state comes the only state the rules allow, back to 30 days ago. */
  function pastOf(bed) {
    const seed = parseInt(bed.room) + (bed.letter === "B" ? 3 : 0); let random = seed * 7919 % 2147483647;
    const next = (n) => (random = random * 48271 % 2147483647) % n, one = (list) => list[next(list.length)], limit = NOW - 30 * DAY, events = [];
    let state = bed.state, time;
    const add = (kind, text, by, reason) => events.push({ bed: bed.id, area: bed.area, state, kind, text, by, reason, time: new Date(time) });
    const known = KNOWN[bed.id];
    if (known) {
      for (const [day, clock, s, kind, text, by, reason] of known) { state = s; time = +at(day, clock); add(kind, text, by, reason); }
      state = state === "available" ? "awaiting_release" : state === "blocked" || state === "reserved" ? "available" : state === "occupied" ? "available" : "occupied"; time -= (20 + next(60)) * MINUTE;
    } else time = state === "occupied" ? NOW - (seed % 6 + 1) * DAY - next(300) * MINUTE : NOW - (state === "blocked" ? 26 * 60 : seed % 5 * 10 + 10) * MINUTE;
    if (!known && bed.code === "D") { const admitted = time; time = NOW - (50 + next(90)) * MINUTE; add("admission", "Alta dada", one(NURSES)); time = admitted; }
    while (time > limit) {
      if (state === "available") { add("cleaning", "Leito liberado", one(NURSES)); state = "awaiting_release"; time -= (8 + next(25)) * MINUTE; }
      else if (state === "awaiting_release") { add("cleaning", "Limpeza concluída", one(CLEANERS)); state = "cleaning"; time -= (20 + next(30)) * MINUTE; }
      else if (state === "cleaning") { add("cleaning", "Limpeza iniciada", one(CLEANERS)); state = "awaiting_cleaning"; time -= (10 + next(70)) * MINUTE; }
      else if (state === "awaiting_cleaning") {
        if (next(9) === 0) { add("block", "Leito desbloqueado", one(MANAGERS)); state = "blocked"; time -= (3 + next(20)) * 60 * MINUTE; }
        else { add("admission", "Saída confirmada", one(NURSES), one(LEAVING)); state = "occupied"; time -= (1 + next(5)) * DAY + next(400) * MINUTE; }
      }
      else if (state === "occupied") { const alert = next(7) === 0; add("admission", alert ? "Paciente internado, com alerta de especialidade" : "Paciente internado", one(MANAGERS), alert ? "Único leito livre no momento" : undefined); state = next(3) ? "available" : "reserved"; time -= (15 + next(state === "reserved" ? 90 : 300)) * MINUTE; }
      else if (state === "reserved") { add("reserve", "Leito reservado", one(MANAGERS), "Chegada prevista para o mesmo dia"); state = "available"; time -= (10 + next(200)) * MINUTE; }
      else { add("block", "Leito bloqueado", one(MANAGERS), bed.code === "I" ? "Isolamento do quarto" : one(REASONS)); state = "available"; time -= (30 + next(300)) * MINUTE; }
    }
    /* The state before each change is the one of the event that came before it. */
    return events.map((e, i) => ({ ...e, from: events[i + 1]?.state ?? null }));
  }
  const beds = areasOf(UNIT).flatMap(({ floor, area }) => bedsOf(area).map((b) => ({ ...b, floor: floor.name }))), all = beds.flatMap(pastOf).sort((a, b) => b.time - a.time);

  /* ---------- The screen ---------- */
  const view = { days: 1, bed: "", kind: "", who: "", shown: PAGE, trial: "ok" };
  const clock = (d) => d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }), date = (d) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }), midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const dayName = (d) => { const n = Math.round((midnight(NOW) - midnight(d)) / DAY); return `${n === 0 ? "Hoje, " : n === 1 ? "Ontem, " : ""}${date(d)}`; };
  const found = () => view.trial === "empty" ? [] : all.filter((e) => e.time >= midnight(NOW) - (view.days - 1) * DAY && (!view.bed || e.bed === view.bed) && (!view.kind || e.kind === view.kind) && (!view.who || e.by === view.who));
  const change = (e) => e.from && e.from !== e.state ? `De ${STATES[e.from].label.toLowerCase()} para ${STATES[e.state].label.toLowerCase()}` : `Continua ${STATES[e.state].label.toLowerCase()}`;
  const step = (e) => `<li class="step" style="--c:var(--${e.state})"><time datetime="${date(e.time).split("/").reverse().join("-")}T${clock(e.time)}">${clock(e.time)}</time><span class="spot">${icon(e.state)}</span><div class="what"><div><p>${view.bed ? "" : `<button type="button" class="bed-link" data-bed="${e.bed}" aria-label="Ver só o leito ${e.bed}">Leito ${e.bed}</button>. `}${view.bed ? `<b>${e.text}</b>` : e.text}</p>
    ${e.reason ? `<p class="why-line">Motivo: ${escapeText(e.reason)}</p>` : ""}<p class="soft">${change(e)}</p></div><p class="soft">${e.by}</p></div></li>`;
  /* One card for each day. When the page cuts a day, the card says how many of its changes are in sight. */
  function dayCard(day, page, list) {
    const seen = page.filter((e) => dayName(e.time) === day), n = list.filter((e) => dayName(e.time) === day).length;
    return `<section class="day" aria-label="${day}"><div class="day-head"><h2>${day}</h2><p class="soft">${seen.length < n ? `${seen.length} de ` : ""}${n} ${n === 1 ? "mudança" : "mudanças"}</p></div><ul class="steps">${seen.map(step).join("")}</ul></section>`;
  }
  const LOADING = `<div class="day waiting" aria-hidden="true"><div class="day-head"><i></i></div>${"<div class='step'><i></i><i class='spot'></i><div><i></i><i></i></div></div>".repeat(5)}</div>`;
  function draw() {
    const list = found(), page = list.slice(0, view.shown), days = [...new Set(page.map((e) => dayName(e.time)))], bed = beds.find((b) => b.id === view.bed), last = bed && all.filter((e) => e.bed === bed.id).find((e) => e.from !== e.state);
    $("period").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.days) === view.days));
    for (const id of ["bed", "kind", "who"]) $(id).value = view[id];
    $("now").innerHTML = bed ? `<div><h2>Leito ${bed.id}</h2><p style="--c:var(--${bed.state})">${icon(bed.state)}${STATES[bed.state].label} desde ${dayName(last.time).toLowerCase()} às ${clock(last.time)}</p><p class="soft">${bed.area}, ${bed.floor} andar</p></div><div class="row3"><a class="go second" href="bed-map.html?unidade=${UNIT.id}#${bed.id}">Ver no mapa</a><button type="button" class="go second" data-bed="">Todos os leitos</button></div>` : "";
    $("list").setAttribute("aria-busy", view.trial === "loading");
    if (view.trial === "loading") { $("result").textContent = "Carregando o histórico."; $("list").innerHTML = LOADING; return; }
    if (view.trial === "failed") { $("result").textContent = ""; $("list").innerHTML = `<div class="none"><b>Não foi possível carregar o histórico</b>O servidor não respondeu. Nada foi perdido.<br><button type="button" class="go" data-retry>Tentar de novo</button></div>`; return; }
    $("result").textContent = list.length ? `${list.length} ${list.length === 1 ? "mudança" : "mudanças"}, da mais nova para a mais antiga.` : "";
    const filtered = view.bed || view.kind || view.who;
    $("list").innerHTML = !list.length ? `<div class="none"><b>Nenhuma mudança ${view.days === 1 ? "hoje" : `em ${view.days} dias`}</b>${filtered ? "Tente um período maior ou menos filtros." : "Quando um leito mudar, aparece aqui."}${filtered || view.days < 30 ? `<br>${view.days < 30 ? '<button type="button" class="go" data-wider>Ver 30 dias</button>' : '<button type="button" class="go" data-clear>Limpar filtros</button>'}` : ""}</div>`
      : `${days.map((d) => dayCard(d, page, list)).join("")}${list.length > page.length ? `<button type="button" class="go second older" data-older>Ver mais ${Math.min(PAGE, list.length - page.length)}, de ${list.length - page.length}</button>` : ""}`;
  }
  const set = (change) => { Object.assign(view, { shown: PAGE, ...change }); draw(); };
  /* The address keeps the bed, so the link can be shared: history.html#211-B */
  function pick(bed) { set({ bed, days: bed ? Math.max(view.days, 7) : view.days }); history.replaceState(null, "", bed ? `#${bed}` : location.pathname + location.search); $("result").focus({ preventScroll: true }); scrollTo({ top: 0 }); }

  const option = (value, label) => `<option value="${value}">${label}</option>`;
  $("unit").textContent = `${UNIT.name}, unidade fictícia`;
  $("period").insertAdjacentHTML("beforeend", PERIODS.map(([n, label]) => `<button type="button" class="choice" data-days="${n}">${label}</button>`).join(""));
  $("period").onclick = (e) => { const b = e.target.closest("button"); if (b) set({ days: Number(b.dataset.days) }); };
  $("bed").innerHTML = option("", "Todos os leitos") + [...new Set(beds.map((b) => b.area))].map((a) => `<optgroup label="${a}">${beds.filter((b) => b.area === a).map((b) => option(b.id, `Leito ${b.id}`)).join("")}</optgroup>`).join("");
  $("kind").innerHTML = option("", "Tudo") + Object.entries(KINDS).map(([k, v]) => option(k, v)).join("");
  $("who").innerHTML = option("", "Todas as pessoas") + [...MANAGERS, ...NURSES, ...CLEANERS, SYSTEM].map((n) => option(n, n)).join("");
  $("trial").innerHTML = Object.entries(TRIALS).map(([k, v]) => option(k, v)).join("");
  $("bed").onchange = (e) => { pick(e.target.value); $("bed").focus({ preventScroll: true }); };
  $("kind").onchange = (e) => set({ kind: e.target.value }); $("who").onchange = (e) => set({ who: e.target.value }); $("trial").onchange = (e) => set({ trial: e.target.value });
  document.querySelector("main").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if ("bed" in b.dataset) return pick(b.dataset.bed);
    if ("older" in b.dataset) { const seen = view.shown; view.shown += PAGE; draw(); const first = document.querySelectorAll(".step")[seen]; first.tabIndex = -1; return first.focus(); }
    if ("wider" in b.dataset) set({ days: 30 }); else if ("clear" in b.dataset) set({ bed: "", kind: "", who: "" }); else if ("retry" in b.dataset) { $("trial").value = "ok"; set({ trial: "ok" }); }
    $("result").focus({ preventScroll: true });
  });
  function fromAddress() { const id = decodeURIComponent(location.hash.slice(1)); if (beds.some((b) => b.id === id)) set({ bed: id, days: Math.max(view.days, 7) }); else draw(); }
  addEventListener("hashchange", fromAddress); fromAddress();
})();
