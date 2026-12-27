/* The queues of the public network. People, units and numbers are invented; nobody has a name here, only a request number.
   The priority comes from the health team. The system only keeps the order, warns about deadlines and refills the slots that came back. */
const $ = (id) => document.getElementById(id);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const PRIORITY = [["Alta", "--blocked"], ["Média", "--awaiting_cleaning"], ["Rotina", "--available"]];
const CHANNEL = { whatsapp: "WhatsApp", call: "Ligação", agent: "Agente de saúde" };
const by = (p) => ({ whatsapp: "WhatsApp", call: "ligação", agent: "agente de saúde" })[p.channel];
const ABSENCE = 26; // average of the state of Goiás, linked in the page
const mark = (p) => `<span class="mark" style="--c:var(${PRIORITY[p][1]})"><i></i>${PRIORITY[p][0]}</span>`;

/* slots and arrivals are per week */
const SERVICES = [
  { id: "cardio", name: "Cardiologia", kind: "consulta", total: 312, slots: 48, arrivals: 30 },
  { id: "ortho", name: "Ortopedia", kind: "consulta", total: 428, slots: 50, arrivals: 32 },
  { id: "ultra", name: "Ultrassom", kind: "exame", total: 365, slots: 70, arrivals: 46 },
  { id: "eye", name: "Catarata", kind: "cirurgia", total: 190, slots: 24, arrivals: 14 },
  { id: "onco", name: "Oncologia", kind: "exame e tratamento", total: 46, slots: 18, arrivals: 9 },
];
const inOrder = (a, b) => a.priority - b.priority || b.days - a.days;
/* Only public hospitals have these queues, also the ones managed by a private organization. */
const publicOnes = UNITS.filter(isPublic), places = publicOnes.filter((u) => u.accepts);
/* A district without a public hospital cannot hold anyone back: that person goes to any of them. */
const fits = (p, unit) => p.flexible || p.district === unit.district || !places.some((u) => u.district === p.district);
SERVICES.forEach((service, s) => {
  let seed = 311 + s * 97; const random = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }, one = (list) => list[Math.floor(random() * list.length)];
  service.people = Array.from({ length: service.total }, (_, i) => {
    const r = random(), law = service.id === "onco" ? (random() < 0.5 ? 30 : 60) : 0;
    return { code: `P-${(s + 1) * 1000 + i}`, service, priority: law ? 0 : r < 0.07 ? 0 : r < 0.3 ? 1 : 2, days: law ? 1 + Math.floor(random() * law * 1.04) : 4 + Math.floor(random() * 230), law, district: one(DISTRICTS), flexible: random() < 0.45, channel: one(["whatsapp", "whatsapp", "whatsapp", "call", "agent"]), ride: false };
  }).sort(inOrder);
  /* Records to check. Nobody leaves the line without a person looking at it. */
  [["Mesmo pedido em duas unidades", "Juntar pedidos", true], ["Telefone não atende", "Telefone atualizado", false], ["Já atendido em outra unidade", "Confirmar e dar baixa", true]].forEach(([text, action, leaves], i) => { service.people[6 + i * 5].check = { text, action, leaves }; });
  service.week = !places.length ? [] : ["Seg, 8h", "Seg, 14h", "Ter, 9h", "Qua, 10h", "Qui, 15h", "Sex, 8h"].map((when, i) => ({ when, unit: places[(i * 2 + s) % places.length], status: ["back", "confirmed", "silent", "back", "confirmed", "silent"][i], refused: [], calls: i > 2 }));
});
const everyone = () => SERVICES.flatMap((x) => x.people);
const q = { mode: shell.user.role === "patient" ? "citizen" : "team", service: SERVICES[0], chosen: null, hospital: places.find((u) => u.id === new URLSearchParams(location.search).get("unidade"))?.id ?? "", code: "", missed: false, said: "", saved: 0, absence: ABSENCE, refill: 60 };

