/* The card of the chosen bed: what each state shows and what a person can do (BED-14 to BED-21). Everything is invented and nothing is sent.
   Every button appears, whoever is signed in, and each group says the profile that registers. Every action asks before it changes the bed. */
const bedCycle = (() => {
  const NOW = "14:20", CLOSE = '<path d="M6 6l12 12M18 6L6 18"/>', CLOCK = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
  const TRIALS = { ok: "tudo certo", earlier: "outra pessoa agiu antes", unknown: "sem resposta, mas gravou", lost: "sem resposta, e não gravou", offline: "sistema indisponível", stale: "a próxima atualização falha" };
  const PROFILE = { manager: "gestão de leitos", nursing: "enfermagem" };
  const ico = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;

  /* form: the action opens a window with fields. Without it, the card itself asks. */
  const ACTIONS = {
    admit: { label: "Internar paciente", by: "manager" },
    block: { label: "Bloquear leito", by: "manager", form: true, doing: "Bloqueando…", done: "Leito bloqueado" },
    unblock: { label: "Desbloquear leito", by: "manager", yes: "Sim, desbloquear", doing: "Desbloqueando…", done: "Leito desbloqueado. Ele está na fila de limpeza", ask: (b) => [`Desbloquear o leito ${b.id}?`, "Ele ainda não fica livre: vai para a fila de limpeza."] },
    expect: { label: "Alta prevista", by: "nursing", form: true, doing: "Gravando…" },
    order: { label: "Registrar alta", by: "nursing", yes: "Sim, registrar", doing: "Registrando…", done: "Alta registrada", ask: (b) => [`Registrar a alta de ${escapeText(occupant(b).name)}?`, "O leito continua ocupado até você confirmar a saída."] },
    depart: { label: "Confirmar saída", by: "nursing", form: true, doing: "Confirmando…", done: "Saída registrada. O leito está na fila de limpeza" },
    undo: { label: "Cancelar alta", by: "nursing", form: true, doing: "Cancelando…", done: "Alta cancelada" },
    release: { label: "Liberar leito", by: "nursing", yes: "Sim, liberar", doing: "Liberando…", done: "Leito liberado", ask: (b) => [`Você conferiu o leito ${b.id}?`, "Ele fica livre para receber um paciente."] },
    reject: { label: "Reprovar limpeza", by: "nursing", form: true, doing: "Reprovando…", done: "Limpeza reprovada. O leito voltou para a fila" },
  };
  /* The first action of a state is the main one. Reserved has none: they come with the reservation screen. */
  const groupsOf = (bed) => ({
    available: [["admit", "block"]], reserved: [], awaiting_cleaning: [["block"]], cleaning: [["block"]], awaiting_release: [["release", "reject"], ["block"]], blocked: [["unblock"]],
    occupied: bed.code === "D" ? [["depart", "undo"]] : [["order", "depart", "expect"]],
  })[bed.state];

  /* What this visit knows about each bed, besides its state: expected, orderedAt, block, rejected and unsure. */
  const about = {}, know = (id) => about[id] ??= {};
  const bedOf = (id) => bedsIn(UNIT).find((b) => b.id === id);
  const returned = returnedIn(UNIT); // the same bed of the cleaning queue
  if (returned) know(returned.id).rejected = RETURNED.reason;
  const expectedOf = (bed) => "expected" in know(bed.id) ? know(bed.id).expected : bed.code === "H" ? bedForms.TODAY : null;
  const admittedOf = (bed) => { if (arrivals[bed.id]) return bedForms.TODAY; const d = new Date(Date.UTC(2026, 11, 26) - sinceOf(bed, UNIT) * 60000); return d.toISOString().slice(0, 10); };
  const factsOf = (bed) => ({ state: bed.state, ordered: bed.code === "D", expected: expectedOf(bed), admitted: admittedOf(bed) });
  const state = { bed: null, asking: null, busy: false, more: false, news: null, trial: "ok", window: null, drafts: {} };

  /* ---------- The card ---------- */
  function rowsOf(bed) {
    const since = sinceOf(bed, UNIT), k = know(bed.id), long = timeText(shownSince(bed, UNIT), true);
    if (bed.state === "reserved") return [["Paciente fictício", escapeText(occupant(bed).name)], ["Reserva", "Vence em 1 h 20 min"]];
    if (bed.state === "occupied") {
      const expected = expectedOf(bed), arrival = arrivals[bed.id];
      return [["Paciente fictício", escapeText(occupant(bed).name)], ["Internação", arrival ? `Hoje, por ${escapeText(arrival.by)}` : `${bedForms.shortDay(admittedOf(bed))}, ${long}`], ["Alta prevista", expected ? bedForms.dayText(expected) : "Sem data"],
        ...(bed.code === "D" ? [["Alta dada", `Hoje, às ${k.orderedAt ?? "13:40"}`]] : []), ...(arrival?.reason ? [["Justificativa do alerta", escapeText(arrival.reason), true]] : [])];
    }
    if (bed.state === "blocked") { const { reason, note } = k.block ?? { reason: bed.code === "I" ? "isolation" : "maintenance" }; return [["Motivo", bedForms.BLOCK[reason]], ["Bloqueado", since ? `Desde 25/12, às 12:20` : `Hoje, às ${NOW}`], ...(note ? [["Detalhe", escapeText(note), true]] : [])]; }
    const name = { available: "Neste estado", awaiting_cleaning: "Espera", cleaning: "Limpando", awaiting_release: "Espera" }[bed.state];
    return [[name, long[0].toUpperCase() + long.slice(1)], ...(bed.state === "awaiting_cleaning" && k.rejected ? [[`Limpeza reprovada ${timeText(since, true)}`, escapeText(k.rejected), true]] : [])];
  }
  /* The step that is not in this card, because another screen does it. */
  const ELSEWHERE = { reserved: "Internar ou cancelar a reserva fica na tela de reserva.", awaiting_cleaning: "A equipe de limpeza inicia pela tela Limpeza.", cleaning: "A equipe de limpeza conclui pela tela Limpeza." };
  const registers = (by) => `<p class="as" id="as-${by}">Você registra como ${PROFILE[by]}, usuário de demonstração.</p>`;
  const labelOf = (name, bed) => name === "expect" ? `${expectedOf(bed) ? "Mudar" : "Informar"} alta prevista` : ACTIONS[name].label;
  function actionsHtml(bed) {
    const unsure = know(bed.id).unsure;
    if (unsure) return `<div class="changed">${bedIcon("alert")}<div><p><b>Não sabemos se foi gravado.</b></p><p>O servidor não respondeu a “${ACTIONS[unsure.name].label.toLowerCase()}”. Confira antes de tentar de novo.</p></div></div><div class="acts one"><button type="button" class="go" data-check ${state.busy ? 'aria-disabled="true"' : ""}>${state.busy ? "Conferindo…" : "Conferir agora"}</button></div>`;
    /* The bed changed under the hand of the person: the new buttons wait until the notice is read. */
    if (state.news?.pause) return `<div class="acts one"><button type="button" class="go second" data-read>Entendi, ver as ações</button></div>`;
    if (state.asking) {
      const a = ACTIONS[state.asking], [question, effect] = a.ask(bed);
      return `<div class="asking"><p id="question"><b>${question}</b> ${effect}</p>${registers(a.by)}<div class="acts"><button type="button" class="go second" data-no ${state.busy ? 'aria-disabled="true"' : ""}>Ainda não</button><button type="button" class="go" data-yes aria-describedby="question as-${a.by}" ${state.busy ? 'aria-disabled="true"' : ""}>${state.busy ? a.doing : a.yes}</button></div><p class="problem" role="alert"></p></div>`;
    }
    return groupsOf(bed).map((names, g) => `<div class="group"><div class="acts ${names.length === 1 ? "one" : ""}">${names.map((n, i) => `<button type="button" class="go ${!g && !i && n !== "block" ? "" : "second"}" data-act="${n}" ${n === "admit" ? 'id="admit"' : ""} aria-describedby="as-${ACTIONS[n].by}">${labelOf(n, bed)}</button>`).join("")}</div>${registers(ACTIONS[names[0]].by)}</div>`).join("");
  }
  const newsHtml = () => !state.news ? "" : state.news.plain ? `<p class="saved"><span>${state.news.title}.</span></p>` : state.news.text ? `<div class="changed">${bedIcon("alert")}<div><p><b>${state.news.title}</b></p><p>${state.news.text}</p></div></div>` : `<p class="saved">${bedIcon("ok")}<span>${state.news.title}.</span></p>`;
  function card(bed) {
    if (state.bed !== bed.id) Object.assign(state, { bed: bed.id, asking: null, more: false, news: null });
    const asks = bed.state === "occupied" && ["nursing", "vinicius", "renata"].includes(shell.user.id), rows = rowsOf(bed), quiet = state.asking || state.news?.pause || know(bed.id).unsure;
    return `<div class="bed-head"><div><h2 tabindex="-1">Leito ${bed.id}</h2><p class="now" style="--c:var(--${bed.state})">${icon(bed.state)}${STATES[bed.state].label}</p></div>
        <button type="button" class="round" data-more aria-expanded="${state.more}" aria-controls="extra" aria-label="Mais sobre o leito ${bed.id}">${ico('<path d="M6 12h.01M12 12h.01M18 12h.01"/>')}</button><button type="button" class="round" data-close aria-label="Fechar o cartão do leito ${bed.id}">${ico(CLOSE)}</button></div>
      ${newsHtml()}<dl class="facts">${rows.map(([k, v, wide]) => `<div ${wide ? 'class="wide"' : ""}><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>
      <div class="do">${actionsHtml(bed)}${!quiet && ELSEWHERE[bed.state] ? `<p class="as">${ELSEWHERE[bed.state]}</p>` : ""}</div>
      <div class="extra ${state.more ? "open" : ""}" id="extra"><p>${bed.area}, ${floorOfBed(bed.id).name} andar</p>${asks ? `<p><a href="transfers.html?unidade=${UNIT.id}#pedir-${bed.id}">Pedir transferência</a></p>` : ""}<p><a href="bed-details.html">${UNIT.id === "modelo" && bed.id === "211-B" ? "Abrir a ficha do leito" : "Ver a ficha de exemplo, do leito 211-B"}</a></p><button type="button" class="look" data-look>Ver o quarto ${bed.room} em 3D</button></div>`;
  }
  const detail = $("detail"), inCard = (selector) => detail.querySelector(selector);
  /* Draws the card again and keeps the chosen bed above it, when the card stays at the bottom of the screen. */
  function redraw(focus) {
    renderDetail();
    const tile = document.querySelector(`#map [data-bed="${state.bed}"]`); if (tile) keepInSight(tile);
    inCard(focus)?.focus({ preventScroll: true });
  }

  /* ---------- The simulated registry. Nothing is saved, so reloading starts again. ---------- */
  function setCode(id, code) {
    const bed = bedOf(id), { area } = areasOf(UNIT).find(({ area }) => area.name === bed.area && (bed.room in area.left || bed.room in area.right));
    const letters = [...area[bed.side][bed.room]]; letters[bed.letter === "B" ? 1 : 0] = code; area[bed.side][bed.room] = letters.join("");
    if (CODE[code] !== bed.state) changed[id] = true;
  }
  function leave(id) { delete arrivals[id]; delete waited[id]; about[id] = {}; setCode(id, "A"); }
  function save(name, id, d = {}) {
    const k = know(id);
    if (name === "block") { delete waited[id]; about[id] = { block: { reason: d.reason, note: d.text?.trim() } }; setCode(id, "B"); }
    if (name === "unblock") { about[id] = {}; setCode(id, "A"); }
    if (name === "order") { k.expected = expectedOf(bedOf(id)); k.orderedAt = NOW; setCode(id, "D"); }
    if (name === "undo") setCode(id, expectedOf(bedOf(id)) === bedForms.TODAY ? "H" : "O");
    if (name === "depart") leave(id);
    if (name === "release") { about[id] = {}; setCode(id, "L"); }
    if (name === "reject") { waited[id] = sinceOf(bedOf(id), UNIT) + RETURNED.before; k.rejected = d.text.trim(); setCode(id, "A"); }
    if (name === "expect") { k.expected = d.reason === "remove" ? null : d.date; setCode(id, k.expected === bedForms.TODAY ? "H" : "O"); }
  }
  const doneText = (name, d) => name !== "expect" ? ACTIONS[name].done : d.reason === "remove" ? "Alta prevista retirada" : `Alta prevista para ${bedForms.dayText(d.date).toLowerCase()}`;
  /* Somebody acted first: the bed already changed, and the card tells what happened. */
  function earlier(name, id) {
    const who = (by) => `Às 14:19, ${by === "manager" ? "a gestão de leitos" : "a enfermagem"}`, was = bedOf(id).state;
    if (name === "block" && was === "available") { setCode(id, "O"); arrivals[id] = { name: "Beto Modelo", gender: genderIn(bedOf(id)), by: "outra pessoa" }; return `${who("manager")} internou um paciente neste leito.`; }
    if (name === "block") { save("block", id, { reason: "maintenance", text: "" }); return `${who("manager")} já bloqueou este leito.`; }
    if (name === "unblock") { save("unblock", id); return `${who("manager")} já desbloqueou este leito. Ele está na fila de limpeza.`; }
    if (name === "order" || name === "expect") { save("order", id); know(id).orderedAt = "14:19"; return `${who("nursing")} registrou a alta.`; }
    if (name === "depart" || name === "undo") { leave(id); return `${who("nursing")} confirmou a saída do paciente.`; }
    if (name === "release") { save("reject", id, { text: "Falta limpar o banheiro" }); return `${who("nursing")} reprovou a limpeza.`; }
    save("release", id); return `${who("nursing")} liberou este leito.`;
  }
  const NOT_SAVED = { block: "O seu bloqueio não foi gravado.", unblock: "O seu registro não foi gravado.", order: "O seu registro não foi gravado.", expect: "A sua data não foi gravada.", depart: "O seu registro não foi gravado.", undo: "O seu cancelamento não foi gravado.", release: "A sua liberação não foi gravada.", reject: "A sua reprovação não foi gravada." };

  /* ---------- Sending, for the card and for the window ---------- */
  function settle(id, news, name) {
    if (box?.open) { state.closing = true; box.close(); }
    Object.assign(state, { asking: null, busy: false, news }); delete state.drafts[`${name} ${id}`];
    render(); redraw("h2");
  }
  const finish = (name, id, d) => { save(name, id, d); settle(id, { title: doneText(name, d), plain: name === "depart" }, name); };
  /* Returns false when nothing was saved and the person can try again in the same place. */
  function answer(name, id, d) {
    const trial = state.trial; if (trial !== "stale") setTrial("ok"); state.busy = false; // each problem happens once
    if (trial === "offline") return false;
    if (trial === "earlier") { const text = earlier(name, id); settle(id, { title: "Outra pessoa agiu antes de você.", text: `${text} ${NOT_SAVED[name]}`, pause: groupsOf(bedOf(id)).length > 0 }, name); }
    else if (trial === "unknown" || trial === "lost") { know(id).unsure = { name, d, saved: trial === "unknown" }; state.asking = null; if (box?.open) drawWindow(); else redraw("[data-check]"); }
    else finish(name, id, d);
    return true;
  }
  function check(id) {
    const { name, d, saved } = know(id).unsure; delete know(id).unsure; state.busy = false;
    if (saved) return finish(name, id, d);
    const title = "Não foi gravado.", text = `O leito ${id} continua como estava. Você pode tentar de novo.`;
    if (box?.open) { state.window.notice = { title, text }; drawWindow(); return; }
    state.news = { title, text }; redraw("h2");
  }
  const wait = (then) => { state.busy = true; setTimeout(then, 600); };
  const OFFLINE = "Sistema indisponível. Nada foi gravado: tente de novo.";

  detail.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || view.room || view.past || state.busy) return;
    const id = state.bed, d = b.dataset;
    if (d.act === "admit") return admission.open(id);
    if (d.act && ACTIONS[d.act].form) return openWindow(d.act, id);
    if (d.act) { Object.assign(state, { asking: d.act, news: null }); return redraw("[data-yes]"); }
    if ("no" in d) { const name = state.asking; state.asking = null; return redraw(`[data-act=${name}]`); }
    if ("yes" in d) { const name = state.asking; wait(() => { if (answer(name, id) === false) { redraw("[data-yes]"); inCard(".problem").innerHTML = `${bedIcon("alert")}<span>${OFFLINE}</span>`; } }); return redraw("[data-yes]"); }
    if ("check" in d) { wait(() => check(id)); return redraw("[data-check]"); }
    if ("read" in d) { state.news = null; return redraw("h2"); }
    if ("more" in d) { state.more = !state.more; return redraw("[data-more]"); }
    if ("look" in d) return enterRoom(bedOf(id).room);
    if ("close" in d) { view.bed = null; markBed(); renderDetail(); focusBed(id); }
  });
  detail.addEventListener("keydown", (e) => { if (e.key === "Escape" && state.asking && !state.busy) inCard("[data-no]").click(); });

  /* ---------- The window, for the actions with fields ---------- */
  const TITLE = { block: "Bloquear leito", depart: "Confirmar saída", undo: "Cancelar alta", reject: "Reprovar limpeza" };
  const trialHtml = (id) => `<select ${id ? `id="${id}"` : ""} name="trial">${Object.entries(TRIALS).filter(([k]) => id || k !== "stale").map(([k, v]) => `<option value="${k}" ${state.trial === k ? "selected" : ""}>${v}</option>`).join("")}</select>`;
  let box = null;
  function drawWindow() {
    const { name, id, notice } = state.window, bed = bedOf(id), a = ACTIONS[name], k = know(id), d = state.drafts[`${name} ${id}`] ?? {}, patient = bed.state === "occupied" ? `${escapeText(occupant(bed).name)}. ` : "";
    const title = k.unsure ? "Não sabemos se foi gravado" : TITLE[name] ?? labelOf(name, bed), confirm = k.unsure ? "Conferir agora" : name === "expect" ? (d.reason === "remove" ? "Tirar data" : "Salvar data") : a.label;
    box.innerHTML = `<form novalidate><div class="head"><div class="bar-top"><h2 id="cycle-title" tabindex="-1">${title}</h2>${shell.CLOSE}</div><p>${patient}Leito ${id}, ${STATES[bed.state].label.toLowerCase()}. ${bed.area}</p></div>
      <div class="body">${k.unsure ? `<div class="changed">${bedIcon("alert")}<div><p>O servidor não respondeu a tempo. O registro pode ter sido gravado ou não.</p><p>Confira a situação do leito antes de tentar de novo. Nada é enviado de novo sozinho.</p></div></div>`
        : `${notice ? `<div class="changed">${bedIcon("alert")}<div><p><b>${notice.title}</b></p><p>${notice.text}</p></div></div>` : ""}${bedForms.html[name](d, factsOf(bed))}`}<p class="as">Você registra como ${PROFILE[a.by]}, usuário de demonstração.</p></div>
      <div class="foot"><p class="problem" role="alert"></p><button type="button" class="go second" data-close>Voltar ao mapa</button><button class="go" data-send>${confirm}</button></div>
      <label class="trial">Dados simulados. ${k.unsure ? "" : `Testar: ${trialHtml()}`}</label></form>`;
    (k.unsure || notice ? box.querySelector("h2") : box.querySelector("input:checked") ?? box.querySelector(".body :is(input, textarea):not(:disabled)")).focus();
  }
  function openWindow(name, id) {
    if (!box) {
      box = document.createElement("dialog"); box.className = "admission cycle-window"; box.setAttribute("aria-labelledby", "cycle-title"); document.body.append(box);
      const say = (text, field) => { box.querySelector(".problem").innerHTML = `${bedIcon("alert")}<span>${text}</span>`; if (field && field.type !== "radio") field.setAttribute("aria-invalid", "true"); field?.focus(); };
      box.addEventListener("click", (e) => { if (e.target.closest("[data-close]") && !state.busy) box.close(); });
      box.addEventListener("cancel", (e) => { if (state.busy) e.preventDefault(); });
      /* Closed by the person: the draft stays, and the focus goes back to the button or to "Conferir agora". */
      box.addEventListener("close", () => { if (state.closing) { state.closing = false; return; } state.news = null; redraw(know(state.window.id).unsure ? "[data-check]" : `[data-act=${state.window.name}]`); });
      box.addEventListener("input", (e) => {
        if (e.target.name === "trial") return setTrial(e.target.value);
        const { name, id } = state.window; state.drafts[`${name} ${id}`] = bedForms.follow(name, box.querySelector("form")); box.querySelector(".problem").textContent = "";
        if (name === "expect") box.querySelector("[data-send]").textContent = state.drafts[`${name} ${id}`].reason === "remove" ? "Tirar data" : "Salvar data";
      });
      box.addEventListener("submit", (e) => {
        e.preventDefault(); if (state.busy) return;
        const { name, id } = state.window, form = box.querySelector("form"), send = box.querySelector("[data-send]"), unsure = know(id).unsure;
        const d = unsure ? null : bedForms.read(form), missing = d && bedForms.problem(name, d, factsOf(bedOf(id)), form);
        if (missing) return say(...missing);
        if (d) state.drafts[`${name} ${id}`] = d;
        const text = send.textContent; send.textContent = unsure ? "Conferindo…" : ACTIONS[name].doing; send.focus();
        box.querySelector(".problem").textContent = ""; box.querySelectorAll(".foot button").forEach((b) => b.setAttribute("aria-disabled", "true"));
        const fields = [...box.querySelectorAll(".body :is(input, textarea), .trial select")].filter((el) => !el.disabled); fields.forEach((el) => el.disabled = true);
        wait(() => {
          if (unsure) return check(id);
          if (answer(name, id, d) !== false) return;
          fields.forEach((el) => el.disabled = false); box.querySelectorAll(".foot button").forEach((b) => b.removeAttribute("aria-disabled")); send.textContent = text; say(OFFLINE);
        });
      });
    }
    state.window = { name, id, notice: null }; state.news = null;
    box.showModal(); drawWindow();
  }

  /* Control of the prototype, not of the product: how the next answer of the server will be. */
  document.querySelector("main").insertAdjacentHTML("beforeend", `<label class="trial past-lab" id="cycle-lab">Só no protótipo. Testar a próxima ação: ${trialHtml("cycle-trial")}</label>`);
  function setTrial(value) { state.trial = value; $("cycle-trial").value = value; }
  $("cycle-trial").onchange = (e) => setTrial(e.target.value);
  freshness($("fresh"), { fails: () => { const fails = state.trial === "stale"; if (fails) setTrial("ok"); return fails; } });
  const shown = () => { $("fresh").hidden = !!view.past; $("cycle-lab").hidden = !!view.past; };
  return { card, shown };
})();
renderDetail();
