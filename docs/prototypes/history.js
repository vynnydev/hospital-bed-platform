/* The history of the beds (BED-22): who changed what, when and why. Everything is invented; the past comes from past.js.
   Like the real audit (ADR 0007), it never shows the name of the patient, and nobody edits it. */
(() => {
  const UNIT = currentUnit("hospital"), $ = (id) => document.getElementById(id), { NOW, DAY, MANAGERS, NURSES, CLEANERS, SYSTEM, pastOf } = bedPast;
  const icon = (s) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true">${STATES[s].icon}</svg>`;
  const KINDS = { admission: "Internação e saída", transfer: "Transferência", reserve: "Reserva", cleaning: "Limpeza e liberação", block: "Bloqueio" };
  const PERIODS = [[1, "Hoje"], [7, "7 dias"], [30, "30 dias"]], TRIALS = { ok: "tudo certo", loading: "carregando", failed: "o servidor não respondeu", empty: "nenhuma mudança" }, PAGE = 20;

  const beds = areasOf(UNIT).flatMap(({ floor, area }) => bedsOf(area).map((b) => ({ ...b, floor: floor.name }))), all = beds.flatMap((b) => pastOf(b, UNIT)).sort((a, b) => b.time - a.time);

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