/* The next person: first in the order who accepts this place, has no open check and no other offer. */
const offered = (p) => p.service.week.some((x) => x.status === "offered" && x.to === p);
const nextFor = (slot, service) => service.people.find((p) => !p.check && !offered(p) && !slot.refused.includes(p) && fits(p, slot.unit));
const placeOf = (p) => p.service.people.indexOf(p) + 1;
/* Weeks to empty the line. A missed slot is lost, unless it is offered again. */
const pace = (service, absence, refill = 0) => service.slots * (1 - absence / 100 * (1 - refill / 100)) - service.arrivals;
const weeksOf = (service, absence, refill) => { const rate = pace(service, absence, refill); return rate > 0.05 ? Math.ceil(service.people.length / rate) : null; };

/* ---------- The line in 3D ---------- */
function drawLine(service) {
  const W = 27, D = 9.4, list = service.people.slice(0, 30);
  look({ x: W / 2, y: D / 2, tilt: 38, far: 74 }); shadows = [];
  const things = [[1.2, drawPlant(0.9, 1.2)], [3, drawStation(1.6, 3)], [1.3, drawPlant(26.1, 1.2)]];
  for (const x of [8, 12, 16, 20]) things.push([0.9, drawBench(x, 0.3)]);
  list.forEach((p, i) => { const row = Math.floor(i / 10), step = i % 10, x = 8.4 + (row % 2 ? 9 - step : step) * 1.86, y = 3 + row * 2.5, [cx, cy] = at(x, y, 0.02);
    things.push([y, `<g class="who3 ${p === q.chosen ? "on" : ""}" data-code="${p.code}"><title>${p.code}</title><ellipse class="ring3" cx="${cx}" cy="${cy}" rx="20" ry="11" fill="none" stroke="var(--accent)" stroke-width="3"/>${drawPerson(x, y, `var(${PRIORITY[p.priority][1]})`)}</g>`]); });
  const guide = line([[8, 3.35, 0.01], [26.2, 3.35, 0.01], [26.2, 5.85, 0.01], [8, 5.85, 0.01], [8, 8.35, 0.01], [26.2, 8.35, 0.01]], "var(--guide)", 5), dark = shadows.join(""); shadows = null;
  const windows = [7, 12.4, 17.8].map((x) => leftFace(x, x + 4.4, 0.02, 1.5, 3.2, "url(#r-sky)")).join("");
  const svg = block(-0.25, -0.25, W + 0.25, D + 0.25, -0.4, 0, ["var(--hall)", "url(#r-front)", "none"]) + tiles(0, 0, W, D, 1) + leftFace(0, W, 0, 0, 3.8, "url(#r-back)") + windows + leftFace(0, W, 0.01, 0, 0.22, "var(--skirt)") + leftFace(1, 5.6, 0.03, 2, 3, "url(#r-screen)") + leftFace(1.3, 3.4, 0.04, 2.55, 2.75, "#5eead4") + leftFace(1.3, 4.8, 0.04, 2.2, 2.35, "#e2e8f0aa")
    + top_(-0.25, -0.25, W + 0.25, 0, 3.8, "var(--cap)") + guide + `<g filter="url(#r-near)">${dark}</g>` + things.sort((a, b) => a[0] - b[0]).map((t) => t[1]).join("");
  const a = at(-0.25, 0, 3.8), b = at(W + 0.25, D + 0.25, -0.4), c = at(-0.25, D + 0.25, -0.4);
  return `<svg viewBox="${c[0] - 6} ${a[1] - 10} ${b[0] - c[0] + 12} ${b[1] - a[1] + 16}" aria-hidden="true">${svg}</svg>`;
}

