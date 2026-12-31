/* Transfers between beds of one hospital (BED-11 to BED-13). Everything is invented and nothing is sent.
   Rules: docs/domain/bed-states.md, section 6. Nursing asks, and can give up while the request is pending; the bed manager chooses the bed, starts and finishes. */
(() => {
  const UNIT = currentUnit("hospital"), $ = (id) => document.getElementById(id), NOW = "14:20";
  const TRIALS = { ok: "tudo certo", taken: "outra pessoa ocupou o destino (ao aprovar)", approved: "o gestor aprovou antes (ao desistir)", expired: "a reserva venceu (ao iniciar)", failed: "falha no meio da troca (ao concluir)", unknown: "o servidor não respondeu", empty: "nenhum pedido aberto" };
  const ICON = { arrow: '<path d="M4 12h16M14 6l6 6-6 6"/>', clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' }, ico = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const minutes = (time) => { const [h, m] = time.split(":").map(Number); return h * 60 + m; }, ago = (time) => { const m = minutes(NOW) - minutes(time); return m < 1 ? "agora" : `há ${span(m)}`; };
  const span = (m) => m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
  const limit = (hours) => { const t = minutes(NOW) + hours * 60; return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}${t >= 1440 ? " de amanhã" : ""}`; };

  /* The beds, with the changes made in this visit. */
  const beds = areasOf(UNIT).flatMap(({ floor, area }) => bedsOf(area).map((b) => ({ ...b, floor: floor.name }))), bedOf = (id) => beds.find((b) => b.id === id);
  const NURSE = "Diego Martins, enfermagem", MANAGER = "Paulo Serra, gestão de leitos";
  let last = 0;
  function request(from, data) {
    const bed = bedOf(from); if (bed?.state !== "occupied") return [];
    const { name, gender } = occupant(bed);
    return [{ id: `t${++last}`, name, gender, bed: from, specialty: SPECIALTY[bed.area] ?? null, state: "pending", by: NURSE, ...data }];
  }
  /* The model hospital has open requests. The other units start without any. */
  const transfers = UNIT.id !== "modelo" ? [] : [
    ...request("211-A", { reason: "Quer um quarto mais perto do posto de enfermagem", asked: "11:20", returned: "A reserva do leito 214-B venceu às 13:50, antes do início." }),
    ...request("201", { specialty: "Clínica médica", reason: "A equipe médica liberou a saída da UTI", asked: "12:40" }),
    ...request("315-B", { reason: "Ar-condicionado do quarto com defeito", asked: "13:35" }),
    ...request("212-A", { state: "approved", to: "216-A", reason: "A cama não regula mais a altura", asked: "12:10", approved: "13:05", until: "15:05", manager: MANAGER }),
    ...request("303-B", { state: "in_progress", to: "302-A", reason: "Obra no corredor ao lado", asked: "12:55", started: "14:05", manager: MANAGER }),
  ].filter((t) => !t.to || bedOf(t.to)?.state === "reserved");
  const ended = UNIT.id !== "modelo" ? [] : [{ name: "Nilo Farias", what: "Concluída, do leito 217-A para o 212-B", time: "13:50", by: MANAGER }, { name: "Caio Bastos", what: "Rejeitada, continua no leito 304-A", time: "10:15", by: MANAGER, reason: "O conserto do quarto termina hoje" }];

  const view = { asking: null, busy: null, news: null, trial: "ok" };
  const admin = () => ["vinicius", "renata"].includes(shell.user.id), asks = () => shell.user.id === "nursing" || admin(), manages = () => shell.user.id === "paulo" || admin();
  /* The history keeps a person and the profile, never only the team. */
  const author = () => shell.user.id === "nursing" ? NURSE : shell.user.id === "paulo" ? MANAGER : `${shell.user.name}, ${shell.user.title.toLowerCase()}`;
  const LANES = [["pending", "Esperam aprovação", "O pedido mais antigo vem primeiro.", "Nenhum pedido espera aprovação."], ["approved", "Aprovadas", "O leito de destino está reservado.", "Nenhuma transferência aprovada."], ["in_progress", "A caminho", "O paciente está mudando de leito.", "Ninguém a caminho agora."]];

  /* ---------- The cards ---------- */
  const place = (id) => { const b = bedOf(id); return `<b>Leito ${id}</b><small>${b.area}, ${b.floor} andar</small>`; };
  const ASK = {
    start: { yes: "Sim, saiu", busy: "Iniciando…", text: (t) => `${escapeText(t.name)} já saiu do leito ${t.bed}?` },
    finish: { yes: "Sim, chegou", busy: "Concluindo…", text: (t) => `${escapeText(t.name)} já está no leito ${t.to}? O ${t.bed} vai para a limpeza.` },
  };
  function actions(t) {
    const gives = asks() && t.state === "pending"; // after the approval there is a reserved bed, so only the manager cancels
    if (!manages() && !gives) return "";
    if (view.busy === t.id) return `<div class="act"><button type="button" class="go" aria-disabled="true" data-busy>${ASK[view.asking].busy}</button></div>`;
    if (view.asking && view.on === t.id) return `<div class="act"><p id="ask-${t.id}">${ASK[view.asking].text(t)}</p><button type="button" class="go second" data-do="no:${t.id}">Ainda não</button><button type="button" class="go" data-do="yes:${t.id}" aria-describedby="ask-${t.id}">${ASK[view.asking].yes}</button></div>`;
    const button = (what, label, main) => `<button type="button" class="go ${main ? "" : "second"}" data-do="${what}:${t.id}" aria-label="${label}, ${escapeText(t.name)}, leito ${t.bed}">${label}</button>`;
    if (!manages()) return `<div class="act">${button("withdraw", "Desistir do pedido")}</div>`;
    return `<div class="act">${gives ? button("withdraw", "Desistir") : ""}${{ pending: button("reject", "Rejeitar") + button("approve", "Escolher leito", true), approved: button("cancel", "Cancelar") + button("start", "Iniciar", true), in_progress: button("cancel", "Cancelar") + button("finish", "Concluir", true) }[t.state]}</div>`;
  }
  const clock = (t) => t.state === "pending" ? `Pedido ${ago(t.asked)}` : t.state === "approved" ? `Reserva até ${t.until}` : `Saiu ${ago(t.started)}`;
  const card = (t) => `<li class="task" style="--c:var(--${{ pending: "awaiting_cleaning", approved: "reserved", in_progress: "cleaning" }[t.state]})"><div class="top-line"><h3 tabindex="-1" id="card-${t.id}">${escapeText(t.name)}</h3><p class="time">${ico(ICON.clock)}${clock(t)}</p></div>
    <div class="route"><div>${place(t.bed)}</div>${ico(ICON.arrow)}<div class="${t.to ? "" : "open"}">${t.to ? place(t.to) : `<b>A escolher</b><small>${t.specialty ?? "Qualquer área"}</small>`}</div></div>
    <p>${escapeText(t.reason)}</p>${t.returned ? `<div class="back">${bedIcon("alert")}<p><b>Voltou para a escolha.</b> ${escapeText(t.returned)}</p></div>` : ""}${t.alert ? `<p class="quiet">Seguiu com alerta: ${escapeText(t.alert)}</p>` : ""}
    <p class="quiet">Pedido por ${escapeText(t.by)}.${t.manager ? ` Aprovado por ${escapeText(t.manager)}.` : ""}</p>${actions(t)}</li>`;
  function draw() {
    const shown = view.trial === "empty" ? [] : transfers;
    $("role").textContent = `Você registra como ${author()}.${asks() ? "" : " Quem pede a transferência é a enfermagem."}${manages() ? "" : " Quem aprova é a gestão de leitos."}`;
    $("new").hidden = !asks(); $("new").style.display = asks() ? "" : "none";
    $("news").innerHTML = view.news ? `<div class="changed">${bedIcon("alert")}<div><p><b>${escapeText(view.news[0])}</b></p><p>${escapeText(view.news[1])}</p>${view.news[2] ? `<p style="margin-top:12px"><button type="button" class="go" data-do="check:${view.news[2]}">Conferir agora</button></p>` : ""}</div></div>` : "";
    $("counts").innerHTML = LANES.map(([state, title]) => `<div><dt>${title}</dt><dd>${shown.filter((t) => t.state === state).length}</dd></div>`).join("");
    $("lanes").innerHTML = LANES.map(([state, title, hint, none]) => { const list = shown.filter((t) => t.state === state).sort((a, b) => minutes(a.asked) - minutes(b.asked));
      return `<section aria-labelledby="lane-${state}"><h2 id="lane-${state}" tabindex="-1">${title} (${list.length})</h2><p class="hint">${hint}</p>${list.length ? `<ul class="tasks">${list.map(card).join("")}</ul>` : `<div class="none">${none}</div>`}</section>`; }).join("");
    const open = $("ended").querySelector("details")?.open;
    $("ended").innerHTML = ended.length ? `<details ${open ? "open" : ""}><summary>Encerradas hoje (${ended.length})</summary><ul class="lines">${ended.map((t) => `<li><span><b>${escapeText(t.name)}</b><small>${escapeText(t.what)}.${t.reason ? ` Motivo: ${escapeText(t.reason)}` : ""}</small></span><small>${t.time}, por ${escapeText(t.by)}</small></li>`).join("")}</ul></details>` : "";
  }
  const say = (text) => { $("hear").textContent = text; }, focus = (el) => { el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: "center" }); };
  /* news is plain text, [title, text, id to check]: drawn escaped, and read aloud as it is. */
  function tell(news) { view.news = news; draw(); say(news.slice(0, 2).join(" ")); scrollTo({ top: $("news").getBoundingClientRect().top + scrollY - 16 }); }
  const useTrial = (name) => { if (view.trial !== name) return false; view.trial = "ok"; $("trial").value = "ok"; return true; }; // each problem happens once

  /* ---------- Changes: both beds move together, or none does ---------- */
  function close(t, what, reason) { transfers.splice(transfers.indexOf(t), 1); ended.unshift({ name: t.name, what, reason, time: NOW, by: author() }); }
  const CHANGE = {
    approve(t, { bed, hours, reason }) { bedOf(bed).state = "reserved"; Object.assign(t, { state: "approved", to: bed, until: limit(hours), approved: NOW, manager: author(), alert: reason, returned: null }); return `Aprovada. O leito ${bed} está reservado até ${t.until}.`; },
    reject(t, { reason }) { close(t, `Rejeitada, continua no leito ${t.bed}`, reason); return `Pedido rejeitado. ${t.name} continua no leito ${t.bed}.`; },
    withdraw(t, { reason }) { close(t, `Desistência do pedido, continua no leito ${t.bed}`, reason); return `Pedido encerrado. ${t.name} continua no leito ${t.bed}.`; },
    cancel(t, { reason }) { bedOf(t.to).state = "available"; close(t, `Cancelada, continua no leito ${t.bed}. O ${t.to} ficou livre`, reason); return `Transferência cancelada. O leito ${t.to} ficou livre.`; },
    start(t) { Object.assign(t, { state: "in_progress", started: NOW }); return "Transferência iniciada. A reserva do destino não vence mais."; },
    finish(t) { bedOf(t.to).state = "occupied"; bedOf(t.bed).state = "awaiting_cleaning"; arrivals[t.to] = { name: t.name, gender: t.gender }; close(t, `Concluída, do leito ${t.bed} para o ${t.to}`); return `Transferência concluída. O leito ${t.bed} aguarda limpeza.`; },
  };
  function apply(what, t, data = {}) {
    view.news = null; view.asking = view.on = view.busy = null;
    const text = CHANGE[what](t, data); draw(); say(text);
    focus($(`card-${t.id}`) ?? $("ended").querySelector("summary"));
  }
  function answerCard(what, t) {
    view.asking = view.on = view.busy = null;
    if (what === "start" && useTrial("expired")) { const lost = t.to; bedOf(lost).state = "available"; Object.assign(t, { state: "pending", to: null, until: null, manager: null, alert: null, returned: `A reserva do leito ${lost} venceu antes do início.` }); return tell([`A reserva do leito ${lost} venceu.`, `O pedido de ${t.name} voltou para a escolha. O paciente continua no leito ${t.bed}.`]); }
    if (what === "finish" && useTrial("failed")) return tell(["A troca não foi concluída.", `Nenhum dos dois leitos mudou: ${t.name} continua registrado no ${t.bed}, e o ${t.to} segue reservado. Tente de novo.`]);
    if (useTrial("unknown")) { view.pending = [what, t, {}]; return tell(["Não sabemos se foi gravado.", `O servidor não respondeu sobre ${t.name}. Confira antes de tentar de novo.`, t.id]); }
    apply(what, t);
  }

  /* ---------- The window: ask, choose the bed, reject and cancel ---------- */
  let box = null; const form = { kind: "", t: null, busy: false, notice: null, data: {} };
  const TITLES = { ask: "Pedir transferência", approve: "Escolher o leito de destino", reject: "Rejeitar pedido", withdraw: "Desistir do pedido", cancel: "Cancelar transferência" }, SEND = { ask: ["Enviar pedido", "Enviando…"], approve: ["Aprovar e reservar", "Aprovando…"], reject: ["Rejeitar pedido", "Rejeitando…"], withdraw: ["Desistir do pedido", "Encerrando…"], cancel: ["Cancelar transferência", "Cancelando…"] };
  const alertsOf = (t, bed) => checksOf(t, bed, beds).filter((c) => c.kind === "alert");
  const reasonField = (label, note) => `<label class="field"><span>${label} (obrigatório)</span><textarea name="reason" rows="3" maxlength="300" aria-describedby="note">${escapeText(form.data.reason ?? "")}</textarea><small id="note">${note}</small></label>`;
  function bedOption(b) {
    const on = form.data.bed === b.id;
    return `<div class="option"><label><input type="radio" name="bed" value="${b.id}" ${on ? "checked" : ""}><span><b>Leito ${b.id}</b><small>${b.area}, ${b.floor} andar</small>${on ? "" : alertFlag(alertsOf(form.t, b))}</span></label>${on ? checksHtml(checksOf(form.t, b, beds), form.data.reason ?? "", author()) : ""}</div>`;
  }
  const BODY = {
    ask() {
      const busy = new Set(transfers.map((t) => t.bed)), areas = [...new Set(beds.map((b) => b.area))], chosen = form.data.from && bedOf(form.data.from);
      return `<label class="field"><span>Paciente e leito atual</span><select name="from"><option value="">Escolha</option>${areas.map((a) => `<optgroup label="${a}">${beds.filter((b) => b.area === a && b.state === "occupied" && !busy.has(b.id)).map((b) => `<option value="${b.id}" ${form.data.from === b.id ? "selected" : ""}>${b.id}, ${escapeText(occupant(b).name)}</option>`).join("")}</optgroup>`).join("")}</select><small>Quem já tem um pedido aberto não aparece aqui.</small></label>
        <label class="field"><span>Especialidade necessária no novo leito</span><select name="specialty"><option value="">Não informada</option>${[...new Set(Object.values(SPECIALTY))].map((s) => `<option ${(form.data.specialty ?? (chosen && SPECIALTY[chosen.area])) === s ? "selected" : ""}>${s}</option>`).join("")}</select></label>
        ${reasonField("Por que mudar de leito?", "A gestão de leitos escolhe o destino. Não escreva dados de saúde.")}`;
    },
    approve() {
      const free = beds.filter((b) => b.state === "available").sort((a, b) => (b.floor === bedOf(form.t.bed).floor) - (a.floor === bedOf(form.t.bed).floor)), clear = free.filter((b) => !alertsOf(form.t, b).length), rest = free.filter((b) => !clear.includes(b));
      if (!free.length) return `<div class="nobody">${bedIcon("bed")}<h3>Nenhum leito livre agora</h3><p>O pedido continua esperando.</p></div>`;
      return `<h3 id="pick">Para onde vai?</h3><p class="hint">Só leitos livres. Os do mesmo andar vêm primeiro.</p><div role="radiogroup" aria-labelledby="pick">${clear.length ? clear.map(bedOption).join("") : '<p class="hint">Nenhum leito livre sem alerta.</p>'}
        ${rest.length ? `<details class="others" ${!clear.length || rest.some((b) => b.id === form.data.bed) ? "open" : ""}><summary>Leitos livres com alerta (${rest.length})</summary>${rest.map(bedOption).join("")}</details>` : ""}</div>
        <label class="field"><span>A reserva vale por</span><select name="hours">${[1, 2, 4, 8, 12, 24].map((h) => `<option value="${h}" ${(form.data.hours ?? 2) === h ? "selected" : ""}>${h} ${h === 1 ? "hora" : "horas"}, até ${limit(h)}</option>`).join("")}</select></label>`;
    },
    reject: () => reasonField("Por que rejeitar?", "A enfermagem vê este motivo."),
    withdraw: () => reasonField("Por que desistir?", `A gestão de leitos vê este motivo. ${escapeText(form.t.name)} continua no leito ${form.t.bed}.`),
    cancel: () => reasonField("Por que cancelar?", `${escapeText(form.t.name)} fica no leito ${form.t.bed}, e o ${form.t.to} volta a ficar livre.`),
  };
  function drawBox() {
    const t = form.t, scroll = box.querySelector(".body")?.scrollTop ?? 0, stuck = form.kind === "approve" && !beds.some((b) => b.state === "available");
    box.innerHTML = `<form novalidate><div class="head"><div class="bar-top"><h2 id="box-title" tabindex="-1">${TITLES[form.kind]}</h2>${shell.CLOSE}</div>${t ? `<p>${escapeText(t.name)}, leito ${t.bed}. ${bedOf(t.bed).area}</p>` : ""}</div>
      <div class="body">${form.notice ? `<div class="changed">${bedIcon("alert")}<div><p><b>${escapeText(form.notice[0])}</b></p><p>${escapeText(form.notice[1])}</p></div></div>` : ""}${BODY[form.kind]()}</div>
      <div class="foot"><p class="problem" id="problem" role="alert"></p><button type="button" class="go second" data-close>Voltar</button>${stuck ? "" : `<button class="go" id="send">${SEND[form.kind][0]}</button>`}</div><p class="trial" style="margin:0;border-radius:0">Dados simulados</p><p class="hear" role="status"></p></form>`;
    box.querySelector(".body").scrollTop = scroll;
  }
  const drafts = {}; // closing by mistake keeps what was written
  function openBox(kind, t = null, data = {}) {
    if (!box) {
      box = document.createElement("dialog"); box.className = "admission"; box.setAttribute("aria-labelledby", "box-title"); document.body.append(box);
      box.addEventListener("click", (e) => { if (e.target.closest("[data-close]") && !form.busy) box.close(); });
      box.addEventListener("cancel", (e) => { if (form.busy) e.preventDefault(); });
      box.addEventListener("close", () => { if (!form.sent) focus(form.t ? document.querySelector(`[data-do="${form.kind}:${form.t.id}"]`) : $("new")); });
      box.addEventListener("submit", (e) => { e.preventDefault(); submit(); });
      const clear = (el) => { el.removeAttribute("aria-invalid"); box.querySelector("#problem").textContent = ""; };
      box.addEventListener("input", (e) => { if (e.target.name === "reason") { form.data.reason = e.target.value; clear(e.target); } });
      box.addEventListener("change", (e) => {
        const { name, value } = e.target;
        if (name === "hours") form.data.hours = Number(value);
        if (name === "specialty") form.data.specialty = value;
        if (name === "from") { Object.assign(form.data, { from: bedOf(value)?.id ?? "", specialty: undefined }); drawBox(); box.querySelector("[name=from]").focus(); }
        if (name === "bed") {
          if (form.data.bed !== value) form.data.reason = ""; // the reason belongs to one bed
          form.data.bed = bedOf(value).id; // the id of the list, never the text of the page
          drawBox();
          const input = box.querySelector(`input[value="${value}"]`), alerts = alertsOf(form.t, bedOf(value)); input.focus({ preventScroll: true }); input.closest(".option").scrollIntoView({ block: "nearest" });
          box.querySelector(".hear").textContent = alerts.length ? `Alerta: ${alerts.map((a) => a.title.toLowerCase()).join(" e ")}. Precisa de justificativa.` : "Sem alerta.";
        }
      });
    }
    const key = `${kind}:${t?.id ?? ""}`; drafts[key] = { ...drafts[key], ...data };
    if (drafts[key].bed && bedOf(drafts[key].bed).state !== "available") drafts[key] = {};
    Object.assign(form, { kind, t, key, notice: null, busy: false, sent: false, data: drafts[key] });
    drawBox(); box.showModal(); (box.querySelector("input:checked") ?? box.querySelector(".body :is(input, select, textarea)") ?? box.querySelector("h2")).focus();
  }
  function problem(text, field) { box.querySelector("#problem").innerHTML = `${bedIcon("alert")}<span>${text}</span>`; if (field && field.type !== "radio") field.setAttribute("aria-invalid", "true"); field?.focus(); }
  function submit() {
    if (form.busy) return;
    const { kind, t, data } = form, field = (name) => box.querySelector(`[name=${name}]`);
    if (kind === "ask" && !data.from) return problem("Escolha o paciente.", field("from"));
    if (kind === "approve" && !data.bed) return problem("Escolha um leito.", field("bed"));
    if ((kind !== "approve" || alertsOf(t, bedOf(data.bed)).length) && !data.reason?.trim()) return problem(kind === "approve" ? "Escreva a justificativa para seguir com o alerta." : "Escreva o motivo.", field("reason"));
    form.busy = true; const send = box.querySelector("#send"); send.textContent = SEND[kind][1]; send.setAttribute("aria-disabled", "true");
    box.querySelectorAll(".body :is(input, select, textarea)").forEach((el) => el.disabled = true);
    setTimeout(() => answerBox(kind, t, data), 500);
  }
  function answerBox(kind, t, data) {
    form.busy = false;
    if (kind === "approve" && useTrial("taken")) {
      const lost = data.bed; bedOf(lost).state = "occupied"; arrivals[lost] = { name: "Beto Modelo", gender: t.gender }; Object.assign(data, { bed: null, reason: "" });
      form.notice = [`O leito ${lost} foi ocupado.`, "Outra pessoa confirmou antes. O pedido continua aberto: escolha outro leito."];
      draw(); drawBox(); box.querySelector(".body").scrollTop = 0; box.querySelector("h2").focus(); box.querySelector(".hear").textContent = form.notice.join(" "); return;
    }
    const clean = { ...data, reason: data.reason?.trim(), hours: data.hours ?? 2 }; delete drafts[form.key]; form.sent = true; box.close();
    if (kind === "ask") {
      const bed = bedOf(data.from), [added] = request(data.from, { reason: clean.reason, asked: NOW, by: author(), specialty: (data.specialty ?? SPECIALTY[bed.area]) || null });
      if (useTrial("unknown")) { view.pending = ["ask", added]; return tell(["Não sabemos se foi gravado.", `O servidor não respondeu sobre o pedido de ${added.name}. Confira antes de tentar de novo.`, added.id]); }
      return addRequest(added);
    }
    const free = kind === "withdraw" && beds.find((b) => b.state === "available" && !alertsOf(t, b).length);
    if (free && useTrial("approved")) {
      free.state = "reserved"; Object.assign(t, { state: "approved", to: free.id, until: limit(2), manager: MANAGER, returned: null });
      return tell(["O pedido já foi aprovado.", `O leito ${free.id} está reservado para ${t.name}. Agora só a gestão de leitos pode cancelar.`]);
    }
    if (useTrial("unknown")) { view.pending = [kind, t, clean]; return tell(["Não sabemos se foi gravado.", `O servidor não respondeu sobre ${t.name}. Confira antes de tentar de novo.`, t.id]); }
    apply(kind, t, clean);
  }
  function addRequest(t) { transfers.push(t); view.news = null; if (view.trial === "empty") useTrial("empty"); draw(); say(`Pedido enviado. ${t.name} espera a aprovação.`); focus($(`card-${t.id}`)); }

  /* ---------- Start ---------- */
  document.querySelector("main").addEventListener("click", (e) => {
    const b = e.target.closest("[data-do]"); if (!b || view.busy) return;
    const [what, id] = b.dataset.do.split(":"), t = transfers.find((x) => x.id === id);
    if (what === "check") { const [did, on, data] = view.pending; return did === "ask" ? addRequest(on) : apply(did, on, data); }
    if (["approve", "reject", "withdraw", "cancel"].includes(what)) { view.asking = view.on = null; draw(); return openBox(what, t); }
    if (what === "no") { const was = view.asking; view.asking = view.on = null; draw(); return document.querySelector(`[data-do="${was}:${id}"]`).focus(); }
    if (what === "yes") { const did = view.asking; view.busy = id; draw(); document.querySelector("[data-busy]").focus(); return setTimeout(() => answerCard(did, t), 500); }
    Object.assign(view, { asking: what, on: id }); draw(); document.querySelector(`[data-do="yes:${id}"]`).focus();
  });
  $("new").onclick = () => openBox("ask");
  $("unit").textContent = `${UNIT.name}, unidade fictícia`;
  $("trial").innerHTML = Object.entries(TRIALS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
  $("trial").onchange = (e) => { view.trial = e.target.value; view.asking = view.on = null; draw(); };
  shell.onUser(() => { view.asking = view.on = null; draw(); });
  draw();
  /* From the card of an occupied bed: transfers.html#pedir-211-B */
  const wanted = /^#pedir-(.+)$/.exec(decodeURIComponent(location.hash))?.[1], open = transfers.find((t) => t.bed === wanted);
  if (open) focus($(`card-${open.id}`)); else if (wanted && asks() && bedOf(wanted)?.state === "occupied") openBox("ask", null, { from: bedOf(wanted).id });
})();
