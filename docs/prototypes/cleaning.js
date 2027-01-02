/* The cleaning queue (BED-17 and BED-18). Everything is invented and nothing is sent. Rules: docs/domain/bed-states.md, section 2.
   No patient, no reason for leaving and no goal of time on this screen: the cleaning team needs only the place and the wait. */
(() => {
  const UNIT = currentUnit("hospital"), $ = (id) => document.getElementById(id), NOW = "14:20";
  const TRIALS = { ok: "tudo certo", taken: "outra pessoa iniciou antes", blocked: "o gestor bloqueou o leito", unknown: "o servidor não respondeu", empty: "nenhum leito na fila", stale: "a próxima atualização falha" };
  const ICON = { alert: '<path d="M12 4l9 16H3zM12 10v4M12 17v.01"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', ok: '<path d="M5 13l4 4L19 7"/>', back: '<path d="M9 7l-5 5 5 5M4 12h11a5 5 0 0 1 0 10"/>' };
  /* The history keeps a person and the profile, never only the team. The team signs in as one, so the prototype uses one invented person. */
  const OTHER = "Ivo Modelo", person = () => shell.user.id === "cleaning" ? "Sônia Alves" : shell.user.name;
  const ico = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  /* since: minutes in this state, the same number shown by the map. left: minutes since the patient left, which gives the order. */
  const tasks = areasOf(UNIT).flatMap(({ floor, area }) => bedsOf(area).map((b) => ({ ...b, floor }))).filter((b) => ["awaiting_cleaning", "cleaning", "awaiting_release"].includes(b.state))
    .map((b) => ({ id: b.id, state: b.state, area: b.area, floor: b.floor, since: (parseInt(b.room) + (b.letter === "B" ? 3 : 0)) % 5 * 10 + 10 })).map((t) => ({ ...t, left: t.since, by: OTHER }));
  const returned = tasks.find((t) => t.id === returnedIn(UNIT)?.id);
  if (returned) Object.assign(returned, { rejected: RETURNED.reason, left: returned.since + RETURNED.before });
  const view = { floor: null, asking: null, busy: null, news: null, trial: "ok" };

  /* The manager sees the queue; the cleaning team starts and finishes. Administrators do it only in the prototype. */
  const works = () => ["cleaning", "vinicius", "renata"].includes(shell.user.id);
  const waited = (m) => m < 1 ? "menos de 1 min" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
  const inState = (state) => tasks.filter((t) => t.state === state && (!view.floor || t.floor.id === view.floor) && !(view.trial === "empty" && state === "awaiting_cleaning")).sort((a, b) => state === "awaiting_cleaning" ? b.left - a.left : b.since - a.since);

  const STEP = {
    awaiting_cleaning: { verb: "Iniciar limpeza", yes: "Sim, iniciar", ask: (t) => `Você vai limpar o leito ${t.id} agora?`, doing: "Iniciando…", to: "cleaning" },
    cleaning: { verb: "Concluir limpeza", yes: "Sim, concluir", ask: (t) => `A limpeza do leito ${t.id} terminou?`, doing: "Concluindo…", to: "awaiting_release" },
  };
  function actions(t) {
    const step = STEP[t.state];
    if (!works()) return "";
    if (view.busy === t.id) return `<div class="act"><button type="button" class="go" aria-disabled="true" data-busy>${step.doing}</button></div>`;
    if (view.asking === t.id) return `<div class="act"><p id="ask-${t.id}">${step.ask(t)}</p><button type="button" class="go second" data-no="${t.id}">Ainda não</button><button type="button" class="go" data-yes="${t.id}" aria-describedby="ask-${t.id}">${step.yes}</button></div>`;
    return `<div class="act"><button type="button" class="go ${t.state === "cleaning" ? "" : "second"}" data-ask="${t.id}" aria-label="${step.verb} do leito ${t.id}">${step.verb}</button></div>`;
  }
  const card = (t) => { const now = t.state === "cleaning"; return `<li class="task ${now ? "now-cleaning" : ""}" style="--c:var(--${t.state})"><div class="top-line"><h3 tabindex="-1" id="bed-${t.id}">Leito ${t.id}</h3><p class="time">${ico(now ? STATES.cleaning.icon : ICON.clock)}${now ? "Limpando há" : "Espera há"} ${waited(now ? t.since : t.left)}</p></div>
    <p class="where">${t.area}, ${t.floor.name} andar</p>${now ? `<p class="where">Iniciada por ${t.by}</p>` : ""}${t.rejected ? `<div class="back">${ico(ICON.back)}<p><b>${now ? "Tinha sido reprovada." : `Reprovada há ${waited(t.since)}.`}</b> ${escapeText(t.rejected)}</p></div>` : ""}${actions(t)}</li>`; };

  function draw() {
    const doing = inState("cleaning"), line = inState("awaiting_cleaning"), sent = inState("awaiting_release"), where = view.floor ? ` no ${UNIT.floors.find((f) => f.id === view.floor).name} andar` : "";
    $("news").innerHTML = view.news ? `<div class="changed">${ico(ICON.alert)}<div><p><b>${view.news[0]}</b></p><p>${view.news[1]}</p>${view.news[2] ? `<p style="margin-top:12px"><button type="button" class="go" data-check="${view.news[2]}">Conferir agora</button></p>` : ""}</div></div>` : "";
    $("counts").innerHTML = [["Na fila", line], ["Em limpeza", doing], ["À espera da enfermagem", sent]].map(([name, list]) => `<div><dt>${name}</dt><dd>${list.length}</dd></div>`).join("");
    $("role").textContent = works() ? `Você registra como ${person()}, ${shell.user.id === "cleaning" ? "limpeza" : shell.user.title.toLowerCase()}.` : "Quem inicia e conclui é a equipe de limpeza.";
    $("doing").innerHTML = `<h2 id="doing-title" tabindex="-1">Em limpeza (${doing.length})</h2><p class="hint">A que começou há mais tempo vem primeiro.</p>${doing.length ? `<ul class="tasks">${doing.map(card).join("")}</ul>` : `<div class="none">Nenhuma limpeza em andamento${where}.</div>`}`;
    $("line").innerHTML = `<h2 id="line-title" tabindex="-1">Na fila (${line.length})</h2><p class="hint">Conta desde a saída do paciente. O que espera há mais tempo vem primeiro.</p>${line.length ? `<ul class="tasks">${line.map(card).join("")}</ul>` : `<div class="none">${ico(ICON.ok)}<b>Nenhum leito espera limpeza${where}</b>Quando um paciente sair, o leito aparece aqui.</div>`}`;
    const open = $("sent").querySelector("details")?.open;
    $("sent").innerHTML = sent.length ? `<details ${open ? "open" : ""}><summary>Limpos, à espera da enfermagem (${sent.length})</summary><ul class="lines">${sent.map((t) => `<li><span><b>Leito ${t.id}</b><small>${t.area}, ${t.floor.name} andar</small></span><small>há ${waited(t.since)}</small></li>`).join("")}</ul></details>` : "";
    $("floors").querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", (Number(b.dataset.floor) || null) === view.floor));
  }
  const say = (text) => { $("hear").textContent = text; };
  const focus = (el) => { el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); };

  function move(t, state, since = 0) { Object.assign(t, { state, since }); if (state === "awaiting_release") delete t.rejected; }
  function tell(news) { view.news = news; draw(); say(news.slice(0, 2).join(" ")); scrollTo({ top: $("news").getBoundingClientRect().top + scrollY - 16 }); }
  function done(t) {
    const from = t.state; if (from === "awaiting_cleaning") t.by = person(); move(t, STEP[from].to); draw();
    if (from === "awaiting_cleaning") { say(`Limpeza do leito ${t.id} iniciada.`); focus($(`bed-${t.id}`)); }
    else { say(`Limpeza do leito ${t.id} concluída. A enfermagem vai conferir.`); view.news = null; focus($("line-title")); }
  }
  function answer(t) {
    const trial = view.trial; view.busy = null;
    if (!["empty", "stale"].includes(trial)) { view.trial = "ok"; $("trial").value = "ok"; } // each problem happens once
    if (trial === "taken" && t.state === "awaiting_cleaning") { move(t, "cleaning", 1); return tell([`${OTHER} já iniciou o leito ${t.id}.`, "Ele saiu da fila. Escolha outro leito da fila."]); }
    if (trial === "blocked") { tasks.splice(tasks.indexOf(t), 1); return tell([`O leito ${t.id} foi bloqueado.`, "O gestor de leitos cancelou esta limpeza. Escolha outro leito da fila."]); }
    if (trial === "unknown") return tell(["Não sabemos se foi gravado.", `O servidor não respondeu sobre o leito ${t.id}. Confira antes de tentar de novo.`, t.id]);
    view.news = null; done(t);
  }

  $("unit").textContent = `${UNIT.name}, unidade fictícia`;
  $("floors").insertAdjacentHTML("beforeend", [["", "Todos"], ...UNIT.floors.map((f) => [f.id, f.name])].map(([id, name]) => `<button type="button" class="choice" data-floor="${id}">${name}</button>`).join(""));
  $("floors").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; view.floor = Number(b.dataset.floor) || null; view.asking = null; draw(); say(`${inState("awaiting_cleaning").length} na fila.`); };
  $("trial").innerHTML = Object.entries(TRIALS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
  $("trial").onchange = (e) => { view.trial = e.target.value; view.asking = null; draw(); };
  document.querySelector("main").addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || view.busy) return;
    const { ask, yes, no, check } = b.dataset, t = tasks.find((x) => x.id === (ask ?? yes ?? no ?? check));
    if (!t) return;
    if (ask) { view.asking = ask; draw(); document.querySelector("[data-yes]").focus(); }
    else if (no) { view.asking = null; draw(); document.querySelector(`[data-ask="${no}"]`).focus(); }
    else if (check) { view.news = null; done(t); }
    else { view.asking = null; view.busy = yes; draw(); document.querySelector("[data-busy]").focus(); setTimeout(() => answer(t), 500); }
  });
  freshness($("fresh"), { fails: () => { const fails = view.trial === "stale"; if (fails) { view.trial = "ok"; $("trial").value = "ok"; } return fails; } });
  shell.onUser(() => { view.asking = null; draw(); });
  draw();
})();