/* ---------- The team ---------- */
function slotRow(slot, i) {
  const s = q.service, to = slot.status === "back" ? nextFor(slot, s) : slot.to, text = { back: "Vaga voltou", confirmed: "Presença confirmada", silent: "Ainda sem resposta", offered: "Aguardando resposta", filled: "Preenchida de novo" }[slot.status], colour = { back: "--awaiting_cleaning", confirmed: "--available", silent: "--muted", offered: "--cleaning", filled: "--available" }[slot.status];
  const why = to && `${mark(to.priority)}, ${to.days} dias de espera, ${placeOf(to)}ª da fila. ${to.district === slot.unit.district ? "Mora no bairro da vaga." : to.flexible ? "Aceita ir a outro bairro." : "O bairro dela não tem hospital público."}`;
  return `<li><span><b>${slot.when}, ${escapeText(slot.unit.name)}</b><small>${RUN[slot.unit.run]}</small><small class="mark" style="--c:var(${colour})"><i></i>${text}</small></span>
    ${slot.status === "silent" ? `<button type="button" class="go second" data-do="call:${i}">Ligar</button>` : ""}
    ${slot.status === "back" ? to ? `<p class="next3">Próxima pessoa: ${to.code}<small>${why}</small></p><button type="button" class="go" data-do="offer:${i}">Oferecer por ${by(to)}</button>` : `<p class="next3">Ninguém da fila aceita este bairro agora.</p>` : ""}
    ${slot.status === "offered" ? `<p class="next3">Oferecida a ${to.code}, por ${by(to)}<small>Resposta simulada:</small></p><span class="row3"><button type="button" class="go" data-do="yes:${i}">Aceitou</button><button type="button" class="go second" data-do="no:${i}">Não pode ir</button></span>` : ""}
    ${slot.status === "filled" ? `<span class="soft">${to.code}</span>` : ""}</li>`;
}
function deadlines() {
  const list = everyone().filter((p) => p.law).sort((a, b) => b.days / b.law - a.days / a.law).slice(0, 5);
  return list.map((p) => { const left = p.law - p.days, late = left < 0, near = left <= p.law * 0.2; return `<li style="--c:var(${late ? "--blocked" : near ? "--awaiting_cleaning" : "--available"})"><span><b>${p.code}</b><small>${p.law === 30 ? "Exame para confirmar o diagnóstico" : "Primeiro tratamento"}</small></span><span>${late ? `Venceu há ${plural(-left, "dia", "dias")}` : left ? `Faltam ${plural(left, "dia", "dias")}` : "Vence hoje"}</span><div class="limit"><i style="width:${Math.min(100, p.days / p.law * 100)}%"></i></div></li>`; }).join("");
}
const weekText = (weeks) => weeks ? plural(weeks, "semana", "semanas") : "A fila não diminui";
function drawWeeks() {
  const before = weeksOf(q.service, q.absence), after = weeksOf(q.service, q.absence, q.refill), most = Math.max(before ?? 0, after ?? 0, 1), bar = (text, weeks, colour) => `<div style="--c:var(${colour})"><span>${text}<b>${weekText(weeks)}</b></span><i style="width:${weeks ? weeks / most * 100 : 100}%"></i></div>`;
  $("weeks").innerHTML = bar("Vaga perdida continua vazia", before, "--awaiting_cleaning") + bar("Vaga perdida é oferecida de novo", after, "--available");
  $("absence").textContent = `${q.absence}%`; $("refill").textContent = `${q.refill}%`;
}
function renderTeam() {
  const s = q.service, checks = s.people.filter((p) => p.check), first = s.people.slice(0, 8); if (q.chosen?.service === s && !first.includes(q.chosen) && s.people.includes(q.chosen)) first.push(q.chosen);
  $("hint").textContent = q.said || "A ordem vem da prioridade dada pela equipe de saúde e, depois, do tempo de espera.";
  $("screen").innerHTML = `<div class="desk"><div class="left3"><div class="hall3">${drawLine(s)}<div class="cap3"><p><b>${plural(s.people.length, "pessoa", "pessoas")}</b> em ${s.name}, ${s.kind}</p><ul class="legend">${PRIORITY.map(([t, c]) => `<li style="--c:var(${c})"><i></i>${t}</li>`).join("")}</ul></div></div><section class="box"><h2>Ordem da fila</h2><p class="soft">Quem recusa uma vaga ou não atende o telefone continua no mesmo lugar.</p><table class="order"><thead><tr><th>Posição</th><th>Pedido</th><th>Prioridade</th><th>Espera</th><th class="far">Contato</th><th class="far">Bairro</th></tr></thead><tbody>${first.map((p) => `<tr aria-selected="${p === q.chosen}"><td>${placeOf(p)}ª</td><td><button type="button" data-do="pick:${p.code}">${p.code}</button></td><td>${mark(p.priority)}</td><td>${p.days} dias</td><td class="far">${CHANNEL[p.channel]}</td><td class="far">${p.district}${p.flexible ? ", aceita outros" : ""}</td></tr>`).join("")}</tbody></table></section></div>
    <section class="box"><h2>Vagas desta semana</h2><p class="soft">${q.saved ? `${plural(q.saved, "vaga recuperada", "vagas recuperadas")} até agora.` : "Quem não pode ir libera a vaga para a próxima pessoa."}</p><ul class="lines">${s.week.map((slot, i) => q.hospital && slot.unit.id !== q.hospital ? "" : slotRow(slot, i)).join("") || `<li>${places.length ? "Nenhuma vaga neste hospital, nesta fila." : "Nenhum hospital público recebe pacientes agora."}</li>`}</ul></section></div>
    <div class="stack"><div class="pair"><section class="box"><h2>Prazos da lei no câncer</h2><p class="soft">Exame em até <a href="https://www2.camara.leg.br/legin/fed/lei/2019/lei-13896-30-outubro-2019-789326-norma-pl.html">30 dias</a> e primeiro tratamento em até <a href="https://www2.camara.leg.br/legin/fed/lei/2012/lei-12732-22-novembro-2012-774660-publicacaooriginal-138184-pl.html">60 dias</a>, ou antes, se o caso pedir.</p><ul class="lines">${deadlines()}</ul></section>
    <section class="box"><h2>Quanto tempo a fila leva</h2><p class="soft">Conta simples: ${s.slots} vagas e ${s.arrivals} pedidos novos por semana, simulados.</p>
      <label class="slide"><span>Pessoas que faltam</span><output id="absence"></output><input type="range" id="miss" min="0" max="50" value="${q.absence}"></label><label class="slide"><span>Vagas perdidas que são oferecidas de novo</span><output id="refill"></output><input type="range" id="again" min="0" max="100" step="5" value="${q.refill}"></label>
      <div class="weeks" id="weeks" role="status"></div><p class="soft" style="margin:0"><a href="https://goias.gov.br/governo-lanca-canal-de-confirmacao-de-consultas-e-exames-pelo-whatsapp/">26% é a média de faltas</a> informada pelo governo de Goiás.</p></section></div>
    <section class="box"><h2>Cadastros para conferir</h2><p class="soft">Um pedido repetido ou um telefone antigo atrasa todo mundo. Uma pessoa confere antes de mudar a fila.</p><ul class="lines">${checks.map((p) => `<li><span><b>${p.code}</b><small>${p.check.text}</small></span><button type="button" class="go second" data-do="check:${p.code}">${p.check.action}</button></li>`).join("") || "<li>Tudo conferido nesta fila.</li>"}</ul></section></div>`;
  drawWeeks(); $("miss").oninput = (e) => { q.absence = +e.target.value; drawWeeks(); }; $("again").oninput = (e) => { q.refill = +e.target.value; drawWeeks(); };
}

/* ---------- The citizen ---------- */
function renderCitizen() {
  const p = everyone().find((x) => x.code === q.code), slot = p && p.service.week.find((x) => x.to === p && x.status === "offered");
  $("hint").textContent = q.said || "Acompanhe o seu pedido sem ir ao posto de saúde.";
  const samples = [SERVICES[0].people[22], SERVICES[2].people[140], SERVICES[4].people[9]];
  let card = "";
  if (p) {
    const n = placeOf(p), best = Math.ceil(n / p.service.slots), worst = Math.ceil(n / (p.service.slots * (1 - ABSENCE / 100))), near = places.some((u) => u.district === p.district), open = places.filter((u) => fits(p, u)).length;
    card = `${slot ? `<section class="box"><h2>Surgiu uma vaga para você</h2><p>${p.service.name}, ${slot.when}, ${escapeText(slot.unit.name)}, bairro ${slot.unit.district}.</p><div class="row3"><button type="button" class="go" data-do="accept">Aceitar a vaga</button><button type="button" class="go second" data-do="decline">Não posso ir</button></div><p class="soft" style="margin:10px 0 0">Se não puder, você continua no mesmo lugar da fila.</p></section>` : ""}
    <section class="box"><h2>${p.service.name}, ${p.service.kind}</h2><p class="place3">${n}ª</p><p>da fila, com prioridade ${PRIORITY[p.priority][0].toLowerCase()}. Você espera há ${p.days} dias.</p>
      <p class="soft">${best === worst ? `Estimativa: cerca de ${plural(best, "semana", "semanas")}.` : `Estimativa: de ${best} a ${worst} semanas.`} Um caso mais urgente pode passar à frente. Se você piorar, procure o posto de saúde. Em emergência, ligue 192.</p>
      <ol class="path"><li class="done">Pedido feito</li><li class="done">Prioridade definida</li><li ${slot ? 'class="done"' : 'aria-current="step"'}>Na fila</li><li ${slot ? 'aria-current="step"' : ""}>Vaga oferecida</li></ol></section>
    <section class="box"><h2>Como facilitar</h2><button type="button" class="flip" role="switch" aria-checked="${p.flexible}" data-do="flexible"><span>Aceito ir a outro bairro<small>${near ? "" : "Seu bairro não tem hospital público. "}Você concorre às vagas de ${plural(open, "hospital", "hospitais")}</small></span><i></i></button><button type="button" class="flip" role="switch" aria-checked="${p.ride}" data-do="ride"><span>Preciso de transporte<small>A equipe vê este aviso antes de marcar</small></span><i></i></button>
      <label class="field" style="margin-top:12px"><span>Como prefere ser avisado</span><select id="channel">${Object.entries(CHANNEL).map(([id, t]) => `<option value="${id}" ${id === p.channel ? "selected" : ""}>${t}</option>`).join("")}</select></label><p class="soft" style="margin:0">Sem celular, um agente de saúde leva o aviso até você.</p></section>`;
  }
  $("screen").innerHTML = `<div class="mine"><section class="box"><form class="search3" id="find"><label class="field"><span>Número do pedido</span><input name="code" value="${escapeText(q.code)}" maxlength="12" autocomplete="off" placeholder="P-1000" ${q.missed ? 'aria-invalid="true"' : ""}></label><button class="go">Ver minha posição</button></form><p class="soft" role="status" style="margin:10px 0 0">${q.missed ? "Não achamos este número. Confira no papel do pedido ou use um exemplo." : "Só o número aparece, sem nome nem documento."}</p><div class="row3" style="margin-top:10px">${samples.map((x) => `<button type="button" class="go second" data-do="see:${x.code}">Exemplo ${x.code}</button>`).join("")}</div></section>${card}</div>`;
  $("find").onsubmit = (e) => { e.preventDefault(); see(e.target.code.value); };
  if (p) $("channel").onchange = (e) => { p.channel = e.target.value; q.said = `Aviso por ${by(p)} salvo.`; $("hint").textContent = q.said; };
}
function see(text) { q.code = text.trim().toUpperCase().replace(/^P?-?(\d+)$/, "P-$1"); q.missed = !!q.code && !everyone().some((p) => p.code === q.code); q.said = ""; render(); document.querySelector("#find input").focus(); }

/* ---------- Actions ---------- */
const leave = (p) => { p.service.people.splice(p.service.people.indexOf(p), 1); if (q.chosen === p) q.chosen = null; };
function fill(slot) { slot.status = "filled"; q.saved++; leave(slot.to); q.said = `Vaga de ${slot.when} preenchida por ${slot.to.code}. A fila andou.`; }
function refuse(slot) { const p = slot.to; slot.refused.push(p); slot.status = "back"; slot.to = null; q.said = `${p.code} não pode ir e continua na ${placeOf(p)}ª posição.`; }
const mySlot = () => SERVICES.flatMap((s) => s.week).find((x) => x.status === "offered" && x.to.code === q.code), me = () => everyone().find((p) => p.code === q.code);
const DO = {
  mode: (m) => { q.mode = m; q.said = ""; }, hospital: (id) => { q.hospital = id; q.said = id ? `Vagas de ${unitById(id).name}. A fila é a mesma para toda a rede pública.` : ""; }, service: (id) => { q.service = SERVICES.find((s) => s.id === id); q.chosen = null; q.said = ""; },
  pick: (code) => { q.chosen = q.service.people.find((p) => p.code === code); q.said = `${code}: ${placeOf(q.chosen)}ª da fila, ${q.chosen.days} dias de espera.`; },
  call: (i) => { const x = q.service.week[i]; x.status = x.calls ? "confirmed" : "back"; q.said = x.calls ? "A pessoa confirmou a presença." : "A pessoa não pode ir. A vaga voltou para a fila."; },
  offer: (i) => { const x = q.service.week[i]; x.to = nextFor(x, q.service); x.status = "offered"; q.said = `Vaga oferecida a ${x.to.code}, por ${by(x.to)}.`; },
  yes: (i) => fill(q.service.week[i]), no: (i) => refuse(q.service.week[i]),
  check: (code) => { const p = q.service.people.find((x) => x.code === code), { action, leaves } = p.check; if (leaves) leave(p); else delete p.check; q.said = `${action}: ${code}. A mudança ficou registrada.`; },
  see, accept: () => { fill(mySlot()); q.said = "Vaga aceita. Leve um documento com foto e o papel do pedido."; q.code = ""; }, decline: () => { refuse(mySlot()); q.said = "Tudo bem. Você continua no mesmo lugar da fila."; },
  flexible: () => { me().flexible = !me().flexible; }, ride: () => { me().ride = !me().ride; },
};
function render() {
  const citizen = shell.user.role === "patient"; if (citizen) q.mode = "citizen"; $("mode").hidden = citizen; $("mode").style.display = citizen ? "none" : ""; document.querySelector(".places").hidden = q.mode === "citizen"; document.querySelector(".places").style.display = q.mode === "citizen" ? "none" : "";
  document.querySelectorAll("#mode button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.do === `mode:${q.mode}`));
  $("services").innerHTML = `<legend>Fila</legend>${SERVICES.map((s) => `<button type="button" class="choice" data-do="service:${s.id}" aria-pressed="${s === q.service}">${s.name}</button>`).join("")}`;
  $("hospitals").innerHTML = `<legend>Hospital público</legend>${[["", "Todos"], ...places.map((u) => [u.id, escapeText(u.name)])].map(([id, t]) => `<button type="button" class="choice" data-do="hospital:${id}" aria-pressed="${id === q.hospital}">${t}</button>`).join("")}`;
  q.mode === "team" ? renderTeam() : renderCitizen();
}
document.addEventListener("click", (e) => {
  const person = e.target.closest(".who3"), b = person ? null : e.target.closest("[data-do]"); if (!person && !b) return;
  const [action, value] = (person ? `pick:${person.dataset.code}` : b.dataset.do).split(":"), scroll = scrollY; DO[action](value); render(); scrollTo(0, scroll);
  /* The keyboard stays where it was, or goes to the next action of the same row. */
  if (b && !b.isConnected && action !== "see") (document.querySelector(`[data-do="${b.dataset.do}"]`) ?? [...document.querySelectorAll("[data-do]")].find((x) => value && x.closest("li") && x.dataset.do.endsWith(`:${value}`)) ?? document.querySelector("#screen [data-do]"))?.focus({ preventScroll: true });
});
shell.onUser(() => { q.mode = shell.user.role === "patient" ? "citizen" : "team"; q.said = ""; render(); });
render();
